import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { startSharing } from './data/live';
import { readAgainIfListChanged } from './data/names';
import './styles.css';

void readAgainIfListChanged();
startSharing();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
