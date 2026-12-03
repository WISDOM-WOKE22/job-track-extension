import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/assets/fonts.css';
import '@/assets/theme.css';
import { PopupApp } from '@/features/popup/PopupApp';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PopupApp />
  </StrictMode>,
);
