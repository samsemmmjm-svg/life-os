import '@fontsource-variable/cairo';
import './styles.css';
import {createRoot} from 'react-dom/client';
import App from './App';
import {NoticeProvider} from './notices';
import {I18nProvider} from './i18n/provider';
import {ErrorBoundary} from './ErrorBoundary';

const root = document.getElementById('root');
if (!root) throw new Error('Missing app root');
createRoot(root).render(<I18nProvider><NoticeProvider><ErrorBoundary><App/></ErrorBoundary></NoticeProvider></I18nProvider>);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', {updateViaCache: 'none'}).catch((error) => console.warn('Service worker:', error));
  });
}
