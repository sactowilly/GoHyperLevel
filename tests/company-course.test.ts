import { describe, expect, it } from 'vitest';
import { GROUPS, MODULE_TOURS, tourById } from '../web/src/tour/catalog';
import { COMPANY_TOURS } from '../web/src/tour/content/company';
import { companyCourseMarkdown, lessonHeading } from '../web/src/tour/company-course';
import { tourText } from '../web/src/tour/handbook';

/** The Academy course "Run your company with …" (web/src/tour/content/company.ts) – the generic tour checks live in academy.test.ts. */
describe('company operations course', () => {
  it('has 10 chained lessons in its own Academy group, each with a 10-minute task in the app', () => {
    expect(GROUPS.map((g) => g.id)).toContain('company');
    expect(COMPANY_TOURS).toHaveLength(10);
    expect(COMPANY_TOURS.map((t) => t.chapter)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    COMPANY_TOURS.forEach((t, i) => {
      expect(MODULE_TOURS).toContain(t);
      expect(t.group).toBe('company');
      expect(t.next).toBe(COMPANY_TOURS[i + 1]?.id);
      const last = t.steps.at(-1)!;
      expect(tourText(last.title, 'en'), t.id).toBe('Your 10-minute task');
      expect(last.do, t.id).toBeTruthy();
      expect(last.route, t.id).toBeTruthy();
      expect(t.docs?.file).toBe('company-playbook');
    });
    expect(COMPANY_TOURS.map((t) => tourText(t.title, 'en').split(':')[0])).toEqual(['Company setup', 'Sales', 'Marketing', 'Customer service', 'Finance', 'Projects & time', 'AI employees & automation', 'Metrics & weekly routine', 'Privacy & compliance', 'Scaling']);
    expect(tourById('firma-9-compliance')!.steps.some((s) => /tax adviser/.test(s.text) && /lawyer/.test(s.text))).toBe(true);
  });

  it('generates the printable company course in English', () => {
    const md = companyCourseMarkdown('HyperLevel');
    expect(md).toBe(companyCourseMarkdown('HyperLevel'));
    expect(md).toContain('# Course: Run your company with HyperLevel');
    expect(md).not.toMatch(/[äöüß]|\b(?:und|der|die|das|mit|für|nicht|wird|werden)\b/i);
    for (const t of COMPANY_TOURS) expect(md).toContain(`## ${lessonHeading(t.chapter!, tourText(t.title, 'en'))}`);
  });
});
