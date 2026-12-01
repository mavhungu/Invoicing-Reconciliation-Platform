import type {
  CalculatedInvoiceLine,
  CalculatedInvoiceTotals,
  InvoiceCalculationInputLine,
} from '../types/invoice-calculation.type';

const MILLI = BigInt(1_000);
const BASIS_POINTS = BigInt(10_000);
const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER);
const MIN_SAFE = BigInt(Number.MIN_SAFE_INTEGER);

function assertSafeInteger(value: number, name: string): bigint {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`${name} must be a safe integer.`);
  }
  return BigInt(value);
}

function roundHalfAwayFromZero(numerator: bigint, denominator: bigint): bigint {
  const negativeOne = BigInt(-1);
  const one = BigInt(1);
  const sign = numerator < BigInt(0) ? negativeOne : one;
  const absolute = numerator < BigInt(0) ? -numerator : numerator;
  const quotient = absolute / denominator;
  const remainder = absolute % denominator;
  return sign * (quotient + (remainder * BigInt(2) >= denominator ? one : BigInt(0)));
}

function toSafeNumber(value: bigint, name: string): number {
  if (value > MAX_SAFE || value < MIN_SAFE) {
    throw new RangeError(`${name} exceeds JavaScript's safe integer range.`);
  }
  return Number(value);
}

function calculateLine(line: InvoiceCalculationInputLine): CalculatedInvoiceLine {
  const quantityMilli = assertSafeInteger(line.quantityMilli, 'quantityMilli');
  const unitPriceCents = assertSafeInteger(line.unitPriceCents, 'unitPriceCents');
  const discountInput = line.discountCents ?? 0;
  const discountCents = assertSafeInteger(discountInput, 'discountCents');
  const vatRate = assertSafeInteger(
    line.vatRateBasisPoints,
    'vatRateBasisPoints',
  );

  if (discountCents < BigInt(0)) {
    throw new RangeError('discountCents cannot be negative.');
  }
  if (vatRate < BigInt(0) || vatRate > BASIS_POINTS) {
    throw new RangeError('vatRateBasisPoints must be between 0 and 10000.');
  }

  const subtotal = roundHalfAwayFromZero(quantityMilli * unitPriceCents, MILLI);
  if (discountCents > (subtotal < BigInt(0) ? -subtotal : subtotal)) {
    throw new RangeError('discountCents cannot exceed the absolute line subtotal.');
  }
  const signedDiscount =
    subtotal < BigInt(0)
      ? -discountCents
      : subtotal > BigInt(0)
        ? discountCents
        : BigInt(0);
  const taxable = subtotal - signedDiscount;
  const vat = roundHalfAwayFromZero(taxable * vatRate, BASIS_POINTS);

  return {
    subtotalCents: toSafeNumber(subtotal, 'line subtotal'),
    discountCents: toSafeNumber(signedDiscount, 'line discount'),
    taxableCents: toSafeNumber(taxable, 'line taxable amount'),
    vatCents: toSafeNumber(vat, 'line VAT'),
    totalCents: toSafeNumber(taxable + vat, 'line total'),
  };
}

/**
 * Rounds each extended line amount and each line's VAT to the nearest cent,
 * with exact half-cent values rounded away from zero. Rounding per line keeps
 * the stored rows reconcilable with the invoice total and avoids float drift.
 * A discount is a positive input; its returned/aggregated sign follows the
 * line subtotal so credit lines remain algebraically consistent.
 */
export function calculateInvoiceTotals(
  lines: readonly InvoiceCalculationInputLine[],
): CalculatedInvoiceTotals {
  if (lines.length === 0) {
    throw new RangeError('An invoice must contain at least one line.');
  }

  let subtotal = BigInt(0);
  let discount = BigInt(0);
  let vat = BigInt(0);
  let total = BigInt(0);
  const calculatedLines = lines.map((line) => {
    const calculated = calculateLine(line);
    subtotal += BigInt(calculated.subtotalCents);
    discount += BigInt(calculated.discountCents);
    vat += BigInt(calculated.vatCents);
    total += BigInt(calculated.totalCents);
    return calculated;
  });

  return {
    subtotalCents: toSafeNumber(subtotal, 'invoice subtotal'),
    discountTotalCents: toSafeNumber(discount, 'invoice discount total'),
    vatTotalCents: toSafeNumber(vat, 'invoice VAT total'),
    totalCents: toSafeNumber(total, 'invoice total'),
    lines: calculatedLines,
  };
}
