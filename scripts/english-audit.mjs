#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, extname, isAbsolute, relative, resolve } from 'node:path';
import { TextDecoder } from 'node:util';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { readCatalog } from './i18n-check.mjs';

const categories = [
  'display', 'translation-ids', 'comments', 'documentation',
  'identifiers', 'fixtures', 'visual-review', 'unscanned',
];
const words = (text) => new Set(text.trim().split(/\s+/));
const germanWords = words(
  'abbrechen abgleich abgelaufen abmelden absenden abspielen anmerkung anmerkungen achtung aktiv aktiviert alle anmelden anmeldung annehmen buchstaben ' +
  'anfrage anfragen anlegen anleitung anpassen anruf anrufe anrufliste antwort antworten anzeige anzeigen ' +
  'aufgabe aufgaben auftrag auftraege anzahl ausgabe ausgewaehlt ausstehend auswahl auswaehlen auswertung bearbeiten betrifft betrachtung ' +
  'benachrichtigung benachrichtigungen benutzer bericht berichte bereit bestellung bestellungen betrieb betrag betreff bitte buchen buchung beendet autohaus familie immobilien kanzlei ' +
  'buchungen danke datei dateien datensatz datenschutz daten datensicherung datum deaktivieren ' +
  'dein deine deinem deinen deiner mein meine meinem meinen meiner meines detailansicht dienst deaktiviert direkt drucken ' +
  'einfuegen eingabe eingeben eingeladen einladen einladung einladungen einrichten einrichtung einstellungen eintrag eintraege ' +
  'empfaenger empfang entfernen entwurf entwuerfe erfolgreich erforderlich erstellen erstellt exportieren fehler fehlgeschlagen ' +
  'fehlt fehlen fertig filtere formulare frage fragen freigabe freigeben fuer fuehren funktioniert gefahren gefunden geschlossen ' +
  'gesendet gespeichert gesamtsumme gesetzgebung gestern hallo heute hinweis hinweise hinweg hinzufuegen hinzugefuegt quizze ' +
  'importieren inhalt installieren kalender kalenderwoche kategorie kaufen keine keiner keinen keinem keines ' +
  'kontakt kontakte kunde kunden kuendigen leeren leer letzte letzten letzter letztes liste loeschen loeschung ' +
  'meldung meldungen monat monate morgen nachricht nachrichten naechste naechster naechsten pkt punkte punktestand ' +
  'nein neu neue neuer neues neuen niemand noch nutzer nutzerin offen oeffnen ordentlich passwort passwoerter pflichtfeld planung ' +
  'preis preise pruefen pruefung rabatt rechnen rechnung rechnungen registrieren registrierung reihenfolge rolle ' +
  'schliessen schritt schreiben schreibe sprechen spricht gesprochen schulung sehen seite seiten senden sicher sichern sicherheit signatur ' +
  'sichtbar speichern speicherung starten steuer steuern stornieren suche suchen termin termine ' +
  'ueber uebersicht uebersetzen uebersetzung umsatz umsaetze ungueltig unternehmen verbindung verbinden verbunden verkauf ' +
  'verlauf verloren veroeffentlichen veroeffentlicht versand verschieben versenden versionen verwalten vorlage vorlagen vorschau ' +
  'eigene interessen zielgruppe zielgruppen verfügbar uebertrag stunden umsatz abgerechnet offen kosten genutzt mehrstunden monat rechnung marge kundenwert ' +
  'waehle waehlen weiter weitere weiteren willkommen wiederholen wirklich woche wochen wunsch wuensche ' +
  'zahlung zahlungen zeichen zeile zeilen zeigen zeit zeiten zugang zugewiesen zuordnung zuweisen zurueck zuruecksetzen',
);
const germanGrammar = words(
  'aber als am an auf aus bei bis das dass dein dem den der des die dir doch du durch ein eine einem einen einer eines ' +
  'er es euch eure fuer hier ich ihr im ins ist ja je kann kein mal mehr mich mit muss nach nicht nur ob oder ohne ' +
  'sich sie sind so ueber um und unter vom von vor wann war warum was weil weiter welche wenn werde werden werdet ' +
  'wie wieder will wir wird wo wurde wurden zu zum zur zwischen',
);
const strongGrammar = words('dass dich durch eine einem einen einer eines fuer nicht oder sich sind und vom wann warum weil welche wenn werden wird wurde zum zur');
const borrowedTerms = words(
  'münchen gödel zürich',
);
const displayAttributes = words(
  'alt aria-description aria-label aria-placeholder aria-roledescription aria-valuetext caption confirm content ' +
  'contentdescription data-confirm data-label description empty heading hint label message placeholder prompt sub summary text title tooltip value',
);
const inlineEventAttributes = words(
  'onabort onblur onchange onclick oncontextmenu ondblclick ondragend ondragstart ondrop onerror onfocus ' +
  'oninput oninvalid onkeydown onkeypress onkeyup onload onmousedown onmouseenter onmouseleave onmousemove ' +
  'onmouseout onmouseover onmouseup onpointerdown onpointerup onreset onscroll onsubmit ontouchend ontouchstart onwheel',
);
const technicalAttributes = words(
  'accept action autocomplete class classname d data for form href htmlfor id key kind lang mode name pattern ' +
  'rel role src stroke target to type viewbox width height xmlns',
);
const technicalProperties = words('class classname code event extension format href id lang locale path permission provider role route slug src storagekey topic type url');
const serverErrors = new Map([['bad', 0], ['notFound', 0], ['HttpError', 1], ['errorText', 0]]);
const technicalCalls = words(
  'addEventListener addRoute dispatchEvent getAttribute getElementById getItem import includes indexOf isLocale join ' +
  'match matchAll matchMedia navigate querySelector querySelectorAll removeEventListener removeItem ' +
  'replace replaceAll require resolve setAttribute setItem split startsWith endsWith',
);
const codeExtensions = words('.ts .tsx .js .jsx .mjs .cjs .mts .cts');
const markdownExtensions = words('.md .mdx .rst .adoc');
const markupExtensions = words('.html .htm .xml .svg .xhtml');
const visualExtensions = words('.apng .avif .bmp .gif .ico .jpeg .jpg .mp4 .mov .pdf .png .tiff .webm .webp');
const imageBearingSvg = /<(?:image|path|use)\b/i;
const fixturePath = /(?:^|\/)(?:tests?|__tests__|__fixtures__|fixtures)(?:\/|$)|\.(?:spec|test)\.[^.]+$/i;
const privatePath = /^(?:data|uploads|node_modules|\.git)(?:\/|$)|(?:^|\/)(?:\.env(?:\.(?!example$|sample$|template$)[^/]*)?|.+\.(?:db|sqlite|sqlite3|pem|pfx|key|keystore|jks))$/i;
const webCatalogPath = /^web\/src\/i18n\/en\/([^/]+)\.[cm]?ts$/;
const serverCatalogPath = /^server\/i18n\/[^/]+-en\.[cm]?ts$/;
const markupToken = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<![^>]*>|<\/?[A-Za-z][\w:.-]*(?:[^>"']|"[^"]*"|'[^']*')*>/g;
const entities = {
  auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß',
  amp: '&', apos: "'", gt: '>', lt: '<', nbsp: ' ', quot: '"',
};

function decodeEntities(value, sourceOffsets) {
  let cursor = 0;
  const decoded = value.replace(/&(#x[0-9a-f]+|#\d+|[A-Za-z]+);/gi, (token, ref, start) => {
    let replacement = token;
    if (Object.hasOwn(entities, ref)) replacement = entities[ref];
    else if (ref.startsWith('#')) {
      const cp = ref[1].toLowerCase() === 'x' ? Number.parseInt(ref.slice(2), 16) : Number(ref.slice(1));
      if (cp <= 0x10ffff) replacement = String.fromCodePoint(cp);
    }
    if (sourceOffsets && replacement !== token) {
      while (cursor < start) sourceOffsets.push(cursor++);
      for (let index = 0; index < replacement.length; index++) sourceOffsets.push(start);
      cursor = start + token.length;
    }
    return replacement;
  });
  if (sourceOffsets) while (cursor <= value.length) sourceOffsets.push(cursor++);
  return decoded;
}

function decodeEscapes(value) {
  return value.replace(/\\u(?:\{([a-f0-9]{1,6})\}|([a-f0-9]{4}))|\\x([a-f0-9]{2})/gi, (token, long, short, byte) => {
    const cp = Number.parseInt(long ?? short ?? byte, 16);
    return cp <= 0x10ffff ? String.fromCodePoint(cp) : token;
  });
}

function languageSignal(value, category) {
  let text = value.normalize('NFC')
    .replace(/\{\{[^{}]*\}\}|\{[\w.:-]+\}|\$\w+|(?:https?:\/\/|mailto:)\S+/gi, ' ');
  if (text.includes('@')) text = text.replace(/\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/gi, ' ');
  if (category === 'identifiers') text = text.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2');
  const tokens = (text.match(/\p{L}+/gu) ?? []).map((word) => word.toLowerCase());
  const marked = tokens.find((word) => /[äöüßẞ]/u.test(word) && !borrowedTerms.has(word));
  if (marked) return 'German character in ' + marked;
  const vocabulary = tokens.filter((word) => germanWords.has(word));
  if (vocabulary.length) return 'German vocabulary: ' + [...new Set(vocabulary)].slice(0, 4).join(', ');
  if (category === 'identifiers') return '';
  const grammar = [...new Set(tokens.filter((word) => germanGrammar.has(word)))];
  if (grammar.length >= 2 && grammar.some((word) => strongGrammar.has(word))) {
    return 'German grammar: ' + grammar.slice(0, 4).join(', ');
  }
  return '';
}

function normalizeProse(text) {
  return decodeEntities(decodeEscapes(text)).replace(/\s+/g, ' ').trim();
}

function sourceReporter(file, source, findings, kind) {
  const lineStarts = [0, ...Array.from(source.matchAll(/\r\n|\n|\r/g), (match) => match.index + match[0].length)];
  const seen = new Set();
  return (value, offset, category, context) => {
    const text = normalizeProse(value);
    const signal = languageSignal(text, category);
    if (!signal) return;
    if (kind === 'fixture') category = 'fixtures';
    if (kind === 'documentation') category = 'documentation';
    let first = 0;
    let last = lineStarts.length - 1;
    while (first < last) {
      const middle = Math.ceil((first + last) / 2);
      if (lineStarts[middle] <= offset) first = middle;
      else last = middle - 1;
    }
    const line = first + 1;
    const column = offset - lineStarts[first] + 1;
    const identity = [line, column, category, text].join('\0');
    if (seen.has(identity)) return;
    seen.add(identity);
    findings.push({ file, line, column, category, context, signal, text: text.length > 240 ? text.slice(0, 237) + '...' : text });
  };
}

function scanLines(text, offset, report, category, context) {
  for (const match of text.matchAll(/[^\r\n]+/g)) {
    const left = match[0].trimStart();
    if (left) report(left, offset + match.index + match[0].length - left.length, category, context);
  }
}

function asCodeIdentifier(value) {
  return /^[@#][\w./:+-]+$/.test(value) ||
    (/[/@:]/.test(value) && /^[-\w./:@]+$/.test(value)) ||
    /^[a-z][a-z0-9]*_(?:[a-z0-9]+_)*[a-z0-9]+$/.test(value) ||
    /^[A-Z][A-Z0-9]*_(?:[A-Z0-9]+_)*[A-Z0-9]+$/.test(value);
}

function scanMarkup(source, offset, report, context) {
  let cursor = 0;
  let rawTag = '';
  for (const token of source.matchAll(markupToken)) {
    const value = token[0];
    const name = /^<\/?([\w:.-]+)/.exec(value)?.[1].toLowerCase();
    if (rawTag && name !== rawTag) continue;
    const previous = source.slice(cursor, token.index);
    if (rawTag === 'script') {
      scanTypeScript('embedded.js', previous, (text, at, category, reason) =>
        report(text, offset + cursor + at, category, context + ' ' + reason), new Map(), new Map());
    } else if (rawTag === 'style') {
      scanCss(previous, offset + cursor, report);
    } else {
      scanLines(previous, offset + cursor, report, 'display', context + ' text');
    }
    cursor = token.index + value.length;
    if (value.startsWith('<!--')) {
      scanLines(value.slice(4, -3), offset + token.index + 4, report, 'comments', context + ' comment');
    } else if (value.startsWith('<![CDATA[')) {
      scanLines(value.slice(9, -3), offset + token.index + 9, report, 'display', context + ' CDATA');
    } else if (name && !value.startsWith('</')) {
      for (const attr of value.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
        const attrName = attr[1].toLowerCase().replace(/^android:/, '');
        const attrValue = attr[2] ?? attr[3];
        const at = offset + token.index + attr.index + attr[0].length - attrValue.length - 1;
        const attrContext = context + ' attribute ' + attr[1];
        if (inlineEventAttributes.has(attrName)) {
          const sourceOffsets = [];
          const script = decodeEntities(attrValue, sourceOffsets);
          scanTypeScript('embedded.js', script, (text, scriptOffset, category, reason) =>
            report(text, at + sourceOffsets[scriptOffset], category, attrContext + ' ' + reason), new Map(), new Map());
        } else {
          report(attrValue, at, displayAttributes.has(attrName) ? 'display' : 'identifiers', attrContext);
        }
      }
    }
    rawTag = ['script', 'style'].includes(name) && !value.startsWith('</') && !value.endsWith('/>') ? name : '';
  }
  scanLines(source.slice(cursor), offset + cursor, report, 'display', context + ' text');
}

const propertyName = (node) => node?.text ?? '';
const isLiteral = (node) => !!node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node));
const callName = (node) => ts.isPropertyAccessExpression(node) ? node.name.text : propertyName(node);
const parseTs = (file, source) => ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
const isCall = (node) => ts.isCallExpression(node) || ts.isNewExpression(node);
const isPropertyKey = (node) => node.parent.name === node &&
  (ts.isPropertyAssignment(node.parent) || ts.isMethodDeclaration(node.parent) || ts.isPropertyDeclaration(node.parent) ||
   ts.isPropertySignature(node.parent) || ts.isGetAccessorDeclaration(node.parent) || ts.isSetAccessorDeclaration(node.parent));
const isComparison = (node) => ts.isBinaryExpression(node) && [
  ts.SyntaxKind.EqualsEqualsToken, ts.SyntaxKind.EqualsEqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken, ts.SyntaxKind.InKeyword,
].includes(node.operatorToken.kind);

function templateData(node, parsed) {
  let value = node.head.text;
  let key = node.head.text;
  let markup = parsed.text.slice(node.head.getStart(parsed) + 1, node.head.end - 2);
  let end = node.head.end - 2;
  node.templateSpans.forEach((span, index) => {
    const start = span.literal.getStart(parsed) + 1;
    value += ' ' + span.literal.text;
    key += '{v' + index + '}' + span.literal.text;
    markup += parsed.text.slice(end, start).replace(/[^\r\n]/g, ' ');
    end = span.literal.end - (ts.isTemplateTail(span.literal) ? 1 : 2);
    markup += parsed.text.slice(start, end);
  });
  return { value, key, markup };
}

function catalogMap(files, root) {
  const web = new Map();
  const server = new Map();
  for (const [file, source] of files) {
    const webCatalog = webCatalogPath.exec(file);
    if (webCatalog) {
      web.set(webCatalog[1], new Map([...readCatalog(file, root)].map(([key, entry]) => [key, entry.value])));
    } else if (serverCatalogPath.test(file)) {
      const parsed = parseTs(file, source);
      const collect = (node) => {
        if (ts.isPropertyAssignment(node) && isLiteral(node.name) && isLiteral(node.initializer)) {
          server.set(node.name.text, node.initializer.text);
        }
        ts.forEachChild(node, collect);
      };
      collect(parsed);
    }
  }
  return { web, server };
}

function scanTypeScript(file, source, report, webCatalogs, serverCatalog) {
  const parsed = parseTs(file, source);
  const webSource = /^(?:web|docs-site)\//.test(file);
  const serverSource = /^server\//.test(file);
  const catalog = webCatalogPath.test(file) || serverCatalogPath.test(file);
  const translatorScopes = new WeakMap();
  const rootScope = { parent: null, bindings: new Map(), englishSelectors: new Map() };
  const scopeFor = (node) => ts.isSourceFile(node) || ts.isBlock(node) || ts.isFunctionLike(node);
  const resolveBinding = (scope, name) => {
    for (let current = scope; current; current = current.parent) {
      if (current.bindings.has(name)) return current.bindings.get(name);
    }
    return undefined;
  };
  const resolveEnglishSelector = (scope, name) => {
    for (let current = scope; current; current = current.parent) {
      if (current.englishSelectors.has(name)) return current.englishSelectors.get(name);
    }
    return undefined;
  };
  const englishArgument = (initializer) => {
    while (ts.isAsExpression(initializer) || ts.isSatisfiesExpression(initializer) || ts.isParenthesizedExpression(initializer)) initializer = initializer.expression;
    if (!ts.isArrowFunction(initializer)) return undefined;
    const body = initializer.body;
    const returned = ts.isBlock(body) && body.statements.length === 1 && ts.isReturnStatement(body.statements[0])
      ? body.statements[0].expression
      : body;
    if (!returned || !ts.isIdentifier(returned)) return undefined;
    const selected = initializer.parameters.findIndex((parameter) => ts.isIdentifier(parameter.name) && parameter.name.text === returned.text);
    return selected > 0 ? selected : undefined;
  };
  const collectBindings = (node, parentScope) => {
    const scope = scopeFor(node) ? { parent: parentScope, bindings: new Map(), englishSelectors: new Map() } : parentScope;
    translatorScopes.set(node, scope);
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      const selected = englishArgument(node.initializer);
      if (selected !== undefined) scope.englishSelectors.set(node.name.text, selected);
      if (webSource && !catalog && ts.isCallExpression(node.initializer) && ['useT', 'tr'].includes(callName(node.initializer.expression)) && isLiteral(node.initializer.arguments[0])) {
        scope.bindings.set(node.name.text, new Set([node.initializer.arguments[0].text]));
      } else if (ts.isIdentifier(node.initializer)) {
        const inherited = resolveBinding(scope, node.initializer.text);
        if (inherited) scope.bindings.set(node.name.text, inherited);
      }
    }
    ts.forEachChild(node, (child) => collectBindings(child, scope));
  };
  const comments = new Set();
  collectBindings(parsed, rootScope);
  const hasWebKey = (namespaces, key) => [...namespaces].every((namespace) =>
    webCatalogs.get(namespace)?.has(key) || webCatalogs.get('core')?.has(key));

  function contextFor(node, value, key) {
    let holder = node;
    let parent = holder.parent;
    while (parent && (ts.isParenthesizedExpression(parent) || ts.isAsExpression(parent) ||
      (ts.isConditionalExpression(parent) && parent.condition !== holder) ||
      (ts.isBinaryExpression(parent) && [
        ts.SyntaxKind.BarBarToken, ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.QuestionQuestionToken,
      ].includes(parent.operatorToken.kind)))) {
      holder = parent;
      parent = parent.parent;
    }
    if (catalog && isPropertyKey(node)) return ['translation-ids', 'English catalog key'];
    if (catalog) return ['display', 'English catalog value'];
    if (ts.isJsxExpression(parent) && ts.isJsxAttribute(parent.parent)) parent = parent.parent;
    if (ts.isJsxAttribute(parent)) {
      const name = parent.name.getText(parsed).toLowerCase();
      return technicalAttributes.has(name) || (name.startsWith('data-') && !displayAttributes.has(name))
        ? ['identifiers', 'JSX attribute ' + name] : ['display', 'JSX attribute ' + name];
    }
    if (ts.isJsxExpression(parent)) return ['display', 'JSX expression'];
    if (isCall(parent)) {
      const name = callName(parent.expression);
      const args = parent.arguments ?? [];
      const argument = args.indexOf(holder);
      let namespaces = resolveBinding(translatorScopes.get(parent), name);
      if (!namespaces && ts.isCallExpression(parent.expression) && ['useT', 'tr'].includes(callName(parent.expression.expression)) && isLiteral(parent.expression.arguments[0])) {
        namespaces = new Set([parent.expression.arguments[0].text]);
      }
      if (resolveEnglishSelector(translatorScopes.get(parent), name) !== undefined) return ['translation-ids', 'English-selected helper argument'];
      if (argument === 0 && namespaces && hasWebKey(namespaces, key)) return ['translation-ids', 'catalog-backed lookup'];
      if (serverSource && serverErrors.get(name) === argument && serverCatalog.has(key)) {
        return ['translation-ids', 'catalog-backed server error'];
      }
      if (technicalCalls.has(name) || (['fetch', 'navigate', 'add', 'useT', 'tr'].includes(name) && argument === 0)) {
        return ['identifiers', 'argument to ' + name];
      }
      if (isAbsolute(value) && !value.includes(' ')) return ['identifiers', 'path argument to ' + name];
      return ['display', (ts.isTemplateExpression(node) ? 'template argument to ' : 'argument to ') + (name || 'call')];
    }
    if (isPropertyKey(node) || isComparison(parent) || ts.isCaseClause(parent) || ts.isLiteralTypeNode(parent) ||
      ts.isElementAccessExpression(parent) || ts.isImportDeclaration(parent) || ts.isExportDeclaration(parent) ||
      ts.isExternalModuleReference(parent)) return ['identifiers', 'source key or condition'];
    if (ts.isPropertyAssignment(parent)) {
      const name = propertyName(parent.name);
      const forms = parent.parent;
      const call = forms.parent;
      if (webSource && ts.isObjectLiteralExpression(forms) && ts.isCallExpression(call) && call.arguments[1] === forms &&
        ts.isPropertyAccessExpression(call.expression) && call.expression.name.text === 'plural') {
        const namespaces = resolveBinding(translatorScopes.get(call), propertyName(call.expression.expression));
        const other = forms.properties.find((item) => ts.isPropertyAssignment(item) && propertyName(item.name) === 'other');
        if (namespaces && other && isLiteral(other.initializer) && hasWebKey(namespaces, other.initializer.text)) {
          return ['translation-ids', 'catalog-backed plural lookup'];
        }
      }
      if (technicalProperties.has(name.toLowerCase())) return ['identifiers', 'property ' + name];
      if (asCodeIdentifier(value)) return ['identifiers', 'code-shaped value in ' + name];
      return ['display', 'property ' + name];
    }
    return asCodeIdentifier(value)
      ? ['identifiers', 'code-shaped string']
      : ['display', ts.isTemplateExpression(node) ? 'template literal' : 'string literal'];
  }

  function comment(start, end) {
    if (comments.has(start)) return;
    comments.add(start);
    scanLines(source.slice(start, end), start, report, 'comments', 'source comment');
  }
  function visit(node) {
    ts.forEachLeadingCommentRange(source, node.getFullStart(), comment);
    ts.forEachTrailingCommentRange(source, node.end, comment);
    if (ts.isJsxText(node)) {
      scanLines(node.getFullText(parsed), node.getFullStart(), report, 'display', 'JSX text');
    } else if (isLiteral(node) || ts.isTemplateExpression(node)) {
      const offset = node.getStart(parsed) + 1;
      const whole = ts.isTemplateExpression(node) ? templateData(node, parsed)
        : { value: node.text, key: node.text, markup: node.text };
      const [category, context] = contextFor(node, whole.value, whole.key);
      if (category === 'display' && /<(?:[a-z][\w:.-]*[\s/>]|!--)/i.test(whole.markup)) {
        scanMarkup(whole.markup, offset, report, 'embedded markup');
      } else if (category === 'translation-ids') {
        report(whole.key, offset, category, context);
      } else if (ts.isTemplateExpression(node) && /[\r\n]/.test(whole.markup)) {
        scanLines(whole.markup, offset, report, category, context);
      } else {
        report(whole.value, offset, category, context);
      }
    } else if (ts.isIdentifier(node)) {
      const offset = node.getStart(parsed);
      report(node.text, offset, 'identifiers', 'source identifier');
    }
    ts.forEachChild(node, visit);
  }
  visit(parsed);
  return parsed.parseDiagnostics;
}

