import { describe, expect, it } from 'vitest';
import * as os from '../server/services/openshorts';

describe('OpenShorts English user-facing messages', () => {
  it('returns English progress stages', () => {
    expect(os.progressOf('queued', [], 0, { position: 2, eta_seconds: 240 }).stage).toBe('Queued (position 2, about 4 min)');
    expect(os.progressOf('processing', ['Transcribing video...'], 0).stage).toBe('Transcribing video');
  });

  it('does not expose localized provider errors or logs', () => {
    expect(os.osErrorMessage(400, { detail: 'Deutsche Fehlermeldung' })).toBe('OpenShorts returned an error (HTTP 400).');
    expect(os.errorFromLogs(['Fehler: Verarbeitung fehlgeschlagen'])).toBe('OpenShorts could not complete this job. Check the OpenShorts logs for details.');
  });
});
