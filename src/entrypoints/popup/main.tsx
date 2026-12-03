import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/assets/fonts.css';
import '@/assets/theme.css';
import { PopupApp } from '@/features/popup/PopupApp';

// Same theme as the user's Gmail (remembered by the content script), else the OS setting.
const THEME_KEY = 'jobs.theme';
const os = () => (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
const setTheme = (t: unknown) => (document.documentElement.dataset.theme = t === 'dark' || t === 'light' ? t : os());
setTheme(undefined);
void browser.storage.local.get(THEME_KEY).then((r) => setTheme(r[THEME_KEY])).catch(() => {});
browser.storage.onChanged.addListener((c, area) => area === 'local' && THEME_KEY in c && setTheme(c[THEME_KEY]?.newValue));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PopupApp />
  </StrictMode>,
);
