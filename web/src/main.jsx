import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { ErrorScreen } from './components/ErrorScreen.jsx';
import './styles.css';
import { watchForUpdates } from './lib/update.js';

watchForUpdates();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorScreen>
      <App />
    </ErrorScreen>
  </StrictMode>
);
