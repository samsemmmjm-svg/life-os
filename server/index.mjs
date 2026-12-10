import {existsSync} from 'node:fs';
import {networkInterfaces} from 'node:os';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import express from 'express';
import {openStore} from './store.mjs';
import {assertPasscodePolicy, createApiRouter} from './api.mjs';
import {t, translate, withLocale} from './i18n.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = join(root, 'dist');
const isCloud = process.env.CLOUD_DEPLOY === '1';
const host = process.env.HOST || (isCloud ? '0.0.0.0' : '127.0.0.1');
const port = Number(process.env.PORT || '3000');
const file = process.env.LIFE_OS_DB ? resolve(process.env.LIFE_OS_DB) : join(root, 'data', 'life.sqlite');
if (!existsSync(join(dist, 'index.html'))) throw new Error('Run npm run dev to build the app first.');
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be between 1 and 65535.');
if (!['127.0.0.1', 'localhost', '0.0.0.0', '::1'].includes(host)) throw new Error('Use a local HOST address.');
const localNames = new Set(['127.0.0.1', 'localhost', '[::1]']);
if (host === '0.0.0.0' && process.env.LIFE_OS_ALLOWED_HOST) localNames.add(process.env.LIFE_OS_ALLOWED_HOST);
assertPasscodePolicy();
const store = await openStore(file);
const app = express();
app.disable('x-powered-by');
app.use(withLocale);
app.use((req, res, next) => {
  const hostHeader = req.headers.host;
  let url;
  try {
    url = new URL(`http://${hostHeader}`);
  } catch {
    return res.status(400).json({error: t('error.hostInvalid')});
  }
  if (!isCloud && (!hostHeader || !localNames.has(url.hostname) || url.username || url.password || url.pathname !== '/')) {
    return res.status(403).json({error: t('error.localOnly')});
  }
  res.set({
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; font-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  });
  next();
});
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  const origin = req.get('Origin');
  if (req.get('Sec-Fetch-Site') === 'cross-site' || (origin && !isCloud && origin !== `http://${req.headers.host}` && origin !== `https://${req.headers.host}`)) {
    return res.status(403).json({error: t('error.originNotAllowed')});
  }
  if (['POST', 'PUT', 'PATCH'].includes(req.method) && !req.is('application/json')) {
    return res.status(415).json({error: t('error.jsonRequired')});
  }
  next();
}, express.json({limit: '128kb'}), createApiRouter(store));
app.use('/api', (_req, res) => res.status(404).json({error: t('error.routeNotFound')}));
app.use(express.static(dist, {
  setHeaders: (res, path) => res.setHeader('Cache-Control', path.startsWith(join(dist, 'assets') + '/') ? 'public, max-age=31536000, immutable' : 'no-cache'),
}));
app.use((_req, res) => res.status(404).type('text').send(t('error.pageNotFound')));
app.use((err, _req, res, _next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({error: t('error.payloadTooLarge')});
  if (err.type === 'entity.parse.failed') return res.status(400).json({error: t('error.payloadInvalid')});
  console.error(err);
  res.status(500).json({error: t('error.generic')});
});
// Startup logs have no request, so they stay Arabic.
const log = (key, params) => translate('ar', key, params);

function runBackup() {
  try {
    const {created, backup} = store.createBackup();
    if (created && backup) console.log(log('boot.backupCreated', {name: backup.name}));
  } catch (error) {
    console.error(log('boot.backupFailed', {message: error.message}));
  }
}
runBackup();
const backupTimer = setInterval(runBackup, 60 * 60 * 1000);
backupTimer.unref();
const server = app.listen(port, host, () => {
  console.log(log('boot.ready', {url: `http://${host === '::1' ? '[::1]' : '127.0.0.1'}:${port}/`}));
  console.log(log('boot.database', {file}));
  if (host === '0.0.0.0') {
    console.warn(log('boot.networkExposed'));
    // Saying the address out loud beats a bare 403 when someone opens it from a phone.
    if (!process.env.LIFE_OS_ALLOWED_HOST) {
      const local = Object.values(networkInterfaces()).flat()
        .find((entry) => entry && entry.family === 'IPv4' && !entry.internal)?.address;
      console.warn(local ? log('boot.lanHint', {ip: local}) : log('boot.noLan'));
    }
  }
});
server.on('error', (error) => {
  console.error(error.message);
  clearInterval(backupTimer);
  store.close();
  process.exitCode = 1;
});
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    clearInterval(backupTimer);
    server.close(() => store.close());
  });
}
