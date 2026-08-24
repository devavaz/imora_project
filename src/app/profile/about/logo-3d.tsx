"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/**
 * The Imora app icon rebuilt as real geometry: a lacquered green tile with the
 * "m" wave extruded proud of its face. Lit by a PMREM RoomEnvironment (no
 * texture assets), swaying gently and tilting toward the pointer.
 */

const TILE_HALF = 1.3; // half-width of the square tile
const TILE_RADIUS = 0.56; // app-icon corner radius
const TILE_DEPTH = 0.34;
const WAVE_DEPTH = 0.16;

function roundedRectShape(half: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-half + r, -half);
  s.lineTo(half - r, -half);
  s.quadraticCurveTo(half, -half, half, -half + r);
  s.lineTo(half, half - r);
  s.quadraticCurveTo(half, half, half - r, half);
  s.lineTo(-half + r, half);
  s.quadraticCurveTo(-half, half, -half, half - r);
  s.lineTo(-half, -half + r);
  s.quadraticCurveTo(-half, -half, -half + r, -half);
  return s;
}

/**
 * The "m" stroke, traced from the icon: a two-period sine (dip–hump–dip–hump)
 * whose thickness swells mid-stroke and tapers to sharp cusps at both ends —
 * calligraphic, not a constant ribbon. Spans ~73% of the tile width.
 */
function waveShape(): THREE.Shape {
  const N = 128;
  const A = 0.36; // centerline amplitude
  const T = 0.185; // max half stroke thickness
  const X = 0.95; // half horizontal extent
  const base = (t: number) => -A * Math.sin(t * 4 * Math.PI) * Math.pow(Math.sin(Math.PI * t), 0.25);
  const thick = (t: number) => T * Math.pow(Math.sin(Math.PI * t), 0.65);
  const s = new THREE.Shape();
  s.moveTo(-X, base(0));
  for (let i = 1; i <= N; i++) {
    const t = i / N;
    s.lineTo(-X + 2 * X * t, base(t) + thick(t));
  }
  for (let i = N - 1; i >= 1; i--) {
    const t = i / N;
    s.lineTo(-X + 2 * X * t, base(t) - thick(t));
  }
  s.closePath();
  return s;
}

export default function Logo3D() {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
    camera.position.set(0, 0, 6.2);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // setSize(..., false) leaves the canvas at its drawing-buffer size, which
    // is DPR× the container on retina — pin its display size to the host.
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    el.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new RoomEnvironment();
    const env = pmrem.fromScene(envScene, 0.04);
    scene.environment = env.texture;
    // ACES + the bright room env wash the brand green out; pull both back.
    scene.environmentIntensity = 0.75;

    const root = new THREE.Group();
    scene.add(root);

    const tileGeo = new THREE.ExtrudeGeometry(roundedRectShape(TILE_HALF, TILE_RADIUS), {
      depth: TILE_DEPTH,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.05,
      bevelSegments: 5,
      curveSegments: 24,
    });
    tileGeo.center();
    const tileMat = new THREE.MeshPhysicalMaterial({
      color: "#5cbc26",
      roughness: 0.3,
      metalness: 0,
      clearcoat: 1,
      clearcoatRoughness: 0.22,
    });
    const tile = new THREE.Mesh(tileGeo, tileMat);
    tile.receiveShadow = true;
    root.add(tile);

    const waveGeo = new THREE.ExtrudeGeometry(waveShape(), {
      depth: WAVE_DEPTH,
      bevelEnabled: true,
      bevelThickness: 0.035,
      bevelSize: 0.035,
      bevelSegments: 4,
      curveSegments: 12,
    });
    waveGeo.center();
    const waveMat = new THREE.MeshPhysicalMaterial({
      color: "#ffffff",
      roughness: 0.38,
      metalness: 0,
      clearcoat: 0.6,
      clearcoatRoughness: 0.35,
    });
    const wave = new THREE.Mesh(waveGeo, waveMat);
    // Front face of the tile sits at TILE_DEPTH/2 + bevel; embed the wave a hair.
    wave.position.z = TILE_DEPTH / 2 + 0.05 + WAVE_DEPTH / 2;
    wave.castShadow = true;
    root.add(wave);

    // Key from upper-left casts the wave's soft contact shadow onto the face,
    // like the drop shadow in the flat icon.
    const key = new THREE.DirectionalLight(0xffffff, 1.3);
    key.position.set(-1.5, 3.5, 4);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = key.shadow.camera.bottom = -2.2;
    key.shadow.camera.right = key.shadow.camera.top = 2.2;
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 12;
    key.shadow.radius = 6;
    key.shadow.bias = -0.0004;
    scene.add(key);
    // The icon's face is a vertical gradient — brighter, yellower at the top.
    // A decaying point light above the tile reproduces that falloff.
    const grad = new THREE.PointLight(0xf4ffc8, 6, 8, 1.6);
    grad.position.set(0, 2.4, 2.2);
    scene.add(grad);
    const rim = new THREE.DirectionalLight(0xd8ffe0, 0.7);
    rim.position.set(-3, -1.5, -2.5);
    scene.add(rim);

    // Listen on the window, not the host: as a hero background the canvas sits
    // under the text with pointer-events-none and would never see the pointer.
    const pointer = { x: 0, y: 0 };
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      pointer.x = THREE.MathUtils.clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1.4, 1.4);
      pointer.y = THREE.MathUtils.clamp(-(((e.clientY - r.top) / r.height) * 2 - 1), -1.4, 1.4);
    };
    window.addEventListener("pointermove", onMove);

    const resize = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w < 2 || h < 2) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    let raf = 0;
    let elapsed = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!reduce) {
        elapsed += dt;
        const sway = Math.sin(elapsed * 0.6) * 0.38;
        root.rotation.y = THREE.MathUtils.lerp(root.rotation.y, sway + pointer.x * 0.35, 0.08);
        root.rotation.x = THREE.MathUtils.lerp(root.rotation.x, -pointer.y * 0.28, 0.08);
        root.position.y = Math.sin(elapsed * 0.9) * 0.05;
      }
      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("pointermove", onMove);
      env.dispose();
      pmrem.dispose();
      tileGeo.dispose();
      waveGeo.dispose();
      tileMat.dispose();
      waveMat.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={host} className="h-full w-full" />;
}
