import '@fontsource-variable/cairo';
import './styles.css';
import {createRoot} from 'react-dom/client';
import App from './App';
import {NoticeProvider} from './notices';
import {I18nProvider} from './i18n/provider';
import {ErrorBoundary} from './ErrorBoundary';
import {ensureLocale, getLocale} from './i18n';

const root = document.getElementById('root');
if (!root) throw new Error('Missing app root');

// A reader whose saved language is English or French waits one small request
// instead of watching the UI flip from Arabic into their language.
async function start() {
  await ensureLocale(getLocale());
  createRoot(root as HTMLElement).render(<I18nProvider><NoticeProvider><ErrorBoundary><App/></ErrorBoundary></NoticeProvider></I18nProvider>);
}

void start();

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', {updateViaCache: 'none'}).catch((error) => console.warn('Service worker:', error));
  });
}
