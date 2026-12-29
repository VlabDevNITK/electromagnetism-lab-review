// physics.js — electrostatics of two finite conducting plates and a hanging gold foil.
// No rendering code here. Everything is in SI units (m, V, C, N, kg).
//
// The origin is the centre of the gap. The plates are squares of side s lying in the
// planes x = -d/2 and x = +d/2.

export const EPS0 = 8.8541878128e-12;
export const G = 9.81;

// Gold-foil strip hung from the insulating rod
export const FOIL = { width: 0.03, length: 0.08, area: 0.03 * 0.08, nodes: 10 };
export const PLATE_THICKNESS = 0.006;
export const V_MAX = 30000;             // V, highest supply voltage
export const AIR_BREAKDOWN = 3e6;       // V/m, dry air at normal pressure

/**
 * Plate metals, with conductivity in S/m at 20 °C. In a steady state every metal is an
 * equipotential, so the field outside does not depend on this choice.
 */
export const MATERIALS = {
  aluminium: { name: 'Aluminium', conductivity: 3.77e7 },
  copper: { name: 'Copper', conductivity: 5.96e7 },
  iron: { name: 'Iron', conductivity: 1.00e7 },
  silver: { name: 'Silver', conductivity: 6.30e7 }
};

const K = 1 / (4 * Math.PI * EPS0);
const PANELS = 12;          // panels along one side of a plate
const HALF = PANELS / 2;

/** Integral of dy'dz'/r over a rectangle; u, v are measured from the field point, X is the normal distance. */
function rectanglePotential(X, u1, u2, v1, v2) {
  const f = (u, v) => {
    const r = Math.sqrt(X * X + u * u + v * v);
    let s = 0;
    if (u !== 0) s += u * Math.log(Math.max(v + r, 1e-300));
    if (v !== 0) s += v * Math.log(Math.max(u + r, 1e-300));
    if (X !== 0) s -= X * Math.atan((u * v) / (X * r));
    return s;
  };
  return f(u2, v2) - f(u1, v2) - f(u2, v1) + f(u1, v1);
}

function solveLinear(A, b) {
  const n = b.length;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    [b[c], b[p]] = [b[p], b[c]];
    for (let r = c + 1; r < n; r++) {
      const m = A[r][c] / A[c][c];
      if (m === 0) continue;
      for (let k = c; k < n; k++) A[r][k] -= m * A[c][k];
      b[r] -= m * b[c];
    }
  }
  for (let r = n - 1; r >= 0; r--) {
    for (let k = r + 1; k < n; k++) b[r] -= A[r][k] * b[k];
    b[r] /= A[r][r];
  }
  return b;
}

/**
 * Field of two square conducting plates held at +V/2 and -V/2.
 *
 * The surface charge of a conductor is not uniform: it crowds towards the edges. It is
 * found here by requiring each plate to be an equipotential (method of moments), so the
 * uniform central field, the fringing field and the weak field behind the plates all
 * come from the same Coulomb sum. Solved once per (s, d) for V = 1 volt; the field is
 * proportional to V.
 */
export class PlateField {
  constructor(side, gap) { this.solve(side, gap); }

  solve(side, gap) {
    this.side = side;
    this.gap = gap;
    // Panel edges are packed towards the plate edges, where the charge crowds.
    const e = [];
    for (let i = 0; i <= PANELS; i++) e.push(-Math.cos((Math.PI * i) / PANELS) * side / 2);

    // Symmetry leaves one quadrant of the positive plate as unknowns.
    const q = [];
    for (let i = HALF; i < PANELS; i++) {
      for (let j = HALF; j < PANELS; j++) q.push([e[i], e[i + 1], e[j], e[j + 1]]);
    }
    const A = q.map(([a1, a2, b1, b2]) => {
      const y = (a1 + a2) / 2, z = (b1 + b2) / 2;
      return q.map(([c1, c2, d1, d2]) => {
        let sum = 0;
        for (const [y1, y2] of [[c1, c2], [-c2, -c1]]) {
          for (const [z1, z2] of [[d1, d2], [-d2, -d1]]) {
            sum += rectanglePotential(0, y1 - y, y2 - y, z1 - z, z2 - z)
                 - rectanglePotential(gap, y1 - y, y2 - y, z1 - z, z2 - z);
          }
        }
        return K * sum;
      });
    });
    const sigma = solveLinear(A, q.map(() => 0.5));

    // Flat list of all panels of both plates (left plate positive for V > 0).
    this.panels = [];
    let charge = 0;
    q.forEach(([y1, y2, z1, z2], i) => {
      const area = (y2 - y1) * (z2 - z1);
      const hy = (y2 - y1) / 2, hz = (z2 - z1) / 2;
      const near = 5 * Math.max(hy, hz);
      charge += 4 * sigma[i] * area;
      for (const sy of [1, -1]) for (const sz of [1, -1]) for (const sx of [-1, 1]) {
        const s = -sx * sigma[i] * K;
        this.panels.push({
          x: sx * gap / 2, y: sy * (y1 + y2) / 2, z: sz * (z1 + z2) / 2,
          hy, hz, near2: near * near, s, qk: s * area
        });
      }
    });
    this.chargePerVolt = charge;                          // C/V, in vacuum
  }