function scanKotlin(source, report) {
  let position = 0;
  function code(interpolation = false) {
    let depth = interpolation ? 1 : 0;
    while (position < source.length) {
      const start = position;
      if (source.startsWith('//', start) || source.startsWith('/*', start)) {
        const block = source.startsWith('/*', start);
        const end = block ? source.indexOf('*/', start + 2) : source.indexOf('\n', start + 2);
        position = end < 0 ? source.length : end + (block ? 2 : 0);
        scanLines(source.slice(start, position), start, report, 'comments', 'Kotlin comment');
      } else if (source[start] === '"') {
        string();
      } else if (source[start] === "'") {
        position += source[position + 1] === '\\' ? 4 : 3;
      } else {
        position++;
        if (!interpolation) continue;
        if (source[start] === '{') depth++;
        if (source[start] === '}' && --depth === 0) return;
      }
    }
  }
  function string() {
    const delimiter = source.startsWith('"""', position) ? '"""' : '"';
    position += delimiter.length;
    const start = position;
    let cursor = start;
    let staticText = '';
    while (position < source.length && !source.startsWith(delimiter, position)) {
      if (delimiter === '"' && source[position] === '\\') {
        position += 2;
      } else if (source[position] === '$' && source[position + 1] === '{') {
        staticText += source.slice(cursor, position) + ' ';
        position += 2;
        code(true);
        cursor = position;
      } else {
        position++;
      }
    }
    staticText += source.slice(cursor, position);
    const category = asCodeIdentifier(staticText) ? 'identifiers' : 'display';
    report(staticText, start, category, 'Kotlin string');
    position += delimiter.length;
  }
  code();
}

