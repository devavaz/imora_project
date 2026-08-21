"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

const GREEN = new THREE.Color("#2ecc71");
const LIME = new THREE.Color("#eafff2");

type Edge = { a: number; b: number };
type Pulse = { edge: number; t: number; speed: number; dir: 1 | -1 };

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Two lobes + cerebellum + a stem — a brain made only of cells. */
function sampleBrain(count: number, rnd: () => number): THREE.Vector3[] {
  const lobes = [
    { c: new THREE.Vector3(-0.56, 0.14, 0), r: new THREE.Vector3(0.7, 0.86, 0.5) },
    { c: new THREE.Vector3(0.56, 0.14, 0), r: new THREE.Vector3(0.7, 0.86, 0.5) },
    { c: new THREE.Vector3(0, -0.58, -0.14), r: new THREE.Vector3(0.4, 0.26, 0.32) },
  ];
  const pts: THREE.Vector3[] = [];
  let guard = 0;
  while (pts.length < count && guard++ < count * 24) {
    const lobe = lobes[Math.floor(rnd() * (pts.length < count - 10 ? 2 : 3))];
    const u = rnd() * 2 - 1;
    const v = rnd() * 2 - 1;
    const w = rnd() * 2 - 1;
    if (u * u + v * v + w * w > 1) continue;
    pts.push(
      new THREE.Vector3(
        lobe.c.x + u * lobe.r.x,
        lobe.c.y + v * lobe.r.y,
        lobe.c.z + w * lobe.r.z,
      ),
    );
  }
  for (let i = 0; i < 7; i++) {
    pts.push(new THREE.Vector3((rnd() - 0.5) * 0.14, -0.82 - i * 0.07, 0.1 + i * 0.025));
  }
  return pts;
}

function connect(pts: THREE.Vector3[], maxDist: number, maxN: number): Edge[] {
  const edges: Edge[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < pts.length; i++) {
    const near: { j: number; d: number }[] = [];
    for (let j = i + 1; j < pts.length; j++) {
      const d = pts[i].distanceTo(pts[j]);
      if (d < maxDist) near.push({ j, d });
    }
    near.sort((a, b) => a.d - b.d);
    for (const n of near.slice(0, maxN)) {
      const key = `${i}-${n.j}`;
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push({ a: i, b: n.j });
    }
  }
  for (let i = 0; i < pts.length; i++) {
    if (pts[i].x > -0.12) continue;
    let best = -1;
    let bestD = 1.35;
    for (let j = 0; j < pts.length; j++) {
      if (pts[j].x < 0.12) continue;
      const d = pts[i].distanceTo(pts[j]);
      if (d < bestD && Math.abs(pts[i].y - pts[j].y) < 0.32) {
        bestD = d;
        best = j;
      }
    }
    if (best >= 0 && !seen.has(`${i}-${best}`)) {
      seen.add(`${i}-${best}`);
      edges.push({ a: i, b: best });
    }
  }
  return edges;
}

