import * as THREE from 'three';
import { SkyDome } from '../render/SkyDome.js';
import { buildEnvironment } from '../render/Env.js';
import { Highway, ROAD } from './Highway.js';
import { City } from './City.js';
import { Traffic } from './Traffic.js';
import { Rain } from './Rain.js';
import { RNG, clamp } from '../core/mathx.js';

/**
 * Owns the environment: sky, lighting, highway, city, traffic, rain, weather.
 * Everything recycled relative to the camera; no per-frame allocation.
 */
export class World {
  constructor({ scene, renderer, settings }) {
    this.scene = scene;
    this.settings = settings;
    this.rng = new RNG(31337);
    this.time = 0;
    this.flash = 0;
    this._nextLightning = 6 + Math.random() * 8;

    const s = settings.values;

    scene.fog = new THREE.FogExp2(0x0a1526, 0.0042 * (s.fog ?? 1));
    scene.background = new THREE.Color(0x05070d);

    this.envMap = buildEnvironment(renderer);
    scene.environment = this.envMap;

    // ---- lighting rig: one moon key + hemisphere fill + one engine bounce
    this.hemi = new THREE.HemisphereLight(0x2a4a76, 0x05070c, 0.55);
    scene.add(this.hemi);

    this.moon = new THREE.DirectionalLight(0x9fc4ff, 1.55);
    this.moon.position.set(-60, 90, -40);
    this.moon.castShadow = s.shadows > 0;
    scene.add(this.moon);
    scene.add(this.moon.target);

    if (s.shadows > 0) {
      const size = s.shadowMapSize;
      this.moon.shadow.mapSize.set(size, size);
      const cam = this.moon.shadow.camera;
      cam.left = -70; cam.right = 70; cam.top = 70; cam.bottom = -70;
      cam.near = 1; cam.far = 320;
      this.moon.shadow.bias = -0.0012;
      this.moon.shadow.normalBias = 0.035;
    }

    // warm bounce from the city so the vehicle never goes black
    this.cityBounce = new THREE.PointLight(0x2f7fa8, 12, 90, 2.0);
    this.cityBounce.position.set(0, 8, 10);
    scene.add(this.cityBounce);

    this.sky = new SkyDome(scene);
    this.highway = new Highway({
      scene, envMap: this.envMap, shadows: s.shadows > 0,
      quality: s.cityDetail,
    });
    this.city = new City({
      scene, envMap: this.envMap, shadows: s.shadows > 0, detail: s.cityDetail,
    });
    this.traffic = new Traffic({
      scene, envMap: this.envMap, count: Math.max(24, s.traffic + 8), shadows: s.shadows > 0,
    });
    this.traffic.setDensity(s.traffic);
    this.rain = new Rain({ scene, count: Math.max(4800, s.rain + 800) });
    this.rain.setDensity(s.rain);
  }

  get rainAmount() { return this.settings.values.rain; }

  update(dt, camera, focus) {
    this.time += dt;

    // ---- lightning
    this._nextLightning -= dt;
    if (this._nextLightning <= 0) {
      this.flash = 1;
      this._nextLightning = 7 + this.rng.next() * 14;
      this.onLightning?.();
    }
    this.flash = Math.max(0, this.flash - dt * 4.5);
    const flicker = this.flash > 0 ? this.flash * (0.6 + 0.4 * Math.sin(this.time * 90)) : 0;

    this.sky.update(dt, camera, flicker);
    this.hemi.intensity = 0.55 + flicker * 2.4;
    this.moon.intensity = 1.55 + flicker * 3.0;

    this.highway.update(camera.position.z);
    this.city.update(dt, camera.position.z, camera.position.x);
    this.traffic.update(dt, camera.position.z);
    this.rain.update(dt, camera);

    // shadow + light follow the player
    if (focus) {
      this.moon.position.set(focus.x - 60, focus.y + 90, focus.z - 40);
      this.moon.target.position.set(focus.x, focus.y, focus.z);
      this.moon.target.updateMatrixWorld();
      this.cityBounce.position.set(focus.x, focus.y + 6, focus.z + 8);
    }

    return flicker;
  }

  setWireframe(on) {
    const apply = (obj) => obj?.traverse?.((o) => {
      if (o.isMesh && o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) if ('wireframe' in m) m.wireframe = on;
      }
      if (o.isLineSegments && o.material) o.material.wireframe = on;
    });
    apply({ traverse: (fn) => this.highway.segments.forEach((s) => s.group.traverse(fn)) });
    apply({ traverse: (fn) => this.city.segments.forEach((s) => s.group.traverse(fn)) });
  }

  /** Gameplay query: what is directly ahead within `range` metres? */
  ahead(px, pz, range = 60) {
    const hits = [];
    for (const car of this.traffic.cars) {
      const dz = pz - car.z;
      if (dz > 0 && dz < range && Math.abs(car.x - px) < 12) hits.push({ car, dz });
    }
    return hits.sort((a, b) => a.dz - b.dz);
  }

  dispose() {
    this.sky.dispose();
    this.highway.dispose();
    this.city.dispose();
    this.traffic.dispose();
    this.rain.dispose();
    this.envMap?.dispose?.();
  }
}

export { ROAD };