  /** Field (V/m) at a point for a potential difference of 1 V. Points from the left plate to the right. */
  at(x, y, z, out = {}) {
    let ex = 0, ey = 0, ez = 0;
    const T = 1e-12;
    for (let i = 0; i < this.panels.length; i++) {
      const p = this.panels[i];
      const X = x - p.x, Y = y - p.y, Z = z - p.z;
      const r2 = X * X + Y * Y + Z * Z;
      if (r2 > p.near2) {
        const k = p.qk / (r2 * Math.sqrt(r2));
        ex += k * X; ey += k * Y; ez += k * Z;
      } else {
        // Close to a panel: exact field of a uniformly charged rectangle.
        const u1 = -p.hy - Y, u2 = p.hy - Y, v1 = -p.hz - Z, v2 = p.hz - Z;
        const X2 = X * X;
        const r11 = Math.sqrt(X2 + u1 * u1 + v1 * v1), r12 = Math.sqrt(X2 + u1 * u1 + v2 * v2);
        const r21 = Math.sqrt(X2 + u2 * u2 + v1 * v1), r22 = Math.sqrt(X2 + u2 * u2 + v2 * v2);
        if (Math.abs(X) > T) {
          ex += p.s * (Math.atan((u2 * v2) / (X * r22)) - Math.atan((u1 * v2) / (X * r12))
                     - Math.atan((u2 * v1) / (X * r21)) + Math.atan((u1 * v1) / (X * r11)));
        }
        ey += p.s * Math.log((Math.max(v2 + r22, T) * Math.max(v1 + r11, T)) / (Math.max(v2 + r12, T) * Math.max(v1 + r21, T)));
        ez += p.s * Math.log((Math.max(u2 + r22, T) * Math.max(u1 + r11, T)) / (Math.max(u2 + r21, T) * Math.max(u1 + r12, T)));
      }
    }
    out.x = ex; out.y = ey; out.z = ez;
    return out;
  }
}

// Polarisability of a thin conducting strip (treated as a flat ellipse, semi-axes a > b)
// along its length and its width. Across its thickness it is practically zero.
const [ALPHA_LENGTH, ALPHA_WIDTH] = (() => {
  const a = FOIL.length / 2, b = FOIL.width / 2, m = 1 - (b * b) / (a * a);
  let Ke = 0, Ee = 0;
  const n = 400;
  for (let i = 0; i < n; i++) {
    const t = ((i + 0.5) / n) * Math.PI / 2, w = Math.sqrt(1 - m * Math.sin(t) ** 2);
    Ke += 1 / w; Ee += w;
  }
  Ke *= Math.PI / 2 / n; Ee *= Math.PI / 2 / n;
  const c = (4 * Math.PI / 3) * EPS0;
  return [c * a ** 3 * m / (Ke - Ee), c * a * b * b * m / (Ee - (1 - m) * Ke)];
})();

const FOIL_RADIUS = Math.sqrt(FOIL.area / Math.PI);
const STEP = 1 / 120;       // s, one step of the solver
const AIR_DRAG = 0.5 * 1.2 * 1.2 * FOIL.area;   // kg/m, ½ρC·a: drag force = AIR_DRAG·v² on the moving face
const CONTACT = 0.0021;     // m, foil-to-plate distance counted as touching
const CLEAR = 0.0015;       // m, closest distance kept from a plate

