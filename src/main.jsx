import React from 'react';
import { createRoot } from 'react-dom/client';
import { StoreProvider } from './store.jsx';
import App from './App.jsx';
import { startLiquid } from './liquid.js';
import './styles.css';
import './storefront/storefront.css';
import './storefront/phase3.css';
import './storefront/landing.css';
import './storefront/phase4.css';
import './admin/phase4.css';
import './storefront/print3d.css';
import './admin/phase3-admin.css';
import './glass.css';
import './admin/pro.css';
import './storefront/theme.css';
import './storefront/polish.css';

startLiquid();

createRoot(document.getElementById('root')).render(
  <StoreProvider><App /></StoreProvider>
);
