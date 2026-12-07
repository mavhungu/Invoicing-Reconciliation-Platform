export type RecurringFrequency =
  | 'DAILY'
  | 'WEEKLY'
  | 'MONTHLY'
  | 'YEARLY';

export function calculateNextRecurringDate(
  value: Date,
  frequency: RecurringFrequency,
): Date {
  const sast = new Date(value);
  sast.setUTCMinutes(sast.getUTCMinutes() + 120);

  const year = sast.getUTCFullYear();
  const month = sast.getUTCMonth();
  const day = sast.getUTCDate();

  let next: Date;
  if (frequency === 'DAILY') {
    next = new Date(Date.UTC(year, month, day + 1, 0, 0, 0));
  } else if (frequency === 'WEEKLY') {
    next = new Date(Date.UTC(year, month, day + 7, 0, 0, 0));
  } else if (frequency === 'YEARLY') {
    const nextYearEnd = new Date(
      Date.UTC(year + 1, month + 1, 0),
    ).getUTCDate();
    next = new Date(
      Date.UTC(
        year + 1,
        month,
        Math.min(day, nextYearEnd),
        0,
        0,
        0,
      ),
    );
  } else {
    const isMonthEnd =
      day === new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const nextMonth = month + 1;
    const nextYear = year + Math.floor(nextMonth / 12);
    const normalizedMonth = nextMonth % 12;
    const nextMonthEnd = new Date(
      Date.UTC(nextYear, normalizedMonth + 1, 0),
    ).getUTCDate();
    next = new Date(
      Date.UTC(
        nextYear,
        normalizedMonth,
        isMonthEnd ? nextMonthEnd : Math.min(day, nextMonthEnd),
        0,
        0,
        0,
      ),
    );
  }

  next.setUTCMinutes(next.getUTCMinutes() - 120);
  return next;
}
