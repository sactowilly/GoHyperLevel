import { STYLE_KEYS, type Backdrop, type Border, type HeaderStyle, type Radius, type Shadow, type SideStyle, type Surface, type Typeface } from '../../../server/services/appearance-model';
import { STYLE_DEFAULTS, type StyleInput } from './look';

/**
 * Stil & Fenster, the editor's side: the labels of every choice and the one-click presets. Kept apart from look.ts (the CSS
 * variables every page needs from the first paint), so they travel with the lazy settings page, not in the first download.
 */

// --- labels (German = message ids of the `look` namespace, web/src/i18n/en/look.ts) ---------------------------------

export const SURFACE_LABEL: Record<Surface, [string, string]> = {
  standard: ["Default", "Fine border, clear surfaces – HyperLevel as you know it."],
  flat: ["Flat", "No borders or shadows, just calm surfaces."],
  classic: ["Classic", "Borders with a light shadow, like a desktop program."],
  soft: ["Soft", "Generous rounding and soft, floating shadows."],
  glass: ["Glass", "Translucent cards that let the background shine through."],
  brutal: ["Bold edges", "Square, strong borders and hard shadows."],
};
export const RADIUS_LABEL: Record<Radius, string> = { auto: "Like the style", square: "Square", small: "Slight", medium: 'Medium', large: 'Round', round: "Very round" };
export const SHADOW_LABEL: Record<Shadow, string> = { auto: "Like the style", none: "None", subtle: "Faint", medium: 'Medium', strong: "Strong" };
export const BORDER_LABEL: Record<Border, string> = { auto: "Like the style", on: "With border", off: "No border" };
export const TYPEFACE_LABEL: Record<Typeface, string> = { system: 'System', modern: 'Modern', humanist: "Humanist", geometric: "Geometric", rounded: "Rounded & friendly", serif: 'Serif', mono: 'Monospace' };
export const SIDE_STYLE_LABEL: Record<SideStyle, [string, string]> = {
  solid: ["Solid", "A continuous bar in the theme’s colour."],
  floating: ["Floating", "Set apart with rounded corners and a shadow."],
  blend: ["Seamless", "In the page colour, separated only by a line."],
};
export const HEADER_LABEL: Record<HeaderStyle, [string, string]> = {
  solid: ["Solid", "The top bar as its own surface with a line."],
  clear: ["Open", "In the page colour, without a line."],
  glass: ["Frosted glass", "Translucent – the content shows through as you scroll."],
  floating: ["Floating", "A rounded bar floating above the page."],
};
export const BACKDROP_LABEL: Record<Backdrop, string> = { plain: "Plain", gradient: 'Gradient', aurora: "Aurora", dots: 'Dots', grid: "Grid", image: "Own picture" };

// --- presets -----------------------------------------------------------------------------------------------------

export interface LookPreset {
  id: string;
  name: string;
  blurb: string;
  style: StyleInput;
}

const preset = (id: string, name: string, blurb: string, s: Partial<StyleInput>): LookPreset => ({ id, name, blurb, style: { ...STYLE_DEFAULTS, ...s } });

/** One click sets every style key (colours, density and font size stay as they are). */
export const LOOK_PRESETS: LookPreset[] = [
  preset('standard', "Default", "The familiar HyperLevel: borders, clear surfaces, system font.", {}),
  preset('minimal', 'Minimal', "Flat and seamless – nothing distracts from the content.", { surface: 'flat', typeface: 'modern', side_style: 'blend', header: 'clear' }),
  preset('classic', "Classic", "Borders and faint shadows like a desktop program.", { surface: 'classic', typeface: 'humanist' }),
  preset('soft', "Soft", "Generous rounding, floating bars, a gentle gradient.", { surface: 'soft', typeface: 'rounded', side_style: 'floating', header: 'floating', backdrop: 'gradient' }),
  preset('glass', "Glass", "Translucent windows over aurora light, a frosted-glass top bar.", { surface: 'glass', typeface: 'modern', side_style: 'floating', header: 'glass', backdrop: 'aurora' }),
  preset('editorial', "Editorial", "A serif typeface on a dot grid – calm like a magazine.", { surface: 'flat', radius: 'small', border: 'on', typeface: 'serif', side_style: 'blend', header: 'clear', backdrop: 'dots' }),
  preset('brutal', "Bold edges", "Square windows, strong borders, hard shadows on a grid.", { surface: 'brutal', typeface: 'geometric', backdrop: 'grid' }),
];

/** The preset the current choice matches ('' = hand-tuned). */
export const presetOf = (s: StyleInput): string => LOOK_PRESETS.find((p) => STYLE_KEYS.every((k) => p.style[k] === s[k]))?.id ?? '';
