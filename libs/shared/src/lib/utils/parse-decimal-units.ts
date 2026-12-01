export function parseDecimalToUnits(value: string, decimalPlaces: number): number {
  if (!Number.isInteger(decimalPlaces) || decimalPlaces < 0 || decimalPlaces > 6) {
    throw new RangeError('decimalPlaces must be an integer from 0 to 6.');
  }

  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value.trim());
  if (!match || (match[3]?.length ?? 0) > decimalPlaces) {
    throw new TypeError(`Value must be a decimal with at most ${decimalPlaces} places.`);
  }

  const scale = BigInt(10 ** decimalPlaces);
  const whole = BigInt(match[2]) * scale;
  const fraction = BigInt((match[3] ?? '').padEnd(decimalPlaces, '0') || '0');
  const result = (match[1] === '-' ? BigInt(-1) : BigInt(1)) * (whole + fraction);

  if (result > BigInt(Number.MAX_SAFE_INTEGER) || result < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new RangeError('Decimal value exceeds the safe integer range.');
  }
  return Number(result);
}
