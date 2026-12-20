import * as THREE from 'three';
import { App } from './core/App.js';

window.THREE_VERSION = THREE.REVISION;

const fatal = (err) => {
  console.error('[GZ] fatal', err);
  const el = document.getElementById('fatal');
  if (el) {
    document.getElementById('boot')?.classList.add('done');
    el.hidden = false;
    document.getElementById('fatalMsg').textContent = err?.message || String(err);
    document.getElementById('fatalStack').textContent = err?.stack || '';
    document.getElementById('fatalReload').onclick = () => location.reload();
  }
};

addEventListener('error', (e) => fatal(e.error || new Error(e.message)));
addEventListener('unhandledrejection', (e) => fatal(e.reason || new Error('unhandled rejection')));

const canvas = document.getElementById('gl');
const app = new App(canvas);
window.__GZ = app;              // handy for the developer panel / console probing

app.init().catch(fatal);