function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, "rgba(255,255,255,1)");
  grd.addColorStop(0.32, "rgba(180,255,210,0.9)");
  grd.addColorStop(1, "rgba(46,204,113,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export default function NeuronField() {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const rnd = mulberry32(42);
    const nodes = sampleBrain(110, rnd);
    const edges = connect(nodes, 0.46, 3);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 20);
    camera.position.set(0, 0.02, 2.85);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    el.appendChild(renderer.domElement);

    const root = new THREE.Group();
    scene.add(root);

    const linePos = new Float32Array(edges.length * 6);
    edges.forEach((e, i) => {
      linePos.set([nodes[e.a].x, nodes[e.a].y, nodes[e.a].z], i * 6);
      linePos.set([nodes[e.b].x, nodes[e.b].y, nodes[e.b].z], i * 6 + 3);
    });
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute("position", new THREE.BufferAttribute(linePos, 3));
    const lines = new THREE.LineSegments(
      lineGeo,
      new THREE.LineBasicMaterial({
        color: GREEN,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
      }),
    );
    root.add(lines);

    const nodePos = new Float32Array(nodes.length * 3);
    nodes.forEach((p, i) => nodePos.set([p.x, p.y, p.z], i * 3));
    const nodeGeo = new THREE.BufferGeometry();
    nodeGeo.setAttribute("position", new THREE.BufferAttribute(nodePos, 3));
    const glow = glowTexture();
    const nodeMat = new THREE.PointsMaterial({
      map: glow,
      color: GREEN,
      size: 11,
      sizeAttenuation: false,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    root.add(new THREE.Points(nodeGeo, nodeMat));

    const PULSE_N = 16;
    const pulsePos = new Float32Array(PULSE_N * 3);
    const pulseGeo = new THREE.BufferGeometry();
    pulseGeo.setAttribute("position", new THREE.BufferAttribute(pulsePos, 3));
    const pulseMat = new THREE.PointsMaterial({
      map: glow,
      color: LIME,
      size: 17,
      sizeAttenuation: false,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    root.add(new THREE.Points(pulseGeo, pulseMat));

    const pulses: Pulse[] = Array.from({ length: PULSE_N }, () => ({
      edge: Math.floor(rnd() * Math.max(1, edges.length)),
      t: rnd(),
      speed: 0.16 + rnd() * 0.26,
      dir: rnd() > 0.5 ? 1 : -1,
    }));

    const tmp = new THREE.Vector3();
    const pointer = { x: 0, y: 0 };
    const onMove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      pointer.y = -(((e.clientY - r.top) / r.height) * 2 - 1);
    };
    const fireFrom = (index: number) => {
      let n = 0;
      for (let i = 0; i < edges.length && n < 5; i++) {
        if (edges[i].a !== index && edges[i].b !== index) continue;
        const p = pulses[n % pulses.length];
        p.edge = i;
        p.t = edges[i].a === index ? 0 : 1;
        p.dir = edges[i].a === index ? 1 : -1;
        p.speed = 0.55;
        n++;
      }
    };
    const onClick = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const mouse = new THREE.Vector2(
        ((e.clientX - r.left) / r.width) * 2 - 1,
        -(((e.clientY - r.top) / r.height) * 2 - 1),
      );
      const ray = new THREE.Raycaster();
      ray.setFromCamera(mouse, camera);
      let best = -1;
      let bestD = 0.2;
      for (let i = 0; i < nodes.length; i++) {
        const d = ray.ray.distanceToPoint(nodes[i].clone().applyMatrix4(root.matrixWorld));
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      if (best >= 0) fireFrom(best);
    };
    el.addEventListener("pointermove", onMove);
    el.addEventListener("click", onClick);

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
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!reduce) {
        root.rotation.y += dt * 0.11;
        root.rotation.x = THREE.MathUtils.lerp(root.rotation.x, pointer.y * 0.16, 0.06);
        root.rotation.z = THREE.MathUtils.lerp(root.rotation.z, -pointer.x * 0.07, 0.06);
        root.updateMatrixWorld();
        for (const p of pulses) {
          if (!edges.length) break;
          p.t += dt * p.speed * p.dir;
          if (p.t > 1 || p.t < 0) {
            p.edge = Math.floor(Math.random() * edges.length);
            p.t = p.dir > 0 ? 0 : 1;
            p.speed = 0.16 + Math.random() * 0.26;
          }
        }
      }
      const attr = pulseGeo.getAttribute("position") as THREE.BufferAttribute;
      pulses.forEach((p, i) => {
        const e = edges[p.edge];
        if (!e) return;
        tmp.copy(nodes[e.a]).lerp(nodes[e.b], p.t);
        attr.setXYZ(i, tmp.x, tmp.y, tmp.z);
      });
      attr.needsUpdate = true;
      renderer.render(scene, camera);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("click", onClick);
      renderer.dispose();
      lineGeo.dispose();
      nodeGeo.dispose();
      pulseGeo.dispose();
      glow.dispose();
      nodeMat.dispose();
      pulseMat.dispose();
      (lines.material as THREE.Material).dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={host} className="learn-stage-canvas" />;
}
