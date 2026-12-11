import { describe, expect, it } from 'vitest';
import { readJson } from '../server/services/connectors.js';
import { payJson } from '../server/services/pay-registry.js';

const response = (status: number, message: string) => ({
  status,
  ok: false,
  headers: {},
  text: async () => JSON.stringify({ message }),
});

describe('English connector errors', () => {
  it('does not show provider errors in their original language', async () => {
    await expect(readJson(response(401, 'Zugriff verweigert') as any, 'Notion'))
      .rejects.toThrow('Notion: access denied (401); check the token or permission');
  });

  it('uses English status messages without exposing provider response text', async () => {
    await expect(readJson(response(500, 'Ein interner Fehler ist aufgetreten') as any, 'Google Sheets'))
      .rejects.toThrow('Google Sheets request failed (500)');
  });

  it('keeps payment provider errors in English', async () => {
    const app = { services: { payFetch: async () => new Response(JSON.stringify({ message: 'Zahlung abgelehnt' }), { status: 401 }) } } as any;
    await expect(payJson(app, 'PayPal', 'https://example.invalid', { method: 'POST', headers: {} }))
      .rejects.toThrow('PayPal: access denied (401); check the configured credentials and permissions');
  });
});
