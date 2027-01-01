import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';
import { watchUpdates } from './update';

// 空き容量が減ったときに記録を消さないよう、ブラウザに依頼する。断られても使える。
void navigator.storage?.persist?.().catch(() => {});

watchUpdates();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
