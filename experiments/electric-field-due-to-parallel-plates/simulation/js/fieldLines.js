// fieldLines.js — electric field lines traced through the computed field of the plates.
//
// Every line starts on the positive plate: on its inner face, near its four edges and on
// its back. The colour and opacity follow |E|, so a line fades where the field is weak.

import * as THREE from 'three';
import { PLATE_THICKNESS } from './physics.js';

const REACH = 0.42;                                       // m, lines are drawn up to this distance

// Starting points as fractions of the plate side, for one quarter of a face.
// The other quarters follow from symmetry.
const INNER = [[0, 0.2], [0, 0.47], [0.24, 0.2], [0.24, 0.47], [0.47, 0.2], [0.47, 0.47]];
const BACK = [[0.485, 0], [0.485, 0.3], [0, 0.485], [0.3, 0.485], [0.42, 0.12], [0.12, 0.42], [0.36, 0.36], [0.24, 0], [0, 0.24], [0, 0]];

/** Second-order (midpoint) integration along E for V = +1 (left plate positive). */
function trace(field, start) {
  const points = [], a = {}, b = {};
  let { x, y, z } = start;
  let closed = false;
  for (let i = 0; i < 400; i++) {
    field.at(x, y, z, a);
    const E = Math.hypot(a.x, a.y, a.z);
    points.push({ x, y, z, E });
    const h = 0.0025 + 0.035 * Math.min(0.3, Math.hypot(x + field.gap / 2, y - start.y, z - start.z));
    const mx = x + a.x / E * h / 2, my = y + a.y / E * h / 2, mz = z + a.z / E * h / 2;
    field.at(mx, my, mz, b);
    const B = Math.hypot(b.x, b.y, b.z);
    const nx = x + b.x / B * h;
    if (nx >= 0) {                                        // middle plane: the other half is its mirror image
      const t = -x / (nx - x);
      const p = { x: 0, y: y + b.y / B * h * t, z: z + b.z / B * h * t };
      field.at(p.x, p.y, p.z, a);
      points.push({ ...p, E: Math.hypot(a.x, a.y, a.z) });
      closed = true;
      break;
    }
    x = nx; y += b.y / B * h; z += b.z / B * h;
    if (Math.hypot(x, y, z) > REACH) break;
  }
  return { points, closed };
}

function allLines(field) {
  const lines = [];
  const add = (fx, fy, x) => {
    const base = trace(field, { x, y: fx * field.side, z: fy * field.side });
    for (const sy of fx ? [1, -1] : [1]) for (const sz of fy ? [1, -1] : [1]) {
      const near = base.points.map((p) => ({
        x: p.x, y: p.y * sy, z: p.z * sz, E: p.E,
        // a line that leaves the drawing region fades out instead of being cut
        fade: base.closed ? 1 : Math.min(1, (REACH - Math.hypot(p.x, p.y, p.z)) / 0.16)
      }));
      const far = near.map((p) => ({ ...p, x: -p.x })).reverse();
      if (base.closed) lines.push(near.concat(far.slice(1)));
      else lines.push(near, far);                         // leaves the drawing region and returns to the - plate
    }
  };
  INNER.forEach(([u, v]) => add(u, v, -field.gap / 2 + 0.0004));
  BACK.forEach(([u, v]) => add(u, v, -field.gap / 2 - PLATE_THICKNESS - 0.0004));
  return lines;
}

const STRONG = new THREE.Color(0x0b7f79), WEAK = new THREE.Color(0x4aa8dc);

