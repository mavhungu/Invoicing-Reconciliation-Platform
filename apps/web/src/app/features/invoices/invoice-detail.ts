import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { InvoiceStatus } from '@invoice-reconciliation-platform/shared';
import {
  LucideArrowLeft,
  LucideBan,
  LucideCalendarDays,
  LucideDownload,
  LucidePencil,
  LucideSend,
} from '@lucide/angular';
import { InvoicesApiService, InvoiceRecord } from './invoices-api.service';
import { TenantService } from '../../core/tenant/tenant.service';

@Component({
  selector: 'app-invoice-detail',
  imports: [
    CurrencyPipe,
    DatePipe,
    LucideArrowLeft,
    LucideBan,
    LucideCalendarDays,
    LucideDownload,
    LucidePencil,
    LucideSend,
    RouterLink,
  ],
  templateUrl: './invoice-detail.html',
  styleUrl: './invoice-detail.css',
})
export class InvoiceDetail implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(InvoicesApiService);
  private readonly tenant = inject(TenantService);

  protected readonly invoice = signal<InvoiceRecord | null>(null);
  protected readonly canManage = computed(() =>
    ['owner', 'accountant'].includes(this.tenant.activeRole() ?? ''),
  );
  protected readonly busy = signal(false);
  protected readonly message = signal('');

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    const invoiceId = this.route.snapshot.paramMap.get('id');
    if (!invoiceId) {
      void this.router.navigate(['/invoices']);
      return;
    }

    this.busy.set(true);
    this.api.get(invoiceId).subscribe({
      next: (invoice) => {
        this.invoice.set(invoice);
        this.busy.set(false);
      },
      error: (error: unknown) => {
        this.message.set(this.getErrorMessage(error));
        this.busy.set(false);
      },
    });
  }

  protected send(): void {
    const invoice = this.invoice();
    if (!invoice || this.busy()) {
      return;
    }

    this.busy.set(true);
    this.api.send(invoice.id).subscribe({
      next: (updated) => {
        this.invoice.set(updated);
        this.busy.set(false);
      },
      error: (error: unknown) => {
        this.message.set(this.getErrorMessage(error));
        this.busy.set(false);
      },
    });
  }

  protected markOverdue(): void {
    const invoice = this.invoice();
    if (!invoice || this.busy()) {
      return;
    }

    this.busy.set(true);
    this.api.markOverdue(invoice.id).subscribe({
      next: (updated) => {
        this.invoice.set(updated);
        this.busy.set(false);
      },
      error: (error: unknown) => {
        this.message.set(this.getErrorMessage(error));
        this.busy.set(false);
      },
    });
  }

  protected canMarkOverdue(invoice: InvoiceRecord): boolean {
    return (
      ['SENT', 'PARTIALLY_PAID'].includes(invoice.status) &&
      invoice.dueDate.slice(0, 10) < new Date().toISOString().slice(0, 10)
    );
  }

  protected voidInvoice(): void {
    const invoice = this.invoice();
    if (
      !invoice ||
      this.busy() ||
      !window.confirm(`Void invoice ${invoice.invoiceNumber}?`)
    ) {
      return;
    }

    const reason = window.prompt('Reason for voiding this invoice:')?.trim();
    if (!reason) {
      this.message.set('Enter a reason to void this invoice.');
      return;
    }

    this.busy.set(true);
    this.api.void(invoice.id, reason).subscribe({
      next: (updated) => {
        this.invoice.set(updated);
        this.busy.set(false);
      },
      error: (error: unknown) => {
        this.message.set(this.getErrorMessage(error));
        this.busy.set(false);
      },
    });
  }

  protected downloadPdf(): void {
    const invoice = this.invoice();
    if (!invoice || this.busy()) {
      return;
    }

    this.busy.set(true);
    this.api.downloadPdf(invoice.id).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `${invoice.invoiceNumber}.pdf`;
        anchor.click();
        URL.revokeObjectURL(url);
        this.busy.set(false);
      },
      error: (error: unknown) => {
        this.message.set(this.getErrorMessage(error));
        this.busy.set(false);
      },
    });
  }

  protected statusLabel(status: InvoiceStatus): string {
    return status.replace(/_/g, ' ').toLowerCase();
  }

  protected money(cents: number): number {
    return cents / 100;
  }

  private getErrorMessage(error: unknown): string {
    if (
      error instanceof HttpErrorResponse &&
      typeof error.error?.message === 'string'
    ) {
      return error.error.message;
    }
    return 'The invoice request could not be completed. Please try again.';
  }
}
