import { calculateNextRecurringDate } from './calculate-next-recurring-date';

describe('calculateNextRecurringDate', () => {
  it('uses month-end for month-end schedules', () => {
    const january31 = new Date('2026-01-31T00:00:00.000Z');
    const february28 = calculateNextRecurringDate(january31, 'MONTHLY');
    expect(february28.toISOString()).toBe('2026-02-27T22:00:00.000Z');

    const march31 = calculateNextRecurringDate(february28, 'MONTHLY');
    expect(march31.toISOString()).toBe('2026-03-30T22:00:00.000Z');
  });

  it('handles leap-year February', () => {
    const leapDay = new Date('2028-02-29T00:00:00.000Z');
    expect(
      calculateNextRecurringDate(leapDay, 'MONTHLY').toISOString(),
    ).toBe('2028-03-30T22:00:00.000Z');
  });

  it('advances yearly schedules across leap days', () => {
    const leapDay = new Date('2028-02-29T00:00:00.000Z');
    expect(
      calculateNextRecurringDate(leapDay, 'YEARLY').toISOString(),
    ).toBe('2029-02-27T22:00:00.000Z');
  });

  it('advances daily and weekly schedules', () => {
    expect(
      calculateNextRecurringDate(
        new Date('2026-12-31T22:00:00.000Z'),
        'DAILY',
      ).toISOString(),
    ).toBe('2027-01-01T22:00:00.000Z');
  });
});
