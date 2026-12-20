import './styles.css';
import { Game } from './game.js';
import { fail } from './core/diagnostics.js';

const boot = document.getElementById('boot');
const msg = document.getElementById('bootMsg');

function setBoot(p, text) {
  const bar = document.getElementById('bootBar');
  if (bar) bar.style.width = `${Math.round(p * 100)}%`;
  if (text && msg) msg.textContent = text;
}

async function bootGame() {
  try {
    setBoot(0.02, 'WAKING THE STATION');
    const game = new Game({ canvas: document.getElementById('gl') });
    window.__abyss = game;
    await game.init();
    setBoot(1, 'READY');
    document.getElementById('boot')?.classList.add('done');
  } catch (err) {
    fail(err);
  }
}

if (document.readyState === 'loading') addEventListener('DOMContentLoaded', bootGame, { once: true });
else bootGame();

addEventListener('error', (e) => { if (e.error) fail(e.error); });
addEventListener('unhandledrejection', (e) => { if (e.reason) fail(e.reason); });
