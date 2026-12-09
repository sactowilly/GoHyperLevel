import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT } from './boot-fakes.js';

const xmlDir = join(ROOT, 'android/app/src/main/res/xml');
const drawableDir = join(ROOT, 'android/app/src/main/res/drawable-nodpi');

describe('Android widget preview resources', () => {
  it('resolves every widget picker preview resource exactly once', () => {
    const drawables = readdirSync(drawableDir);
    const providers = readdirSync(xmlDir)
      .filter((file) => file.endsWith('.xml'))
      .map((file) => readFileSync(join(xmlDir, file), 'utf8'))
      .filter((xml) => /appwidget-provider/.test(xml));
    const ids = providers.flatMap((xml) => [...xml.matchAll(/android:previewImage="@drawable\/([A-Za-z0-9_]+)"/g)].map((match) => match[1]));

    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) {
      expect(drawables.filter((file) => new RegExp(`^${id}\\.(?:png|webp)$`).test(file)), id).toHaveLength(1);
    }
  });

  it('keeps English family labels in the demo source and preview asset names', () => {
    const demo = readFileSync(join(ROOT, 'android/app/src/main/java/org/gohigh/android/api/DemoData.kt'), 'utf8');
    expect(demo).toContain('contactName = "Braun Family"');
    expect(demo).not.toContain('Familie Braun');
    expect(readdirSync(drawableDir)).toContain('preview_tasks.png');
    expect(readdirSync(drawableDir)).toContain('preview_pipeline.png');
  });
});
