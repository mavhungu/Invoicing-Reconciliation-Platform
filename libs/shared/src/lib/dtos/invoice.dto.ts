import type { InvoiceStatus } from '../constants/invoice-status.constant';
import type { CurrencyCode } from '../types/currency-code.type';
import type { AmountCents } from '../types/money.type';
import type { VatRateBasisPoints } from '../types/vat-rate.type';

export interface CreateInvoiceLineDto {
  description: string;
  quantityMilli: number;
  unitPriceCents: AmountCents;
  discountCents: AmountCents;
  vatRateBasisPoints: VatRateBasisPoints;
}

export interface CreateInvoiceDto {
  customerId: string;
  currency: CurrencyCode;
  dueDate: string;
  notes?: string;
  lines: CreateInvoiceLineDto[];
}

export interface InvoiceLineDto extends CreateInvoiceLineDto {
  id: string;
  subtotalCents: AmountCents;
  vatCents: AmountCents;
  totalCents: AmountCents;
  position: number;
}

export interface InvoiceCustomerDto {
  id: string;
  name: string;
  email: string | null;
}

export interface InvoiceDto {
  id: string;
  invoiceNumber: string;
  customerId: string;
  customer: InvoiceCustomerDto;
  currency: CurrencyCode;
  issueDate: string;
  dueDate: string;
  status: InvoiceStatus;
  lines: InvoiceLineDto[];
  subtotalCents: AmountCents;
  discountTotalCents: AmountCents;
  vatTotalCents: AmountCents;
  totalCents: AmountCents;
  outstandingCents: AmountCents;
  notes: string | null;
}
