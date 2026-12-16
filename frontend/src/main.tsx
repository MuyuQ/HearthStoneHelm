import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { MatchOverlay } from './components/MatchOverlay';
import './styles.css';

if (window.hsDesktop?.onOverlay) document.documentElement.dataset.overlay = 'true';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {window.hsDesktop?.onOverlay ? <MatchOverlay /> : <App />}
  </React.StrictMode>
);
