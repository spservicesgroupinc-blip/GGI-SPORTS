import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { Recovery } from './components/Recovery';
import { registerUpdates } from './services/updates';

registerUpdates();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Recovery><App /></Recovery>
  </StrictMode>,
);
