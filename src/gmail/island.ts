import { createRoot, type Root } from 'react-dom/client';
import themeCss from '@/assets/theme.css?inline';
import { applyTheme, type Theme } from './theme';

/**
 * An "island" = one isolated piece of our UI placed somewhere in Gmail.
 * Each has its own Shadow DOM so Gmail's CSS can't touch ours and vice versa.
 */
export interface Island {
  host: HTMLElement;
  root: Root;
  destroy: () => void;
}

/** Current Gmail theme, applied to every island (new ones pick it up on creation). */
const live = new Set<HTMLElement>();
let current: { theme: Theme; chrome: Record<string, string> } = { theme: 'light', chrome: {} };

export function setIslandTheme(theme: Theme, chrome: Record<string, string>) {
  current = { theme, chrome };
  for (const host of live) applyTheme(host, theme, chrome);
}

const ISOLATED_EVENTS = ['keydown', 'keyup', 'keypress', 'click', 'mousedown', 'mouseup', 'pointerdown', 'input', 'focusin'];

export function createIsland(id: string): Island {
  ensureDocumentStyles();
  const host = document.createElement('div');
  host.id = id;
  host.dataset.jobsForGmail = '';
  host.style.cssText = 'all: initial; display: block;';
  applyTheme(host, current.theme, current.chrome);
  live.add(host);

  // React has already handled these inside the shadow root by the time they reach the host;
  // stopping them here keeps Gmail's keyboard shortcuts and click handlers out of our UI.
  for (const type of ISOLATED_EVENTS) host.addEventListener(type, (e) => e.stopPropagation());

  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = themeCss;
  const mount = document.createElement('div');
  shadow.append(style, mount);

  const root = createRoot(mount);
  return {
    host,
    root,
    destroy() {
      root.unmount();
      live.delete(host);
      host.remove();
    },
  };
}

/**
 * Tailwind v4's @property registrations (shadows, rings, transforms rely on them) only work
 * when declared on the document, not inside a shadow root. Fonts need nothing: we use Gmail's own.
 */
function ensureDocumentStyles() {
  if (document.getElementById('jobs-for-gmail-document-styles')) return;
  const properties = themeCss.match(/@property\s+--[\w-]+\s*\{[^}]*\}/g) ?? [];
  const style = document.createElement('style');
  style.id = 'jobs-for-gmail-document-styles';
  style.textContent = properties.join('\n');
  document.head.appendChild(style);
}

export function insertAt(host: HTMLElement, slot: { parent: Element; before: Node | null }) {
  slot.parent.insertBefore(host, slot.before);
}
