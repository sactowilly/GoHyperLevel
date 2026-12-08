import type { IconName } from '../../icons';

/**
 * The block types of the page builder: what the editor shows to fill in (fields, repeatable items) and the values a new block
 * starts with. The server renders them (server/services/site-blocks.ts and the modules that add blocks); this is only the form.
 */

export type FieldType = 'text' | 'textarea' | 'number' | 'image' | 'form' | 'calendar' | 'product' | 'collection' | 'component' | 'select' | 'datetime' | 'code' | 'bool' | 'link';
export type Opt = string | [value: string, label: string];
export type F = [key: string, type: FieldType, label: string, opts?: Opt[]];
export interface ItemSpec {
  key: string;
  label: string;
  fields: F[];
}
export interface BlockSpec {
  label: string;
  icon: IconName;
  group: string;
  fields: F[];
  items?: ItemSpec;
  init: Record<string, any>;
  /** One line under the title of the inspector. */
  hint?: string;
  /** No colour/padding/alignment controls (spacers, raw code). */
  plain?: boolean;
}

export const GROUPS = ["Basics", "Sections", "Sell & collect", "Content", "Advanced"];

export const BLOCKS: Record<string, BlockSpec> = {
  heading: { label: "Heading", icon: 'heading', group: "Basics", fields: [['text', 'text', 'Text'], ['level', 'select', "Level", [['1', "H1 – main title"], ['2', 'H2'], ['3', 'H3']]]], init: { text: "Heading", level: 2 }, hint: "Exactly one H1 per page; then H2, H3 – this helps Google and screen readers." },
  text: { label: 'Text', icon: 'text', group: "Basics", fields: [['text', 'textarea', "Text (**bold**, *italic*, [link](https://…), - list)"]], init: { text: "Your text here." } },
  image: { label: "Image", icon: 'image', group: "Basics", fields: [['src', 'image', "Image"], ['alt', 'text', "Alt text (what can be seen?)"], ['width', 'number', "Width in %"]], init: { width: 100, align: 'center' }, hint: "Uploading creates smaller versions for phones (srcset); width and height prevent layout jumps." },
  button: { label: 'Button', icon: 'button', group: "Basics", fields: [['text', 'text', 'Text'], ['url', 'link', 'Link'], ['text2', 'text', "Second button (optional)"], ['url2', 'link', "Link of the second button"]], init: { text: 'Get started now', url: '#', align: 'center' } },
  video: { label: 'Video', icon: 'video', group: "Basics", fields: [['url', 'text', "YouTube or Vimeo link"], ['title', 'text', "Title (for screen readers)"]], init: { url: '' } },
  divider: { label: "Divider", icon: 'divider', group: "Basics", fields: [], init: {} },
  spacer: { label: "Spacer", icon: 'spacer', group: "Basics", fields: [['height', 'number', "Height (px)"]], init: { height: 40 }, plain: true },

  hero: { label: 'Hero', icon: 'hero', group: "Sections", fields: [['heading', 'text', "Heading (H1)"], ['subheading', 'textarea', "Subheading"], ['button_text', 'text', "Button text"], ['button_url', 'link', "Button link"], ['image', 'image', "Image"], ['image_alt', 'text', "Alt text of the image"]], init: { heading: "Big headline", subheading: "What you offer, in one sentence.", align: 'center' } },
  cta: { label: "CTA", icon: 'button', group: "Sections", fields: [['heading', 'text', "Heading"], ['text', 'textarea', 'Text'], ['button_text', 'text', "Button text"], ['button_url', 'link', "Button link"], ['button2_text', 'text', "Second button"], ['button2_url', 'link', "Link of the second button"], ['style', 'select', 'Look', [['', "Brand colour"], ['dark', "Dark"], ['light', "Light"]]]], init: { heading: "Ready for the next step?", text: "Talk to us – no strings attached.", button_text: "Get in touch", button_url: '#' } },
  features: { label: "Benefits", icon: 'features', group: "Sections", fields: [['heading', 'text', "Heading"]], items: { key: 'items', label: "Benefit", fields: [['icon', 'text', "Icon/emoji"], ['title', 'text', "Title"], ['text', 'textarea', 'Text']] }, init: { heading: "Your benefits", items: [{ icon: '✓', title: "Benefit", text: "Description" }] } },
  steps: { label: 'Steps', icon: 'list', group: "Sections", fields: [['heading', 'text', "Heading"]], items: { key: 'items', label: "Step", fields: [['title', 'text', "Title"], ['text', 'textarea', 'Text']] }, init: { heading: "How it works", items: [{ title: "Contact", text: "You get in touch with us." }, { title: "Conversation", text: "We clarify your goals." }, { title: "Implementation", text: "We get going." }] } },
  stats: { label: "Numbers", icon: 'gauge', group: "Sections", fields: [['heading', 'text', "Heading"]], items: { key: 'items', label: "Number", fields: [['value', 'text', "Value (e.g. 500+)"], ['label', 'text', "Label"]] }, init: { items: [{ value: '10+', label: "years of experience" }, { value: '500+', label: "Customers" }, { value: '4,9', label: "Rating" }] } },
  logos: { label: 'Logos', icon: 'shield', group: "Sections", fields: [['heading', 'text', "Line above (e.g. As seen in)"], ['grayscale', 'bool', "Show in grey"]], items: { key: 'items', label: 'Logo', fields: [['src', 'image', 'Logo'], ['alt', 'text', "Company name"], ['url', 'link', 'Link (optional)']] }, init: { heading: "Trusted by", grayscale: true, items: [] } },
  gallery: { label: "Gallery", icon: 'grid', group: "Sections", fields: [['heading', 'text', "Heading"], ['columns', 'select', "Columns", ['2', '3', '4']]], items: { key: 'items', label: "Image", fields: [['src', 'image', "Image"], ['alt', 'text', "Alt text"]] }, init: { columns: 3, items: [] } },
  testimonial: { label: "Testimonial", icon: 'quote', group: "Sections", fields: [['quote', 'textarea', "Quote"], ['author', 'text', 'Name']], init: { quote: "Great!", author: "Customer", align: 'center' } },
  faq: { label: 'FAQ', icon: 'faq', group: "Sections", fields: [['heading', 'text', "Heading"]], items: { key: 'items', label: "Question", fields: [['q', 'text', "Question"], ['a', 'textarea', 'Answer']] }, init: { heading: "Frequently asked questions", items: [{ q: "Question?", a: "Answer." }] } },
  pricing: { label: "Pricing", icon: 'price', group: "Sections", fields: [['heading', 'text', "Heading"]], items: { key: 'items', label: "Package", fields: [['name', 'text', 'Name'], ['price', 'text', "Price"], ['features', 'textarea', "Features (one per line)"], ['button_text', 'text', "Button text"], ['button_url', 'link', "Button link"]] }, init: { heading: "Pricing", items: [{ name: "Basic", price: "€49", features: "Feature 1\nFeature 2", button_text: 'Choose', button_url: '#' }] } },

  form: { label: "Form", icon: 'forms', group: "Sell & collect", fields: [['heading', 'text', "Heading"], ['form_id', 'form', "Form"]], init: { heading: "Sign up now" } },
  calendar: { label: "Calendars", icon: 'calendars', group: "Sell & collect", fields: [['calendar_slug', 'calendar', "Calendars"]], init: {} },
  product: {
    label: "Product / checkout",
    icon: 'cart',
    group: "Sell & collect",
    fields: [['product_id', 'product', "Product"], ['heading', 'text', "Heading (empty = product name)"], ['text', 'textarea', "Text (empty = product description)"], ['badge', 'text', "Badge (e.g. Popular)"], ['button_text', 'text', "Button text"], ['highlight', 'bool', "Highlight"], ['show_bump', 'bool', "Announce the add-on offer (order bump)"]],
    init: { button_text: "Order now", show_bump: true },
    hint: "Price, tax note and withdrawal notices come from the product and the legal texts. Ordering happens on the checkout page – that is where the legally compliant order button is.",
  },
  countdown: { label: 'Countdown', icon: 'countdown', group: "Sell & collect", fields: [['until', 'datetime', "Ends on"]], init: { until: '' } },
  store_products: {
    label: "Store: product list",
    icon: 'cart',
    group: "Sell & collect",
    fields: [['heading', 'text', "Heading"], ['collection', 'text', "Collection (short name, empty = all products)"], ['columns', 'select', "Columns", ['2', '3', '4']], ['limit', 'number', "At most this many products"], ['detail_url', 'link', "Page with the block “Store: product detail” (optional)"], ['button_text', 'text', "Button text"]],
    init: { heading: "Our products", columns: 3, limit: 12, button_text: "Add to cart" },
    hint: "Shows the products published in the online store with price, variants and “Add to cart”. Payment happens at the store’s checkout.",
  },
  store_product: {
    label: "Store: product detail",
    icon: 'products',
    group: "Sell & collect",
    fields: [['product_id', 'product', "Product (empty = the product the list links to)"], ['heading', 'text', "Heading (empty = product name)"], ['heading_level', 'select', "Heading level", [['1', 'H1'], ['2', 'H2']]], ['show_description', 'bool', "Show description"], ['button_text', 'text', "Button text"]],
    init: { show_description: true, button_text: "Add to cart" },
    hint: "Images, price, variants with stock and quantity. Without a chosen product the block shows the product the product list links to (?product=…) – one page for all products.",
  },

  collection: {
    label: "Collection (CMS)",
    icon: 'library',
    group: "Content",
    fields: [
      ['collection_id', 'collection', "Collection"],
      ['heading', 'text', "Heading"],
      ['heading_level', 'select', "Heading level", [['2', 'H2'], ['1', 'H1'], ['3', 'H3']]],
      ['layout', 'select', 'Darstellung', [['', "As in the collection"], ['grid', "Grid"], ['list', "List"]]],
      ['columns', 'select', "Columns", [['', "As in the collection"], '1', '2', '3', '4']],
      ['limit', 'number', "At most this many entries (0 = all)"],
      ['show_filters', 'bool', "Show filters and search"],
      ['paginate', 'bool', "Paginate"],
      ['filter_field', 'text', "Only entries with field … (field key)"],
      ['filter_value', 'text', "… equal to the value"],
      ['sort_field', 'text', "Sort by field (key)"],
      ['sort_dir', 'select', "Direction", [['', "As in the collection"], ['asc', "Ascending"], ['desc', "Descending"]]],
      ['button_text', 'text', "Text of the link to the entry"],
    ],
    init: { heading: '', heading_level: 2 },
    hint: "Shows the published entries of a collection as cards. Each entry also gets a page of its own.",
  },
  search: { label: "Search", icon: 'search', group: "Content", fields: [['heading', 'text', "Heading"], ['placeholder', 'text', "Placeholder"]], init: { heading: "Search", placeholder: "What are you looking for?" } },
  component: { label: "Component", icon: 'puzzle', group: "Content", fields: [['component_id', 'component', "Component"]], init: {}, plain: true, hint: "A change to the component shows on every page that uses it." },

  html: { label: "Custom code", icon: 'code', group: "Advanced", fields: [['html', 'code', "HTML (tracking pixels, embeds…)"]], init: { html: '' }, plain: true, hint: "Loaded only after consent when the cookie banner is on." },
};

/** Block types a person can add (not the layout containers). */
export const BLOCK_TYPES = Object.keys(BLOCKS);

/** Values of the select-fields that hold numbers (the server wants numbers there). */
const NUMERIC = new Set(['level', 'heading_level', 'columns']);
export const coerce = (key: string, v: string): string | number => (NUMERIC.has(key) && v !== '' && Number.isFinite(Number(v)) ? Number(v) : v);

/** The keys that carry picture dimensions next to an image field (`image` → image_w, … ; `src` → w, …). */
export function imageKeys(key: string): { w: string; h: string; srcset: string } {
  return key === 'image' ? { w: 'image_w', h: 'image_h', srcset: 'image_srcset' } : { w: 'w', h: 'h', srcset: 'srcset' };
}
