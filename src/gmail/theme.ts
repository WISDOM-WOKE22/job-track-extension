/**
 * Follow Gmail's own theme (Settings → Themes), which is independent of the OS setting.
 *
 * Detection reads what Gmail actually paints: the colour of the nav text (Gmail switches it to
 * light text on dark and image-dark themes) and the page background. We also sample a few
 * Gmail chrome colours so our "Jobs" row matches the rows around it exactly.
 */
export type Theme = 'light' | 'dark';

export const THEME_KEY = 'jobs.theme';

type RGBA = [number, number, number, number];

function parse(c: string | null | undefined): RGBA | null {
  const m = c?.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?/);
  if (!m) return null;
  const a = m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
  return [Number(m[1]), Number(m[2]), Number(m[3]), a];
}

const luminance = ([r, g, b]: RGBA) => {
  const ch = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
};

/** First non-transparent background going up from `el`. */
function backgroundOf(el: Element | null): RGBA | null {
  for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
    const c = parse(getComputedStyle(n).backgroundColor);
    if (c && c[3] > 0.5) return c;
  }
  return parse(getComputedStyle(document.body).backgroundColor);
}

/** The "Inbox" row label in Gmail's left nav (stable across layouts: it links to #inbox). */
const inboxLink = () => document.querySelector<HTMLElement>('[role="navigation"] a[href$="#inbox"]');

export function detectGmailTheme(): Theme {
  // 1. Nav text colour: the most reliable signal, also for picture themes.
  const link = inboxLink();
  const text = link ? parse(getComputedStyle(link).color) : null;
  if (text) return luminance(text) > 0.45 ? 'dark' : 'light';
  // 2. Main panel / page background.
  const bg = backgroundOf(document.querySelector('[role="main"]')) ?? backgroundOf(document.body);
  if (bg) return luminance(bg) < 0.2 ? 'dark' : 'light';
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/** Gmail's real chrome colours, so the injected nav row blends in under any theme. */
export function sampleGmailChrome(): Record<string, string> {
  const out: Record<string, string> = {};
  const link = inboxLink();
  if (link) {
    const ink = getComputedStyle(link).color;
    if (parse(ink)) out['--color-gmail-ink'] = ink;
  }
  // Selected nav row (whichever folder is open) gives the selection fill.
  const selected = document.querySelector('[role="navigation"] .nZ, [role="navigation"] [aria-selected="true"]');
  const sel = selected && backgroundOf(selected);
  if (sel && sel[3] > 0.5) out['--color-gmail-selected'] = `rgb(${sel[0]} ${sel[1]} ${sel[2]})`;
  return out;
}

/** Apply a theme to an island host (its shadow-root CSS reads :host([data-theme])). */
export function applyTheme(host: HTMLElement, theme: Theme, chrome: Record<string, string>) {
  if (host.dataset.theme !== theme) host.dataset.theme = theme;
  for (const [k, v] of Object.entries(chrome)) if (host.style.getPropertyValue(k) !== v) host.style.setProperty(k, v);
}

/**
 * Call `onChange` with the current theme now and whenever Gmail's theme changes.
 * Gmail swaps stylesheets and body classes when the theme changes; a light poll covers the rest.
 */
export function watchGmailTheme(onChange: (theme: Theme, chrome: Record<string, string>) => void): () => void {
  let last = '';
  const check = () => {
    const theme = detectGmailTheme();
    const chrome = sampleGmailChrome();
    const key = theme + JSON.stringify(chrome);
    if (key === last) return;
    last = key;
    onChange(theme, chrome);
    // Let the popup match the Gmail theme too.
    void browser.storage.local.set({ [THEME_KEY]: theme }).catch(() => {});
  };
  check();
  const mo = new MutationObserver(() => queueMicrotask(check));
  mo.observe(document.head, { childList: true });
  mo.observe(document.body, { attributes: true, attributeFilter: ['class', 'style'] });
  const timer = window.setInterval(check, 2000);
  return () => {
    mo.disconnect();
    window.clearInterval(timer);
  };
}
