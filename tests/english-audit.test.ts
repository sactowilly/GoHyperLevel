import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const script = fileURLToPath(new URL('../scripts/english-audit.mjs', import.meta.url));

type Finding = { file: string; line: number; category: string; context: string; text: string };
type Report = {
  findings: Finding[];
  counts: Record<string, number>;
  inventory: { tracked: number; assets: number; excluded: number };
};

function write(root: string, file: string, body: string | Uint8Array) {
  const path = join(root, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, body);
}

function git(root: string, ...args: string[]) {
  const result = spawnSync('git', ['-C', root, ...args], { encoding: 'utf8' });
  if (result.status !== 0) throw new Error(result.error?.message ?? result.stderr);
}

function audit(root: string, ...args: string[]) {
  return spawnSync(process.execPath, [script, '--root', root, ...args], { encoding: 'utf8' });
}

describe('repository English audit', () => {
  let root: string;
  let report: Report;

  const findings = (file: string, category: string) =>
    report.findings.filter((entry) => entry.file === file && entry.category === category);

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'english-audit-'));
    git(root, 'init', '-q');
    write(root, 'web/src/outside-registry/NewPage.tsx', [
      "import { useT } from '../i18n';",
      'export function Page() {',
      "  const translate = useT('core'), alias = translate, secondAlias = alias;",
      '  // Deutsche Erläuterung im Quellcode.',
      "  return <p title='Passwort' data-confirm='Jetzt löschen?' data-label='Verfügbar'>{secondAlias('Speichern')}<h2>Quizze</h2><b>Anmelden</b><Field label='Punkte' hint='3 Pkt.' /><MoreFields label='Interessen & eigene Zielgruppen' />{'Speichern'}<a>Meine Plugins</a></p>;",
      '}',
    ].join('\n'));
    write(root, 'web/src/i18n/en/core.ts', "export default { 'Speichern': 'Save', 'Willkommen': 'Bitte anmelden', 'Play audio': 'Listen', 'Antwort': 'Response' };");
    write(root, 'web/src/i18n/en/second.ts', "export default { 'Antwort': 'Answer' };");
    write(root, 'web/src/scoped-translator.tsx', [
      "import { tr, useT } from './i18n';",
      "const L = (_de: string, en: string) => en;",
      'export function Page() {',
      "  const t = useT('core');",
      "  function Child() { const t = useT('second'); return <>{t('Antwort')}</>; }",
      "  const saved = tr('core')('Speichern');",
      "  const missing = tr('core')('Passwort');",
      "  return <>{t('Antwort')}<Child />{L('Abspielen', 'Play')}{saved}{missing}</>;",
      '}',
    ].join('\n'));
    write(root, 'server/public-page.ts', [
      'function render(name: string) {',
      '  return `<p title="Profil bearbeiten">Hallo ${name}, bitte anmelden!</p>`;',
      '}',
      'const mail = { subject: "Dein Konto", body: `Willkommen, ${displayName}!` };',
      'const prompt = `Schreibe eine Antwort fuer ${name}.`;',
      'const status = bad(`Benutzer ${contact.name} nicht gefunden`);',
      'const incomplete = bad("Datei ungültig");',
      'const invalidCountry = bad("Land: zwei Buchstaben, z. B. DE");',
      'const invalidAppId = bad("App-ID von Enable Banking: eine UUID (z. B. 1a2b3c4d-…)");',
      'const demoContact = "Familie Braun";',
      'const stopped = "Beendet wegen: reply";',
    ].join('\n'));
    write(root, 'server/i18n/errors-en.ts', 'export const ERRORS_EN = { "Benutzer {v0} nicht gefunden": "Could not find user {v0}" };');
    write(root, 'android/app/src/main/java/Device.kt', [
      'fun screen() {',
      '  Text("Einstellungen") // Nur interner Kommentar',
      '  Text("Hallo ${if (ready) "Willkommen" else "Bitte anmelden"}!")',
      '  Text("""Weitere Informationen""")',
      '}',
    ].join('\n'));
    write(root, 'android/app/src/main/res/values/strings.xml', [
      '<resources>',
      '  <string name="uebersicht">Zur&uuml;ck</string>',
      '  <string name="sign_in">Anmelden</string>',
      '  <plurals name="items"><item quantity="other">Weitere Anfragen</item></plurals>',
      '</resources>',
    ].join('\n'));
    write(root, 'docs/setup.md', '# Einrichtung\nBitte starten.');
    write(root, 'docs/report-example.md', "A report can show `Anzahl Tickets` and `Erstellt am`.");
    write(root, 'docs/docs-site.mdx', '---\ntitle: Einstellungen\n---\n<Banner title="Bitte anmelden" />');
    write(root, 'docs/assets/preview.png', new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0]));
    write(root, 'docs/assets/preview.svg', '<svg><title>Deine Übersicht</title><text>Einladungen</text></svg>');
    write(root, 'deploy/setup.sh', '# Schritt 1\nprintf "%s\\n" "Uebersicht"');
    write(root, 'server/templates/welcome.json', '{"anfragen": "Deine Einladungen"}');
    write(root, 'web/src/public.css', '.note { /* Profil bearbeiten */ content: "Bitte anmelden"; }');
    write(root, 'web/src/constants.ts', [
      "const route = '/api/fuer-kunden';",
      "const key = 'kunden_einstellungen';",
      "const provider = 'Lexware';",
      "const title = 'The die is cast';",
    ].join('\n'));
    write(root, 'data/customers.txt', 'Bitte dieses Kundenkonto nicht scannen.');
    git(root, 'add', '.');
    write(root, 'web/src/local-draft.ts', 'const draft = "Bitte geheim halten";');

    const result = audit(root, '--json');
    expect(result.error).toBeUndefined();
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    report = JSON.parse(result.stdout);
  });

  afterAll(() => {
    if (root) rmSync(root, { recursive: true, force: true });
  });

  it('finds untranslated JSX in files that the registry does not mention', () => {
    const file = 'web/src/outside-registry/NewPage.tsx';
    expect(findings(file, 'display')).toEqual(expect.arrayContaining([
      expect.objectContaining({ line: 5, text: 'Passwort' }),
      expect.objectContaining({ line: 5, text: 'Quizze' }),
      expect.objectContaining({ line: 5, text: 'Jetzt löschen?', context: 'JSX attribute data-confirm' }),
      expect.objectContaining({ line: 5, text: 'Verfügbar', context: 'JSX attribute data-label' }),
      expect.objectContaining({ line: 5, text: 'Interessen & eigene Zielgruppen', context: 'JSX attribute label' }),
      expect.objectContaining({ line: 5, text: 'Anmelden' }),
      expect.objectContaining({ line: 5, text: 'Punkte' }),
      expect.objectContaining({ line: 5, text: '3 Pkt.' }),
      expect.objectContaining({ line: 5, text: 'Speichern' }),
      expect.objectContaining({ line: 5, text: 'Meine Plugins' }),
    ]));
    expect(findings(file, 'comments')).toEqual([
      expect.objectContaining({ line: 4, text: expect.stringContaining('Erläuterung') }),
    ]);
  });

  it('detects German status text that uses a common but currently unlisted word', () => {
    expect(findings('server/public-page.ts', 'display')).toEqual(expect.arrayContaining([
      expect.objectContaining({ text: 'Beendet wegen: reply' }),
    ]));
  });

  it('distinguishes translation identifiers from displayed catalog values', () => {
    expect(findings('web/src/outside-registry/NewPage.tsx', 'translation-ids')).toEqual([
      expect.objectContaining({ text: 'Speichern' }),
    ]);
    expect(findings('web/src/i18n/en/core.ts', 'translation-ids').map(({ text }) => text))
      .toEqual(['Speichern', 'Willkommen', 'Antwort']);
    expect(findings('web/src/i18n/en/core.ts', 'display')).toEqual([
      expect.objectContaining({ text: 'Bitte anmelden' }),
    ]);
  });

  it('resolves translator names in their own scope and recognizes an English-selecting helper', () => {
    const file = 'web/src/scoped-translator.tsx';
    expect(findings(file, 'display')).toEqual([expect.objectContaining({ text: 'Passwort' })]);
    expect(findings(file, 'translation-ids')).toEqual(expect.arrayContaining([
      expect.objectContaining({ text: 'Antwort' }),
      expect.objectContaining({ text: 'Abspielen' }),
      expect.objectContaining({ text: 'Speichern' }),
    ]));
  });

  it('finds hard-coded public markup, emails and prompts around interpolation', () => {
    const file = 'server/public-page.ts';
    expect(findings(file, 'display')).toEqual(expect.arrayContaining([
      expect.objectContaining({ line: 2, text: 'Profil bearbeiten' }),
      expect.objectContaining({ line: 2, text: expect.stringContaining('bitte anmelden!') }),
      expect.objectContaining({ line: 4, text: 'Dein Konto' }),
      expect.objectContaining({ line: 4, text: expect.stringContaining('Willkommen') }),
      expect.objectContaining({ line: 5, text: expect.stringContaining('Schreibe eine Antwort') }),
      expect.objectContaining({ line: 7, text: 'Datei ungültig' }),
      expect.objectContaining({ line: 8, text: 'Land: zwei Buchstaben, z. B. DE' }),
      expect.objectContaining({ line: 9, text: expect.stringContaining('App-ID von Enable Banking') }),
      expect.objectContaining({ line: 10, text: 'Familie Braun' }),
    ]));
    expect(findings(file, 'translation-ids')).toEqual([
      expect.objectContaining({ line: 6, text: 'Benutzer {v0} nicht gefunden' }),
    ]);
  });

  it('finds Kotlin strings including strings inside interpolations and Android XML values', () => {
    expect(findings('android/app/src/main/java/Device.kt', 'display')).toEqual(expect.arrayContaining([
      expect.objectContaining({ line: 2, text: 'Einstellungen' }),
      expect.objectContaining({ line: 3, text: 'Willkommen' }),
      expect.objectContaining({ line: 3, text: 'Bitte anmelden' }),
      expect.objectContaining({ line: 4, text: 'Weitere Informationen' }),
    ]));
    expect(findings('android/app/src/main/res/values/strings.xml', 'display').map(({ text }) => text))
      .toEqual(['Zurück', 'Anmelden', 'Weitere Anfragen']);
  });

  it('finds ASCII German in operational output and reports textual and visual documentation', () => {
    expect(findings('deploy/setup.sh', 'display')).toEqual([
      expect.objectContaining({ line: 2, text: expect.stringContaining('Uebersicht') }),
    ]);
    expect(findings('docs/setup.md', 'documentation')).toHaveLength(2);
    expect(findings('docs/report-example.md', 'documentation').map(({ text }) => text))
      .toEqual([expect.stringContaining('Anzahl Tickets')]);
    expect(findings('docs/docs-site.mdx', 'documentation')).toHaveLength(2);
    expect(findings('docs/assets/preview.svg', 'display')).toHaveLength(2);
    expect(findings('docs/assets/preview.png', 'visual-review')).toHaveLength(1);
    expect(report.inventory).toMatchObject({ tracked: 18, assets: 1, excluded: 1 });
  });

  it('keeps CSS comments separate from text rendered through the content property', () => {
    const file = 'web/src/public.css';
    expect(findings(file, 'comments')).toEqual([expect.objectContaining({ text: expect.stringContaining('Profil bearbeiten') })]);
    expect(findings(file, 'display')).toEqual([expect.objectContaining({ text: 'Bitte anmelden' })]);
  });

  it('scans JSON templates and tells their labels apart from internal property names', () => {
    const file = 'server/templates/welcome.json';
    expect(findings(file, 'display')).toEqual([expect.objectContaining({ text: 'Deine Einladungen' })]);
    expect(findings(file, 'identifiers')).toEqual([expect.objectContaining({ text: 'anfragen' })]);
  });

  it('keeps technical strings out of display findings and skips runtime data and untracked work', () => {
    expect(findings('web/src/constants.ts', 'display')).toEqual([]);
    expect(findings('web/src/constants.ts', 'identifiers')).toEqual(expect.arrayContaining([
      expect.objectContaining({ text: '/api/fuer-kunden' }),
      expect.objectContaining({ text: 'kunden_einstellungen' }),
    ]));
    expect(report.findings.some(({ file }) => file === 'data/customers.txt' || file.endsWith('local-draft.ts'))).toBe(false);
  });

  it('uses exit one only when display candidates are configured to fail the audit', () => {
    const result = audit(root, '--fail-on-display');
    expect(result.status).toBe(1);
    expect(result.stdout).toContain('display');
    expect(result.stdout).toContain('android/app/src/main/java/Device.kt:2');
    expect(result.stdout).toContain('Use --json for all findings.');
    expect(audit(root, '--unknown-option').status).toBe(2);
  });

  it.each([
    ['data-confirm', '<button data-confirm="Beitrag löschen?">Delete</button>', 'Beitrag löschen?', 'attribute data-confirm'],
    ['onclick', '<button onclick="return confirm(&quot;Kommentar löschen?&quot;)">Delete</button>', 'Kommentar löschen?', 'attribute onclick argument to confirm'],
  ])('fails the display check when a %s dialog contains the only German copy', (_, markup, message, context) => {
    const dialogRoot = mkdtempSync(join(tmpdir(), 'english-audit-dialog-'));
    try {
      const file = 'server/public-dialog.ts';
      git(dialogRoot, 'init', '-q');
      write(dialogRoot, file, 'export const page = ' + String.fromCharCode(96) + '\n' + markup + '\n' + String.fromCharCode(96) + ';');
      git(dialogRoot, 'add', '.');
      const result = audit(dialogRoot, '--json', '--fail-on-display');
      expect(result.status).toBe(1);
      const dialogReport: Report = JSON.parse(result.stdout);
      expect(dialogReport.findings).toEqual([expect.objectContaining({
        file,
        line: 2,
        column: markup.indexOf(message) + 1,
        category: 'display',
        context: 'embedded markup ' + context,
        text: message,
      })]);
    } finally {
      rmSync(dialogRoot, { recursive: true, force: true });
    }
  });

  it('keeps a clean display check green when only review categories remain', () => {
    const cleanRoot = mkdtempSync(join(tmpdir(), 'english-audit-clean-'));
    try {
      git(cleanRoot, 'init', '-q');
      write(cleanRoot, 'README.md', 'Bitte starten.');
      write(cleanRoot, 'web/src/i18n/en/core.ts', "export default { 'Speichern': 'Save' };");
      write(cleanRoot, 'web/public/clean.html', '<button data-action="bearbeiten" onclick="return this.id === \'aufgabe\'">Save</button>');
      git(cleanRoot, 'add', '.');
      const result = audit(cleanRoot, '--json', '--fail-on-display');
      expect(result.status).toBe(0);
      const cleanReport: Report = JSON.parse(result.stdout);
      expect(cleanReport.counts).toMatchObject({ display: 0, documentation: 1, 'translation-ids': 1 });
      expect(cleanReport.findings.filter((finding) => finding.file === 'web/public/clean.html')).toEqual([
        expect.objectContaining({ category: 'identifiers', text: 'bearbeiten' }),
        expect.objectContaining({ category: 'identifiers', text: 'aufgabe' }),
      ]);
    } finally {
      rmSync(cleanRoot, { recursive: true, force: true });
    }
  });
});
