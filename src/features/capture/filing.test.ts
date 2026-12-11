import { describe, expect, it } from 'vitest';
import { fr } from '@/shared/i18n/fr';
import { filingError } from './filing';

describe('filingError', () => {
  it('tells a taken name from an unusable title and from any other failure', () => {
    expect(filingError(409)).toBe(fr.capture.exists);
    expect(filingError(400)).toBe(fr.capture.invalidTitle);
    expect(filingError(500)).toBe(fr.capture.failed);
    expect(filingError(null)).toBe(fr.capture.failed);
  });
});
