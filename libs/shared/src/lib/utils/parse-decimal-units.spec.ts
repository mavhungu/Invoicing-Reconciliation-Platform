import { parseDecimalToUnits } from './parse-decimal-units';

describe('parseDecimalToUnits', () => {
  it('parses exact money and quantity values without floating-point arithmetic', () => {
    expect(parseDecimalToUnits('12.30', 2)).toBe(1_230);
    expect(parseDecimalToUnits('-1.275', 3)).toBe(-1_275);
    expect(parseDecimalToUnits('10', 2)).toBe(1_000);
  });

  it('rejects excess decimal places, exponents, and unsafe values', () => {
    expect(() => parseDecimalToUnits('1.001', 2)).toThrow(/at most 2 places/);
    expect(() => parseDecimalToUnits('1e3', 2)).toThrow(/decimal/);
    expect(() => parseDecimalToUnits('9007199254740992', 0)).toThrow(
      /safe integer/,
    );
  });
});
