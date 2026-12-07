import { Injectable, inject } from '@angular/core';
import { ApiClient } from '../../core/api/api-client';

export interface RecurringInvoiceLineRequest {
  description: string;
  quantityMilli: number;
  unitPriceCents: number;
  discountCents: number;
  vatRateBasisPoints: number;
}

export interface CreateRecurringInvoiceRequest {
  customerId: string;
  name: string;
  currency: string;
  frequency: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
  dueDays: number;
  nextRunAt: string;
  endAt?: string;
  notes?: string;
  lines: RecurringInvoiceLineRequest[];
}

export interface RecurringInvoiceRecord {
  id: string;
  name: string;
  currency: string;
  frequency: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
  status: 'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'CANCELLED';
  nextRunAt: string;
  endAt: string | null;
  customer: { id: string; name: string };
  runs: Array<{ id: string; periodKey: string; invoiceId: string }>;
}

@Injectable({ providedIn: 'root' })
export class RecurringInvoicesApiService {
  private readonly api = inject(ApiClient);

  list() {
    return this.api.get<RecurringInvoiceRecord[]>('/recurring-invoices');
  }

  create(recurring: CreateRecurringInvoiceRequest) {
    return this.api.post<RecurringInvoiceRecord, CreateRecurringInvoiceRequest>(
      '/recurring-invoices',
      recurring,
    );
  }

  updateStatus(
    id: string,
    status: 'ACTIVE' | 'PAUSED' | 'COMPLETED' | 'CANCELLED',
  ) {
    return this.api.patch<RecurringInvoiceRecord, { status: typeof status }>(
      `/recurring-invoices/${id}/status`,
      { status },
    );
  }
}
