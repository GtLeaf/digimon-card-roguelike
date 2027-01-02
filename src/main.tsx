import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles/index.css';
import { startOffline } from './pwa/offline';
import { startSound } from './ui/sound';
import { lang, t } from './lang';
document.documentElement.lang = t('zh-CN', lang);
document.title = t(document.title, 'Digital Journey · Timeline Card Game');
startOffline();
startSound();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