function scanFallback(file, source, offset, report) {
  const shellLike = /\.(?:sh|ya?ml|toml|py|env|properties|example)$|(?:^|\/)(?:Dockerfile|gradlew|\.env\.example)$/.test(file);
  for (const part of source.matchAll(/\/\*[\s\S]*?\*\/|[^\r\n]+/g)) {
    const text = part[0];
    const comment = /^\s*(?:\/\/|\/\*|;|::|REM\s)/i.test(text) || (shellLike && /^\s*#/.test(text));
    const category = comment ? 'comments' : 'display';
    const label = comment ? 'source comment' : 'text or operational output';
    scanLines(text, offset + part.index, report, category, label);
  }
}

function scanCss(source, offset, report) {
  for (const token of source.matchAll(/\/\*[\s\S]*?\*\/|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'/g)) {
    const at = offset + token.index;
    if (token[0].startsWith('/*')) {
      scanLines(token[0], at, report, 'comments', 'CSS comment');
    } else {
      const value = token[0].slice(1, -1);
      const category = asCodeIdentifier(value) ? 'identifiers' : 'display';
      report(value, at + 1, category, 'CSS string');
    }
  }
}

function scanJson(file, source, report) {
  const parsed = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JSON);
  const visit = (node) => {
    if (ts.isStringLiteral(node)) {
      const key = isPropertyKey(node);
      const category = key || asCodeIdentifier(node.text) ? 'identifiers' : 'display';
      report(node.text, node.getStart(parsed) + 1, category, key ? 'JSON key' : 'JSON value');
    }
    ts.forEachChild(node, visit);
  };
  visit(parsed);
  return parsed.parseDiagnostics;
}

function review(file, category, context, line = null) {
  return { file, line, column: null, category, context, signal: null, text: '' };
}

function scanRepository(root) {
  const paths = execFileSync('git', ['-C', root, 'ls-files', '-z', '--cached'], {
    encoding: 'utf8', maxBuffer: 20 * 1024 * 1024, windowsHide: true,
  });
  const tracked = [...new Set(paths.split('\0').filter(Boolean))].sort();
  const inventory = { tracked: tracked.length, scanned: 0, assets: 0, excluded: 0, unscanned: 0, exclusions: [] };
  const findings = [];
  const sources = new Map();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  for (const file of tracked) {
    if (privatePath.test(file)) {
      inventory.excluded++;
      inventory.exclusions.push({ file, reason: 'runtime, dependency, or potentially private data' });
      continue;
    }
    const path = resolve(root, file);
    try {
      const stat = lstatSync(path);
      const target = relative(root, realpathSync(path));
      if (!stat.isFile() || target === '..' || target.startsWith('../') || target.startsWith('..\\') || isAbsolute(target)) {
        findings.push(review(file, 'unscanned', 'tracked path is not a regular file within the checkout'));
        inventory.unscanned++;
        continue;
      }
      if (visualExtensions.has(extname(file).toLowerCase())) {
        inventory.assets++;
        findings.push(review(file, 'visual-review', 'image, video or PDF may contain visible text'));
        continue;
      }
      const bytes = readFileSync(path);
      if (bytes.includes(0)) throw new Error('binary or unsupported text encoding');
      const source = decoder.decode(bytes);
      sources.set(file, source);
    } catch (error) {
      inventory.unscanned++;
      findings.push(review(file, 'unscanned', error.code ?? 'binary or unsupported text encoding'));
    }
  }
  const catalogs = catalogMap(sources, root);
  for (const [file, source] of sources) {
    const extension = extname(file).toLowerCase();
    const kind = fixturePath.test(file) ? 'fixture' : markdownExtensions.has(extension) ? 'documentation' : 'source';
    const report = sourceReporter(file, source, findings, kind);
    let diagnostics;
    if (codeExtensions.has(extension)) {
      diagnostics = scanTypeScript(file, source, report, catalogs.web, catalogs.server);
    } else if (extension === '.json') {
      diagnostics = scanJson(file, source, report);
    } else if (markupExtensions.has(extension)) {
      scanMarkup(source, 0, report, 'markup');
      if (extension === '.svg' && imageBearingSvg.test(source)) {
        findings.push(review(file, 'visual-review', 'SVG images or paths may encode text beyond markup strings'));
      }
    } else if (extension === '.kt' || extension === '.kts') {
      scanKotlin(source, report);
    } else if (extension === '.css') {
      scanCss(source, 0, report);
    } else {
      scanFallback(file, source, 0, report);
    }
    inventory.scanned++;
    if (diagnostics?.length) {
      findings.push(review(file, 'unscanned', 'syntax errors may limit the parser; inspect the source'));
    }
  }
  findings.sort((a, b) => a.file.localeCompare(b.file, 'en') || (a.line ?? 0) - (b.line ?? 0) ||
    (a.column ?? 0) - (b.column ?? 0) || a.category.localeCompare(b.category, 'en'));
  const counts = Object.fromEntries(categories.map((category) => [category, 0]));
  for (const finding of findings) counts[finding.category]++;
  return { inventory, counts, findings };
}

function printSummary(report) {
  const { inventory, counts, findings } = report;
  console.log('English coverage audit');
  console.log(inventory.tracked + ' tracked paths, ' + inventory.scanned + ' text files scanned, ' +
    inventory.assets + ' binary visual assets, ' + inventory.excluded + ' data paths excluded, ' +
    inventory.unscanned + ' paths unreadable or unsupported.');
  for (const category of categories) {
    console.log('\n' + category + ' (' + counts[category] + ')');
    for (const item of findings.filter((finding) => finding.category === category).slice(0, 12)) {
      const place = item.file + (item.line ? ':' + item.line + ':' + item.column : '');
      console.log('  ' + place + ' [' + item.context + ']' + (item.text ? ' ' + item.text : ''));
    }
    if (counts[category] > 12) console.log('  Use --json for all findings.');
  }
}

function main(args) {
  const usage = 'Usage: node scripts/english-audit.mjs [--root <checkout>] [--json] [--fail-on-display]';
  let root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  let json = false;
  let failOnDisplay = false;
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (arg === '--json') json = true;
    else if (arg === '--fail-on-display') failOnDisplay = true;
    else if (arg === '--root' && args[index + 1] && !args[index + 1].startsWith('--')) root = resolve(args[++index]);
    else if (arg === '--help') {
      console.log(usage);
      return 0;
    } else {
      console.error(usage);
      return 2;
    }
  }
  if (execFileSync('git', ['-C', root, 'rev-parse', '--show-prefix'], { encoding: 'utf8', windowsHide: true }).trim()) {
    throw new Error('--root must point to the checkout root');
  }
  const report = scanRepository(realpathSync(root));
  if (json) console.log(JSON.stringify(report, null, 2));
  else printSummary(report);
  return failOnDisplay && report.counts.display > 0 ? 1 : 0;
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (error) {
  console.error('English audit could not run: ' + error.message);
  process.exitCode = 2;
}
