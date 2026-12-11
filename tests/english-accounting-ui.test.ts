import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync(new URL('../web/src/pages/AccountingMore.tsx', import.meta.url), 'utf8');

describe('accounting help copy', () => {
  it('describes the DATEV receipt export in English', () => {
    expect(source).toContain('DATEV <code>document.xml</code> files for incoming and outgoing invoices');
    expect(source).not.toMatch(/\b(?:Belegtransfer|Unternehmen online)\b/);
  });
});