/**
 * The whole experiment. `wiring` = +1 when the + terminal feeds the left plate,
 * -1 when the leads are swapped.
 */
export class Experiment {
  constructor() { this.reset(); }

  reset() {
    this.supplyVoltage = 3000;
    this.gap = 0.10;
    this.area = 0.04;
    this.epsR = 1;
    this.material = 'aluminium';
    this.mass = 5e-6;
    this.powerOn = true;
    this.connected = true;
    this.wiring = 1;
    this.field = new PlateField(this.side, this.gap);
    this.trapped = 0;                                    // plate charge kept while the leads are unplugged
    this.q = 0;                                          // foil charge
    this.yaw = 0;                                        // rad; 0 = foil face towards the plates
    this.target = { x: 0, y: 0, z: 0 };                  // wanted foil centre
    this.hook = { x: 0, y: FOIL.length / 2, z: 0 };      // upper edge of the foil
    this.contacts = 0;
    this.pending = 0;
    this.contactSide = 0;
    this.lastContact = null;
    this.nodes = [];
    for (let i = 0; i <= FOIL.nodes; i++) {
      const y = this.hook.y - i * FOIL.length / FOIL.nodes;
      this.nodes.push({ s: 0, y, ps: 0, py: y });        // s: distance from the hook along the foil normal
    }
    this.measure();
  }

  // ---- Plates ----
  get side() { return Math.sqrt(this.area); }

  /** Signed potential difference V(left) - V(right). */
  get plateVoltage() {
    if (!this.connected) return this.trapped / (this.epsR * this.field.chargePerVolt);
    return this.powerOn ? this.wiring * this.supplyVoltage : 0;
  }

  get plateCharge() { return this.epsR * this.field.chargePerVolt * this.plateVoltage; }

  setGeometry({ gap = this.gap, area = this.area }) {
    const wasInside = Math.abs(this.hook.x) < this.gap / 2;
    this.gap = gap;
    this.area = area;
    this.field.solve(Math.sqrt(area), gap);
    if (wasInside) {                                      // moving plates push the probe along
      const m = gap / 2 - CLEAR;
      for (const p of [this.hook, this.target]) p.x = Math.max(-m, Math.min(m, p.x));
    }
  }

  setConnected(on) {
    if (on === this.connected) return;
    if (!on) this.trapped = this.plateCharge;
    this.connected = on;
  }

  /** Turn the foil about the rod. A half turn gives the same foil, so φ is kept within ±90°. */
  setYaw(angle) {
    const half = Math.round(angle / Math.PI);
    this.yaw = angle - half * Math.PI;
    if (half % 2) for (const n of this.nodes) { n.s = -n.s; n.ps = -n.ps; }
  }

  /** Real field (V/m) at a point. */
  fieldAt(x, y, z, out) {
    const V = this.plateVoltage;
    const e = this.field.at(x, y, z, out);
    e.x *= V; e.y *= V; e.z *= V;
    return e;
  }

  // ---- Probe ----
  overPlateFace(y, z) {
    const h = this.side / 2;
    return Math.abs(y) <= h && Math.abs(z) <= h;
  }

  /** Move the rod towards its target. It is lifted over a plate that stands in the way. */
  moveProbe(dt) {
    const h = this.hook, t = this.target, half = this.side / 2, L = FOIL.length;
    const inner = this.gap / 2, outer = inner + PLATE_THICKNESS;
    const zone = (x) => (x < -inner ? -1 : x > inner ? 1 : 0);
    const zHalf = half + FOIL.width / 2 * Math.abs(Math.cos(this.yaw));
    const ty = t.y + L / 2, clearY = half + L + 0.008;    // clearY: foil fully above the plates

    // Never park the rod inside the metal.
    let tx = t.x;
    if (ty - L < half + 0.006 && Math.abs(t.z) < zHalf) {
      const a = Math.abs(tx), sg = Math.sign(tx) || 1;
      if (a > inner - CLEAR && a < outer + CLEAR) {
        tx = sg * (zone(h.x) === sg ? outer + CLEAR : inner - CLEAR);
      }
    }
    let goal = { x: tx, y: ty, z: t.z };
    const beside = Math.abs(h.z) >= zHalf && Math.abs(t.z) >= zHalf && h.z * t.z > 0;
    if (zone(h.x) !== zone(tx) && !beside && Math.min(ty, h.y) - L < half + 0.006) {
      goal = h.y < clearY - 0.001 ? { x: h.x, y: clearY, z: h.z } : { x: tx, y: clearY, z: t.z };
    }

    const k = 1 - Math.exp(-dt * 12), vmax = 0.45 * dt;
    const old = { ...h };
    for (const c of ['x', 'y', 'z']) {
      h[c] += Math.max(-vmax, Math.min(vmax, (goal[c] - h[c]) * k));
      if (Math.abs(goal[c] - h[c]) < 1e-5) h[c] = goal[c];
    }
    // Free nodes keep their place in space along the normal, so the foil trails behind.
    const ds = (h.x - old.x) * Math.cos(this.yaw) - (h.z - old.z) * Math.sin(this.yaw);
    const dy = h.y - old.y;
    this.nodes.forEach((n, i) => {
      if (i > 0) { n.s -= ds; n.ps -= ds; }
      n.y += dy; n.py += dy;
    });
  }

