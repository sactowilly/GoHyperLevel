import { COMPANY_TOURS } from './content/company';
import { placeLabel, tourText } from './handbook';
import { slug } from './slug';

/**
 * The printable English course "Run your company with …" as Markdown, generated from the same data as the Academy lessons
 * (content/company.ts). The legacy `.de.md` URL remains as an English compatibility copy; tests/company-course.test.ts keeps it current:
 *
 *   node --import tsx -e "import('./web/src/tour/company-course.ts').then((m) => require('node:fs').writeFileSync('docs/kurs-firma-fuehren.de.md', m.companyCourseMarkdown('HyperLevel')))"
 */

const plain = (s: string, brand: string) => s.replace(/\{brand\}/g, brand).replace(/\s+/g, ' ').trim();

export const lessonHeading = (n: number, title: string) => `Lesson ${n}: ${title}`;

export function companyCourseMarkdown(brand = 'HyperLevel'): string {
  const minutes = COMPANY_TOURS.reduce((s, t) => s + t.minutes, 0);
  const tr = (s: string) => tourText(s, 'en');
  const heading = (n: number, title: string) => lessonHeading(n, plain(tr(title), brand));
  const out: string[] = [
    '[English](kurs-firma-fuehren.md)',
    '',
    `# Course: Run your company with ${brand}`,
    '',
    `${COMPANY_TOURS.length} lessons for founders who run their own company with ${brand} — about ${Math.round(minutes / 60)} hours in total. Every lesson ends with a **10-minute task** in the real app. In ${brand}, find the course under *Academy → Course: Run your company*; the tour highlights each area and waits for you to try it.`,
    '',
    `> We recommend working in your own HQ sub-account with the **"Software & SaaS company (HQ)"** template (*Agency → Snapshots → Templates*). For routines, metrics, hiring, and automation after setup, see the [Company playbook](company-playbook.md).`,
    '',
    '> **Note:** This course is not professional advice. Consult a tax professional for tax questions and a lawyer for legal questions.',
    '',
    '**Contents**',
    '',
    ...COMPANY_TOURS.map((t) => `${t.chapter}. [${plain(tr(t.title), brand)}](#${slug(heading(t.chapter!, t.title))}) — ${plain(tr(t.summary), brand)}`),
    '',
    '---',
    '',
  ];
  for (const t of COMPANY_TOURS) {
    out.push(`## ${heading(t.chapter!, t.title)}`, '', `${plain(tr(t.summary), brand)} *(about ${t.minutes} minutes${t.admin ? ', agency only' : ''})*`, '');
    let place = '';
    t.steps.forEach((s, i) => {
      const here = s.route ? tr(placeLabel(s.route)) : '';
      const where = here && here !== place ? ` *(${here})*` : '';
      if (here) place = here;
      const extra = s.do ? ` — *How to:* ${plain(tr(s.do), brand)}` : '';
      out.push(`${i + 1}. **${plain(tr(s.title), brand)}**${where} — ${plain(tr(s.text), brand)}${extra}`);
    });
    out.push('', '**What you learned:**', '');
    for (const l of t.learned) out.push(`- ${plain(tr(l), brand)}`);
    if (t.docs) out.push('', `More: [${plain(tr(t.docs.label), brand)}](${t.docs.file}.md${t.docs.anchor ? `#${t.docs.anchor}` : ''})`);
    out.push('', '---', '');
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/\n---\n*$/, '\n').trim() + '\n';
}
