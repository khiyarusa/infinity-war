import { describe, expect, it } from 'vitest';
import { normalizeCardName, parseCardStat, validateCardName } from '../../src/shared/validation.js';
import { ValidationError } from '../../src/shared/errors.js';

describe('card input validation', () => {
  it('normalizes Unicode, case, zero-width characters, and whitespace', () => {
    expect(normalizeCardName('  ＮＡＲＵＴＯ\u200b   Uzumaki  ')).toBe('naruto uzumaki');
    expect(normalizeCardName('Sasuke\t\tUchiha')).toBe('sasuke uchiha');
  });

  it('validates card name length', () => {
    expect(validateCardName('  Itachi  Uchiha ')).toBe('Itachi Uchiha');
    expect(() => validateCardName('A')).toThrow(ValidationError);
    expect(() => validateCardName('x'.repeat(81))).toThrow(ValidationError);
  });

  it('accepts integer stats from 1 to 100', () => {
    expect(parseCardStat('1', 'قدرت')).toBe(1);
    expect(parseCardStat('100', 'قدرت')).toBe(100);
    expect(parseCardStat(' 75 ', 'قدرت')).toBe(75);
  });

  it.each(['0', '101', '-5', '1.5', 'abc', '', '999'])('rejects invalid stat %s', (value) => {
    expect(() => parseCardStat(value, 'قدرت')).toThrow(ValidationError);
  });
});
