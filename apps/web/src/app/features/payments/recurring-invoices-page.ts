import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  CustomerDirectoryRecord,
  CustomersApiService,
} from '../customers/customers-api.service';
import {
  CreateRecurringInvoiceRequest,
  RecurringInvoiceRecord,
  RecurringInvoiceLineRequest,
  RecurringInvoicesApiService,
} from './recurring-invoices-api.service';

@Component({
  selector: 'app-recurring-invoices-page',
  imports: [FormsModule, DatePipe],
  templateUrl: './recurring-invoices-page.html',
  styleUrl: './recurring-invoices-page.css',
})
export class RecurringInvoicesPage implements OnInit {
  private readonly recurringApi = inject(RecurringInvoicesApiService);
  private readonly customersApi = inject(CustomersApiService);

  protected readonly recurring = signal<RecurringInvoiceRecord[]>([]);
  protected readonly customers = signal<CustomerDirectoryRecord[]>([]);
  protected readonly line = signal<RecurringInvoiceLineRequest>({
    description: '',
    quantityMilli: 1000,
    unitPriceCents: 0,
    discountCents: 0,
    vatRateBasisPoints: 1500,
  });
  protected customerId = '';
  protected name = '';
  protected currency = 'ZAR';
  protected frequency: CreateRecurringInvoiceRequest['frequency'] = 'MONTHLY';
  protected dueDays = 30;
  protected nextRunAt = new Date().toISOString().slice(0, 10);
  protected endAt = '';
  protected notes = '';
  protected busy = signal(false);
  protected message = signal('');

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.busy.set(true);
    this.recurringApi.list().subscribe({
      next: (items) => this.recurring.set(items),
      error: (error: unknown) => this.showError(error),
    });
    this.customersApi.list().subscribe({
      next: (customers) => {
        this.customers.set(customers);
        this.busy.set(false);
      },
      error: (error: unknown) => this.showError(error),
    });
  }

  protected create(): void {
    const line = this.line();
    if (
      !this.customerId ||
      !this.name.trim() ||
      !line.description.trim() ||
      line.quantityMilli <= 0 ||
      line.unitPriceCents <= 0
    ) {
      this.message.set(
        'Complete the customer, name, line description, quantity, and unit price.',
      );
      return;
    }

    const request: CreateRecurringInvoiceRequest = {
      customerId: this.customerId,
      name: this.name.trim(),
      currency: this.currency,
      frequency: this.frequency,
      dueDays: this.dueDays,
      nextRunAt: `${this.nextRunAt}T00:00:00.000Z`,
      endAt: this.endAt ? `${this.endAt}T00:00:00.000Z` : undefined,
      notes: this.notes.trim() || undefined,
      lines: [{ ...line, description: line.description.trim() }],
    };

    this.busy.set(true);
    this.recurringApi.create(request).subscribe({
      next: (created) => {
        this.recurring.update((items) => [created, ...items]);
        this.message.set('Recurring invoice created.');
        this.name = '';
        this.line.update(() => ({
          description: '',
          quantityMilli: 1000,
          unitPriceCents: 0,
          discountCents: 0,
          vatRateBasisPoints: 1500,
        }));
        this.busy.set(false);
      },
      error: (error: unknown) => this.showError(error),
    });
  }

  protected updateStatus(
    recurring: RecurringInvoiceRecord,
    status: 'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'CANCELLED',
  ): void {
    this.busy.set(true);
    this.recurringApi.updateStatus(recurring.id, status).subscribe({
      next: (updated) => {
        this.recurring.update((items) =>
          items.map((item) => (item.id === updated.id ? updated : item)),
        );
        this.busy.set(false);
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
    this.message.set('The recurring invoice request could not be completed.');
  }
}