  /** Position of a foil node. The foil bends only across its face, i.e. along its normal. */
  nodeWorld(i, out = {}) {
    const n = this.nodes[i];
    out.x = this.hook.x + n.s * Math.cos(this.yaw);
    out.y = n.y;
    out.z = this.hook.z - n.s * Math.sin(this.yaw);
    return out;
  }

  /**
   * Field of the image charges that the foil's own charge q induces in the plates.
   * It always pulls a charged foil towards the nearer metal surface.
   */
  imageField(x, y, z) {
    if (!this.q || !this.overPlateFace(y, z)) return 0;
    const inner = this.gap / 2, outer = inner + PLATE_THICKNESS;
    const pull = (dist) => {
      const D = 2 * Math.max(dist, 0);
      return this.q / (2 * EPS0 * this.epsR * FOIL.area) * (1 - D / Math.sqrt(D * D + FOIL_RADIUS * FOIL_RADIUS));
    };
    if (Math.abs(x) <= inner) return pull(inner - x) - pull(inner + x);
    return x > 0 ? -pull(x - outer) : pull(-x - outer);
  }

  /** Pull (N) on the induced dipole of the foil, F = ½ α ∇E². Zero in a uniform field. */
  polarisationForce(cx, cy, cz) {
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), h = 0.004, e = {};
    const U = (x, y, z) => {
      this.fieldAt(x, y, z, e);
      const w = e.x * s + e.z * c;                         // in-plane horizontal component
      return 0.5 * this.epsR * (ALPHA_LENGTH * e.y * e.y + ALPHA_WIDTH * w * w);
    };
    return {
      n: (U(cx + h * c, cy, cz - h * s) - U(cx - h * c, cy, cz + h * s)) / (2 * h),
      y: (U(cx, cy + h, cz) - U(cx, cy - h, cz)) / (2 * h)
    };
  }

  /** Advance by a frame of any length, using equal steps so that the motion does not depend on the frame rate. */
  step(seconds) {
    this.pending += Math.max(0, Math.min(seconds, 0.05));
    while (this.pending >= STEP) { this.pending -= STEP; this.advance(); }
    this.measure();
  }

  advance() {
    this.moveProbe(STEP);
    const sub = Math.max(4, Math.min(12, Math.ceil(4 * Math.sqrt(Math.abs(this.plateVoltage) / 6000)))), dt = STEP / sub;
    const N = FOIL.nodes, L = FOIL.length / N, drag = AIR_DRAG / this.mass;
    const cos = Math.cos(this.yaw), sin = Math.sin(this.yaw);
    const inner = this.gap / 2, outer = inner + PLATE_THICKNESS;
    const w = {}, e = {};
    const mid = this.nodeWorld(N / 2);
    const pol = this.polarisationForce(mid.x, mid.y, mid.z);
    let touched = 0;

    for (let k = 0; k < sub; k++) {
      const qm = this.q / this.mass;
      this.nodes[0].s = this.nodes[0].ps = 0;
      this.nodes[0].y = this.nodes[0].py = this.hook.y;
      for (let i = 1; i <= N; i++) {
        const n = this.nodes[i];
        this.nodeWorld(i, w);
        this.fieldAt(w.x, w.y, w.z, e);
        const En = (e.x + this.imageField(w.x, w.y, w.z)) * cos - e.z * sin;
        const as = qm * En + pol.n / this.mass;
        const ay = -G + qm * e.y + pol.y / this.mass;
        const vs = (n.s - n.ps) / (1 + drag * Math.abs(n.s - n.ps) + dt), vy = (n.y - n.py) * (1 - 4 * dt);
        n.ps = n.s; n.py = n.y;
        n.s += vs + as * dt * dt;
        n.y += vy + ay * dt * dt;
      }
      for (let it = 0; it < 12; it++) {
        for (let i = 1; i <= N; i++) {                     // inextensible leaf
          const a = this.nodes[i - 1], b = this.nodes[i];
          const ds = b.s - a.s, dy = b.y - a.y, r = Math.hypot(ds, dy) || 1e-9;
          const f = (r - L) / r, wa = i === 1 ? 0 : 0.5, wb = 1 - wa;
          a.s += ds * f * wa; a.y += dy * f * wa;
          b.s -= ds * f * wb; b.y -= dy * f * wb;
        }
        if (Math.abs(cos) < 0.15) continue;
        for (let i = 1; i <= N; i++) {                     // solid plates
          this.nodeWorld(i, w);
          if (!this.overPlateFace(w.y, w.z)) continue;
          for (const sd of [-1, 1]) {
            const hx = this.hook.x * sd, x = w.x * sd, face = inner + PLATE_THICKNESS / 2;
            const limit = hx < face ? inner - CLEAR : outer + CLEAR;
            if (hx < face ? x > limit : x < limit) {
              this.nodes[i].s = this.nodes[i].ps = (sd * limit - this.hook.x) / cos;
            }
          }
        }
      }
      let hit = 0;
      const reach = CONTACT + Math.abs(sin) * FOIL.width / 2;   // a turned foil touches with its side edge
      for (let i = 3; i <= N && !hit; i++) {
        this.nodeWorld(i, w);
        const ax = Math.abs(w.x);
        if (this.overPlateFace(w.y, w.z) && ax > inner - reach && ax < outer + reach) {
          hit = (Math.sign(w.x) || 1) * (ax < inner + PLATE_THICKNESS / 2 ? 1 : 2);
        }
      }
      if (hit) {
        touched = hit;
        this.lastContact = { ...w };
        this.shareCharge(hit, w);
      }
    }
    if (touched && touched !== this.contactSide) this.contacts++;
    this.contactSide = touched;
  }

  /**
   * A foil lying on a plate becomes part of its surface, so it takes the local surface
   * charge: q = ε E a, where E is the field just outside that face (Gauss's law).
   * Contact code: ±1 inner face, ±2 outer face; the sign is the side.
   */
  shareCharge(code, p) {
    const side = Math.sign(code), innerFace = Math.abs(code) === 1;
    const x = side * (innerFace ? this.gap / 2 - 0.001 : this.gap / 2 + PLATE_THICKNESS);
    const half = this.side / 2 * 0.92;
    const inFace = (v) => Math.max(-half, Math.min(half, v));
    const e = this.fieldAt(x, inFace(p.y), inFace(p.z));
    this.q = EPS0 * this.epsR * e.x * (innerFace ? -side : side) * FOIL.area;
  }

  /** Averages over the foil, used by every readout. */
  measure() {
    const N = FOIL.nodes, w = {}, e = {};
    let x = 0, y = 0, z = 0;
    for (let i = 1; i <= N; i++) {
      this.nodeWorld(i, w);
      this.fieldAt(w.x, w.y, w.z, e);
      x += e.x / N; y += e.y / N; z += e.z / N;
    }
    const tip = this.nodes[N], centre = this.nodeWorld(N / 2);
    let place = 'fringe';
    if (this.overPlateFace(centre.y, centre.z)) {
      place = Math.abs(centre.x) <= this.gap / 2 ? 'between' : centre.x < 0 ? 'left' : 'right';
    }
    const E = Math.hypot(x, y, z);
    this.reading = {
      centre, place, E, field: { x, y, z },
      force: { x: this.q * x, y: this.q * y, z: this.q * z },
      F: Math.abs(this.q) * E,
      weight: this.mass * G,
      theta: Math.atan2(tip.s, this.hook.y - tip.y)        // from the vertical, + along the foil normal
    };
    return this.reading;
  }
}
