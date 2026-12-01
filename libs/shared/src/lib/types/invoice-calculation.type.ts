import type { AmountCents } from './money.type';

export interface InvoiceCalculationInputLine {
  quantityMilli: number;
  unitPriceCents: AmountCents;
  discountCents?: AmountCents;
  vatRateBasisPoints: number;
}

export interface CalculatedInvoiceLine {
  subtotalCents: AmountCents;
  discountCents: AmountCents;
  taxableCents: AmountCents;
  vatCents: AmountCents;
  totalCents: AmountCents;
}

export interface CalculatedInvoiceTotals {
  subtotalCents: AmountCents;
  discountTotalCents: AmountCents;
  vatTotalCents: AmountCents;
  totalCents: AmountCents;
  lines: CalculatedInvoiceLine[];
}
