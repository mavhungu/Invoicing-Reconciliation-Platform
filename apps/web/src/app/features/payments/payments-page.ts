import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { InvoicesApiService, InvoiceRecord } from '../invoices/invoices-api.service';
import {
  CreatePaymentRecord,
  PaymentRecord,
  PaymentsApiService,
} from './payments-api.service';

interface AllocationRow {
  invoiceId: string;
  amountCents: number;
}

@Component({
  selector: 'app-payments-page',
  imports: [FormsModule, CurrencyPipe, DatePipe],
  templateUrl: './payments-page.html',
  styleUrl: './payments-page.css',
})
export class PaymentsPage implements OnInit {
  private readonly paymentsApi = inject(PaymentsApiService);
  private readonly invoicesApi = inject(InvoicesApiService);

  protected readonly payments = signal<PaymentRecord[]>([]);
  protected readonly invoices = signal<InvoiceRecord[]>([]);
  protected readonly allocations = signal<AllocationRow[]>([
    { invoiceId: '', amountCents: 0 },
  ]);
  protected paymentDate = new Date().toISOString().slice(0, 10);
  protected currency = 'ZAR';
  protected reference = '';
  protected notes = '';
  protected amountCents = 0;
  protected busy = signal(false);
  protected message = signal('');

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.busy.set(true);
    this.paymentsApi.list().subscribe({
      next: (payments) => {
        this.payments.set(payments);
        this.invoicesApi.list().subscribe({
          next: (invoices) =>
            this.invoices.set(
              invoices.filter((invoice) =>
                ['SENT', 'OVERDUE', 'PARTIALLY_PAID'].includes(invoice.status),
              ),
            ),
          complete: () => this.busy.set(false),
          error: (error: unknown) => this.showError(error),
        });
      },
      error: (error: unknown) => this.showError(error),
    });
  }

  protected addAllocation(): void {
    this.allocations.update((rows) => [
      ...rows,
      { invoiceId: '', amountCents: 0 },
    ]);
  }

  protected removeAllocation(index: number): void {
    this.allocations.update((rows) =>
      rows.filter((_, rowIndex) => rowIndex !== index),
    );
  }

  protected recordPayment(): void {
    const allocations = this.allocations().filter(
      (row) => row.invoiceId && row.amountCents > 0,
    );
    if (!allocations.length || this.amountCents <= 0) {
      this.message.set('Enter a payment amount and at least one allocation.');
      return;
    }

    const allocationTotal = allocations.reduce(
      (sum, row) => sum + row.amountCents,
      0,
    );
    if (allocationTotal > this.amountCents) {
      this.message.set('Allocation total cannot exceed the payment amount.');
      return;
    }

    const payment: CreatePaymentRecord = {
      paymentDate: this.paymentDate,
      currency: this.currency,
      reference: this.reference.trim() || undefined,
      notes: this.notes.trim() || undefined,
      amountCents: this.amountCents,
      allocations,
    };
    this.busy.set(true);
    this.paymentsApi.create(payment).subscribe({
      next: (created) => {
        this.payments.update((items) => [created, ...items]);
        this.message.set('Payment recorded.');
        this.amountCents = 0;
        this.allocations.set([{ invoiceId: '', amountCents: 0 }]);
        this.load();
      },
      error: (error: unknown) => this.showError(error),
    });
  }

  protected reversePayment(payment: PaymentRecord): void {
    const reason = window.prompt('Reason for reversing this payment:')?.trim();
    if (!reason) {
      return;
    }
    this.busy.set(true);
    this.paymentsApi.reverse(payment.id, reason).subscribe({
      next: () => {
        this.message.set('Payment reversed.');
        this.load();
      },
      error: (error: unknown) => this.showError(error),
    });
  }

  private showError(error: unknown): void {
    this.busy.set(false);
    if (
      error instanceof HttpErrorResponse &&
      typeof error.error?.message === 'string'
    ) {
      this.message.set(error.error.message);
      return;
    }
    this.message.set('The payment request could not be completed.');
  }
}
