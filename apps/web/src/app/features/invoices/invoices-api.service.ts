import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  CreateInvoiceDto,
  InvoiceStatus,
} from '@invoice-reconciliation-platform/shared';
import { ApiClient } from '../../core/api/api-client';

export interface InvoiceRecord {
  id: string;
  invoiceNumber: string;
  customerId: string;
  customer: { id: string; name: string; email: string | null };
  currency: string;
  issueDate: string;
  dueDate: string;
  status: InvoiceStatus;
  lines: Array<{
    id: string;
    description: string;
    quantityMilli: number;
    unitPriceCents: number;
    discountCents: number;
    vatRateBasisPoints: number;
    subtotalCents: number;
    vatCents: number;
    totalCents: number;
    position: number;
  }>;
  subtotalCents: number;
  discountTotalCents: number;
  vatTotalCents: number;
  totalCents: number;
  outstandingCents: number;
  notes: string | null;
  paymentAllocations: Array<{
    id: string;
    amountCents: number;
    createdAt: string;
    payment: {
      id: string;
      paymentDate: string;
      reference: string | null;
      status: 'ACTIVE' | 'REVERSED';
    };
  }>;
}

@Injectable({ providedIn: 'root' })
export class InvoicesApiService {
  private readonly api = inject(ApiClient);
  private readonly http = inject(HttpClient);

  list(status?: InvoiceStatus) {
    return this.api.get<InvoiceRecord[]>('/invoices', {
      params: status ? new HttpParams().set('status', status) : undefined,
    });
  }

  get(invoiceId: string) {
    return this.api.get<InvoiceRecord>(`/invoices/${invoiceId}`);
  }

  create(invoice: CreateInvoiceDto) {
    return this.api.post<InvoiceRecord, CreateInvoiceDto>('/invoices', invoice);
  }

  update(invoiceId: string, invoice: CreateInvoiceDto) {
    return this.api.patch<InvoiceRecord, CreateInvoiceDto>(
      `/invoices/${invoiceId}`,
      invoice,
    );
  }

  send(invoiceId: string) {
    return this.api.post<InvoiceRecord>(`/invoices/${invoiceId}/send`, {});
  }

  markOverdue(invoiceId: string) {
    return this.api.post<InvoiceRecord>(`/invoices/${invoiceId}/overdue`, {});
  }

  void(invoiceId: string, reason: string) {
    return this.api.post<InvoiceRecord, { reason?: string }>(
      `/invoices/${invoiceId}/void`,
      { reason },
    );
  }

  downloadPdf(invoiceId: string) {
    return this.http.get(`/api/invoices/${invoiceId}/pdf`, {
      responseType: 'blob',
    });
  }
}
