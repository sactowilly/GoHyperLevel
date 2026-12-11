import { describe, expect, it } from 'vitest';
import { SEPA_DOCS } from '../server/services/openapi-sepa.js';

describe('SEPA OpenAPI descriptions', () => {
  it('uses English copy and keeps the technical banking identifiers', () => {
    expect(SEPA_DOCS.find((x) => x.path === '/api/sepa/overview')?.summary).toContain('Overview: creditor ID');
    expect(SEPA_DOCS.find((x) => x.path === '/api/sepa/mandates')?.summary).toBe('Mandates (IBANs are masked)');
    const recordMandate = SEPA_DOCS.find((x) => x.path === '/api/sepa/mandates' && x.method === 'post')!;
    expect((recordMandate.body as any).properties.scheme.enum).toEqual(['CORE', 'B2B']);
    expect((recordMandate.body as any).properties.kind.enum).toEqual(['RCUR', 'OOFF']);
    expect((recordMandate.body as any).properties.bic.description).toBe('Required outside the EEA');
  });
});
