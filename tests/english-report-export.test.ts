import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { saveBlob } = vi.hoisted(() => ({ saveBlob: vi.fn() }));
vi.mock('../web/src/ios/share', () => ({ saveBlob }));

beforeEach(() => {
  vi.stubGlobal('localStorage', { getItem: () => null });
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, blob: async () => new Blob(['csv']) }));
  saveBlob.mockReset();
});
afterEach(() => vi.unstubAllGlobals());

describe('English report export copy', () => {
  it('uses an English fallback filename when a report name has no valid characters', async () => {
    const { downloadCsv } = await import('../web/src/pages/ReportKit');
    await downloadCsv('', {} as any, 'all');

    expect(saveBlob).toHaveBeenCalledWith(expect.any(Blob), 'report.csv');
  });
});
