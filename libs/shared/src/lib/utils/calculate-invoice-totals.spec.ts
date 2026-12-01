import { calculateInvoiceTotals } from './calculate-invoice-totals';

describe('calculateInvoiceTotals', () => {
  it('calculates subtotal, discounts, per-line VAT, and total', () => {
    expect(
      calculateInvoiceTotals([
        {
          quantityMilli: 2_000,
          unitPriceCents: 10_000,
          discountCents: 1_000,
          vatRateBasisPoints: 1_500,
        },
        {
          quantityMilli: 1_000,
          unitPriceCents: 5_000,
          vatRateBasisPoints: 0,
        },
      ]),
    ).toEqual({
      subtotalCents: 25_000,
      discountTotalCents: 1_000,
      vatTotalCents: 2_850,
      totalCents: 26_850,
      lines: [
        {
          subtotalCents: 20_000,
          discountCents: 1_000,
          taxableCents: 19_000,
          vatCents: 2_850,
          totalCents: 21_850,
        },
        {
          subtotalCents: 5_000,
          discountCents: 0,
          taxableCents: 5_000,
          vatCents: 0,
          totalCents: 5_000,
        },
      ],
    });
  });

  it('rounds half cents away from zero at the line level', () => {
    const positive = calculateInvoiceTotals([
      { quantityMilli: 500, unitPriceCents: 1, vatRateBasisPoints: 0 },
    ]);
    const negative = calculateInvoiceTotals([
      { quantityMilli: -500, unitPriceCents: 1, vatRateBasisPoints: 0 },
    ]);

    expect(positive.totalCents).toBe(1);
    expect(negative.totalCents).toBe(-1);
  });

  it('calculates credit lines with signed discounts and VAT', () => {
    expect(
      calculateInvoiceTotals([
        {
          quantityMilli: -1_000,
          unitPriceCents: 10_000,
          discountCents: 1_000,
          vatRateBasisPoints: 1_500,
        },
      ]),
    ).toMatchObject({
      subtotalCents: -10_000,
      discountTotalCents: -1_000,
      vatTotalCents: -1_350,
      totalCents: -10_350,
    });
  });

  it('supports zero-value lines and very large safe integer values', () => {
    const result = calculateInvoiceTotals([
      { quantityMilli: 0, unitPriceCents: 0, vatRateBasisPoints: 0 },
      {
        quantityMilli: 1_000,
        unitPriceCents: Number.MAX_SAFE_INTEGER,
        vatRateBasisPoints: 0,
      },
    ]);

    expect(result.totalCents).toBe(Number.MAX_SAFE_INTEGER);
  });

  it('rejects unsafe values, empty invoices, invalid VAT, and excessive discounts', () => {
    expect(() => calculateInvoiceTotals([])).toThrow(/at least one line/);
    expect(() =>
      calculateInvoiceTotals([
        {
          quantityMilli: 1_000,
          unitPriceCents: Number.MAX_SAFE_INTEGER + 1,
          vatRateBasisPoints: 0,
        },
      ]),
    ).toThrow(/safe integer/);
    expect(() =>
      calculateInvoiceTotals([
        { quantityMilli: 1_000, unitPriceCents: 100, vatRateBasisPoints: 10_001 },
      ]),
    ).toThrow(/between 0 and 10000/);
    expect(() =>
      calculateInvoiceTotals([
        {
          quantityMilli: 1_000,
          unitPriceCents: 100,
          discountCents: 101,
          vatRateBasisPoints: 0,
        },
      ]),
    ).toThrow(/cannot exceed/);
  });
});
