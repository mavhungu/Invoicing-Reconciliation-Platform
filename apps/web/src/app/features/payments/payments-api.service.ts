import { Injectable, inject } from '@angular/core';
import { ApiClient } from '../../core/api/api-client';

export interface PaymentAllocationRecord {
  invoiceId: string;
  amountCents: number;
}

export interface CreatePaymentRecord {
  paymentDate: string;
  currency: string;
  customerId?: string;
  reference?: string;
  notes?: string;
  amountCents: number;
  allocations: PaymentAllocationRecord[];
}

export interface PaymentRecord {
  id: string;
  paymentDate: string;
  currency: string;
  reference: string | null;
  notes: string | null;
  amountCents: number;
  status: 'ACTIVE' | 'REVERSED';
  allocations: Array<{
    id: string;
    invoiceId: string;
    amountCents: number;
  }>;
}

@Injectable({ providedIn: 'root' })
export class PaymentsApiService {
  private readonly api = inject(ApiClient);

  list() {
    return this.api.get<PaymentRecord[]>('/payments');
  }

  create(payment: CreatePaymentRecord) {
    return this.api.post<PaymentRecord, CreatePaymentRecord>(
      '/payments',
      payment,
    );
  }

  reverse(paymentId: string, reason: string) {
    return this.api.post<PaymentRecord, { reason: string }>(
      `/payments/${paymentId}/reverse`,
      { reason },
    );
  }
}
