import { createRoot } from 'react-dom/client';
import './app.css';
import App from './App';
import { initLang } from './i18n';

initLang();

const el = document.getElementById('root');
if (el) createRoot(el).render(<App />);
