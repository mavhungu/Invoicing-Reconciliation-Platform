export interface PaymentAllocationDto {
  invoiceId: string;
  amountCents: number;
}

export interface CreatePaymentDto {
  paymentDate: string;
  currency: string;
  customerId?: string;
  reference?: string;
  notes?: string;
  amountCents: number;
  allocations: PaymentAllocationDto[];
}

export interface PaymentDto {
  id: string;
  tenantId: string;
  customerId: string | null;
  paymentDate: string;
  currency: string;
  reference: string | null;
  notes: string | null;
  amountCents: number;
  source: 'MANUAL' | 'BANK_IMPORT' | 'RECONCILIATION';
  status: 'ACTIVE' | 'REVERSED';
  allocations: PaymentAllocationDto[];
}
