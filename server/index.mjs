import {existsSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import express from 'express';
import {openStore} from './store.mjs';
import {assertPasscodePolicy, createApiRouter} from './api.mjs';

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
app.use((req, res, next) => {
  const hostHeader = req.headers.host;
  let url;
  try {
    url = new URL(`http://${hostHeader}`);
  } catch {
    return res.status(400).json({error: 'عنوان الخادم غير صالح.'});
  }
  if (!isCloud && (!hostHeader || !localNames.has(url.hostname) || url.username || url.password || url.pathname !== '/')) {
    return res.status(403).json({error: 'افتح التطبيق من عنوانه المحلي.'});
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
    return res.status(403).json({error: 'يُسمح بالطلبات من التطبيق المحلي فقط.'});
  }
  if (['POST', 'PUT', 'PATCH'].includes(req.method) && !req.is('application/json')) {
    return res.status(415).json({error: 'أرسل البيانات بصيغة JSON.'});
  }
  next();
}, express.json({limit: '128kb'}), createApiRouter(store));
app.use('/api', (_req, res) => res.status(404).json({error: 'العنوان المطلوب غير موجود.'}));
app.use(express.static(dist, {
  setHeaders: (res, path) => res.setHeader('Cache-Control', path.startsWith(join(dist, 'assets') + '/') ? 'public, max-age=31536000, immutable' : 'no-cache'),
}));
app.use((_req, res) => res.status(404).type('text').send('الصفحة غير موجودة.'));
app.use((err, _req, res, _next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({error: 'البيانات أكبر من الحد المسموح.'});
  if (err.type === 'entity.parse.failed') return res.status(400).json({error: 'البيانات المرسلة غير صالحة.'});
  console.error(err);
  res.status(500).json({error: 'تعذّر إتمام الطلب. حاول مرة أخرى.'});
});
function runBackup() {
  try {
    const {created, backup} = store.createBackup();
    if (created && backup) console.log(`نسخة احتياطية تلقائية: ${backup.name}`);
  } catch (error) {
    console.error(`تعذّر إنشاء النسخة الاحتياطية: ${error.message}`);
  }
}
runBackup();
const backupTimer = setInterval(runBackup, 60 * 60 * 1000);
backupTimer.unref();
const server = app.listen(port, host, () => {
  console.log(`مسار: http://${host === '::1' ? '[::1]' : '127.0.0.1'}:${port}/`);
  console.log(`SQLite: ${file}`);
  if (host === '0.0.0.0') console.warn('تنبيه: يستمع الخادم على كل واجهات الشبكة مع حماية رمز الدخول للـ API.');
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
