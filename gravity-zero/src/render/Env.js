import * as THREE from 'three';

/**
 * Procedural environment map. A cheap HDR-ish equirect (city glow + moon +
 * horizon gradient) prefiltered through PMREM. This is what makes wet metal,
 * glass and the road read as reflective without any screen-space passes.
 */
export function buildEnvironment(renderer) {
  const W = 1024, H = 512;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');

  // sky gradient: near-black zenith -> midnight blue -> hot horizon
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0.00, '#01030a');
  sky.addColorStop(0.34, '#050b1a');
  sky.addColorStop(0.52, '#0a1630');
  sky.addColorStop(0.60, '#123055');
  sky.addColorStop(0.66, '#1d5a7a');
  sky.addColorStop(0.72, '#0a1424');
  sky.addColorStop(1.00, '#03050a');
  g.fillStyle = sky; g.fillRect(0, 0, W, H);

  // city glow smeared along the horizon
  for (let i = 0; i < 90; i++) {
    const x = Math.random() * W;
    const y = H * 0.6 + (Math.random() - 0.5) * H * 0.1;
    const r = 12 + Math.random() * 90;
    const hue = Math.random();
    const col = hue < 0.5 ? '57,224,255' : hue < 0.8 ? '164,92,255' : '255,62,165';
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, `rgba(${col},${0.10 + Math.random() * 0.22})`);
    grd.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }

  // moon
  const mx = W * 0.72, my = H * 0.2, mr = 34;
  const halo = g.createRadialGradient(mx, my, mr * 0.6, mx, my, mr * 7);
  halo.addColorStop(0, 'rgba(190,215,255,0.55)');
  halo.addColorStop(0.35, 'rgba(120,165,230,0.14)');
  halo.addColorStop(1, 'rgba(80,120,200,0)');
  g.fillStyle = halo; g.beginPath(); g.arc(mx, my, mr * 7, 0, 7); g.fill();
  const disc = g.createRadialGradient(mx - mr * 0.3, my - mr * 0.3, 2, mx, my, mr);
  disc.addColorStop(0, 'rgba(238,246,255,1)');
  disc.addColorStop(0.7, 'rgba(196,214,240,1)');
  disc.addColorStop(1, 'rgba(150,170,205,0.85)');
  g.fillStyle = disc; g.beginPath(); g.arc(mx, my, mr, 0, 7); g.fill();

  // a few far bright panels so metal has something to catch
  for (let i = 0; i < 26; i++) {
    const x = Math.random() * W;
    const y = H * 0.58 + Math.random() * H * 0.08;
    g.fillStyle = Math.random() > 0.5 ? 'rgba(120,220,255,0.85)' : 'rgba(210,120,255,0.7)';
    g.fillRect(x, y, 2 + Math.random() * 5, 1 + Math.random() * 2.5);
  }

  const texture = new THREE.CanvasTexture(c);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.colorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const rt = pmrem.fromEquirectangular(texture);
  pmrem.dispose();
  texture.dispose();
  return rt.texture;
}
