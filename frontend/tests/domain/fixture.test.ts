import { describe, expect, it } from 'vitest';
import { validateDocument } from '../../src/domain/validate';
import { deepFreeze, loadFixture } from '../helpers';

describe('shared contract fixture (contracts/examples/document-v1.json)', () => {
  it('validates as a fully valid v1 document', () => {
    const report = validateDocument(loadFixture());
    expect(report.errors).toEqual([]);
    expect(report.valid).toBe(true);
  });

  it('never mutates the input while validating', () => {
    const frozen = deepFreeze(loadFixture());
    expect(() => validateDocument(frozen)).not.toThrow();
    const report = validateDocument(frozen);
    expect(report.valid).toBe(true);
  });

  it('accepts a plain deep copy (structural, not reference, validation)', () => {
    const copy = JSON.parse(JSON.stringify(loadFixture()));
    expect(validateDocument(copy).valid).toBe(true);
  });
});
