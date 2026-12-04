import type { Catalog } from '../registry';

/** English – Settings → Appearance → Style & windows (theme/LookStyle.tsx, the labels and presets of theme/look.ts). */
export default {
  // the section
  Voreinstellungen: 'Presets',
  'Eigene Mischung – wähle oben eine Voreinstellung oder stimme unten fein ab.': 'Your own mix – pick a preset above or fine-tune below.',
  Feineinstellung: 'Fine-tuning',
  Fensterstil: 'Window style',
  Ecken: 'Corners',
  Schatten: 'Shadow',
  Rahmen: 'Border',
  Schriftart: 'Typeface',
  'Schriften, die dein Gerät schon hat – nichts wird nachgeladen. Fehlt eine, springt die nächste ähnliche ein.': 'Fonts your device already has – nothing is downloaded. If one is missing, the closest similar one steps in.',
  Seitenleiste: 'Sidebar',
  'Stil der Seitenleiste': 'Sidebar style',
  Kopfzeile: 'Top bar',
  Hintergrund: 'Background',
  'Hinter den Seiten – am schönsten mit „Glas“ oder einer schwebenden Seitenleiste.': 'Behind the pages – looks best with “Glass” or a floating sidebar.',
  'Stil zurücksetzen': 'Reset style',
  'Farben, Dichte und Schriftgröße bleiben, wie sie sind.': 'Colours, density and font size stay as they are.',

  // window styles


  // corners, shadow, border


  Mittel: 'Medium',
  Rund: 'Round',


  // typefaces
  System: 'System',
  Modern: 'Modern',


  Serif: 'Serif',
  Monospace: 'Monospace',

  // sidebar and top bar


  // backgrounds

  Verlauf: 'Gradient',

  Punkte: 'Dots',


  'Eigenes Bild hochladen': 'Upload your own picture',
  'Anderes Bild hochladen': 'Upload another picture',
  'Wird hochgeladen …': 'Uploading …',
  'Bild entfernen': 'Remove picture',
  'Das Foto wird so abgeschwächt, dass Schrift darauf immer lesbar bleibt.': 'The photo is toned down so that text on it always stays readable.',
  'Dieses Bild kann der Browser nicht lesen – bitte JPG, PNG oder WebP.': 'Your browser cannot read this picture – please use JPG, PNG or WebP.',

  // presets

  Minimal: 'Minimal',


} satisfies Catalog;