/** One mesh holding all tubes and arrow heads, with colour and opacity per vertex. */
export class FieldLines {
  constructor(parent, toScene, scale) {
    this.toScene = toScene;
    this.scale = scale;
    this.material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false });
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    parent.add(this.mesh);
    this.key = '';
  }

  update(experiment, visible) {
    const V = experiment.plateVoltage;
    this.mesh.visible = visible && Math.abs(V) > 1;
    if (!this.mesh.visible) return;
    // The shape depends only on the plates; the voltage changes the strength.
    this.material.opacity = 0.35 + 0.65 * Math.min(1, Math.sqrt(Math.abs(V) / experiment.gap / 6e4));
    const shape = `${experiment.gap}|${experiment.area}`;
    if (this.shape !== shape) { this.lines = allLines(experiment.field); this.shape = shape; this.key = ''; }
    const key = `${shape}|${Math.sign(V)}`;
    if (key !== this.key) { this.key = key; this.build(Math.sign(V), 1 / experiment.gap); }
  }

  build(direction, Egap) {
    const position = [], colour = [], index = [];
    const c = new THREE.Color(), t = new THREE.Vector3(), n = new THREE.Vector3(), b = new THREE.Vector3();
    const SIDES = 5, R = 0.0115;
    const shade = (E) => {
      const k = Math.min(1, E / Egap);
      c.lerpColors(WEAK, STRONG, Math.min(1, k * 1.2));
      return Math.min(0.95, 0.1 + 0.9 * Math.pow(k, 0.62));
    };
    const ring = (p, radius, E, fade) => {
      const alpha = shade(E) * fade;
      for (let s = 0; s < SIDES; s++) {
        const a = (s / SIDES) * Math.PI * 2, u = Math.cos(a) * radius, v = Math.sin(a) * radius;
        position.push(p.x + n.x * u + b.x * v, p.y + n.y * u + b.y * v, p.z + n.z * u + b.z * v);
        colour.push(c.r, c.g, c.b, alpha);
      }
    };
    const frame = (dir) => {
      t.copy(dir).normalize();
      n.set(0, 1, 0);
      if (Math.abs(t.y) > 0.9) n.set(0, 0, 1);
      b.crossVectors(t, n).normalize();
      n.crossVectors(b, t).normalize();
    };
    const join = (first) => {
      for (let s = 0; s < SIDES; s++) {
        const a = first + s, a2 = first + (s + 1) % SIDES, d = a + SIDES, d2 = a2 + SIDES;
        index.push(a, d, a2, a2, d, d2);
      }
    };
    const arrow = (pts, i) => {
      frame(new THREE.Vector3().subVectors(pts[i + 1].v, pts[i - 1].v).multiplyScalar(direction));
      const size = 0.15, p = pts[i].v, { E, fade } = pts[i], first = position.length / 3;
      ring(p.clone().addScaledVector(t, -size / 2), 0.046, E, fade);
      ring(p.clone().addScaledVector(t, size / 2), 0.001, E, fade);
      join(first);
    };

    for (const line of this.lines) {
      const pts = line.map((p) => ({ v: this.toScene(p), E: p.E, fade: Math.max(0, p.fade) }));
      if (pts.length < 4) continue;
      const start = position.length / 3, side = new THREE.Vector3();
      let length = 0;
      const run = pts.map((p, i) => (length += i ? p.v.distanceTo(pts[i - 1].v) : 0));
      frame(side.subVectors(pts[1].v, pts[0].v));
      pts.forEach((p, i) => {
        // Carry the ring along the curve without twisting it.
        t.subVectors(pts[Math.min(i + 1, pts.length - 1)].v, pts[Math.max(i - 1, 0)].v).normalize();
        b.crossVectors(t, n).normalize();
        n.crossVectors(b, t).normalize();
        ring(p.v, R, p.E, p.fade);
        if (i) join(start + (i - 1) * SIDES);
      });
      const marks = length > 3 ? [0.2, 0.5, 0.8] : [0.5];
      for (const m of marks) {
        const i = run.findIndex((r) => r >= m * length);
        if (i > 0 && i < pts.length - 1) arrow(pts, i);
      }
    }
    const g = this.mesh.geometry;
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colour, 4));
    g.setIndex(index);
  }
}
