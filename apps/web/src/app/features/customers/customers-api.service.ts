import { Injectable, inject } from '@angular/core';
import { HttpParams } from '@angular/common/http';
import { ApiClient } from '../../core/api/api-client';

export interface CustomerRecord {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  taxNumber: string | null;
  payerNames: string[];
  notes: string | null;
  archivedAt: string | null;
}

export interface CustomerDirectoryRecord extends CustomerRecord {
  openInvoiceCount: number;
  outstandingByCurrency: Array<{ currency: string; cents: number }>;
  overdueDays: number;
}

export interface CustomerRequest {
  name: string;
  email?: string;
  phone?: string;
  taxNumber?: string;
  payerNames?: string[];
  notes?: string;
}

@Injectable({ providedIn: 'root' })
export class CustomersApiService {
  private readonly api = inject(ApiClient);

  list(search = '') {
    return this.api.get<CustomerDirectoryRecord[]>('/customers', {
      params: search ? new HttpParams().set('search', search) : undefined,
    });
  }

  create(customer: CustomerRequest) {
    return this.api.post<CustomerRecord, CustomerRequest>('/customers', customer);
  }

  update(customerId: string, customer: Partial<CustomerRequest>) {
    return this.api.patch<CustomerRecord, Partial<CustomerRequest>>(
      `/customers/${customerId}`,
      customer,
    );
  }

  archive(customerId: string) {
    return this.api.post<CustomerRecord>(`/customers/${customerId}/archive`, {});
  }
}
