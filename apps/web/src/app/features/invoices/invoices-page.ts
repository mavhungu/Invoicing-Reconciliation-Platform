import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { InvoiceStatus } from '@invoice-reconciliation-platform/shared';
import { LucideFileText, LucidePlus } from '@lucide/angular';
import { InvoicesApiService, InvoiceRecord } from './invoices-api.service';
import { TenantService } from '../../core/tenant/tenant.service';

@Component({
  selector: 'app-invoices-page',
  imports: [CurrencyPipe, DatePipe, LucideFileText, LucidePlus, RouterLink],
  templateUrl: './invoices-page.html',
  styleUrl: './invoices-page.css',
})
export class InvoicesPage implements OnInit {
  private readonly api = inject(InvoicesApiService);
  private readonly tenant = inject(TenantService);

  protected readonly invoices = signal<InvoiceRecord[]>([]);
  protected readonly canManage = computed(() =>
    ['owner', 'accountant'].includes(this.tenant.activeRole() ?? ''),
  );
  protected readonly loading = signal(false);
  protected readonly message = signal('');

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.api.list().subscribe({
      next: (invoices) => {
        this.invoices.set(invoices);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.message.set(this.getErrorMessage(error));
        this.loading.set(false);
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
    if (error instanceof HttpErrorResponse && typeof error.error?.message === 'string') {
      return error.error.message;
    }
    return 'Invoices could not be loaded. Please try again.';
  }
}
