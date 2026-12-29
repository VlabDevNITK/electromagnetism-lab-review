// apparatus.js — 3D models: plates on acrylic stands, supply with voltmeter, leads, foil probe

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { FOIL, PLATE_THICKNESS } from './physics.js';
import { fmt } from './utils.js';

export const SCALE = 10;                                  // 1 scene unit = 10 cm
export const CENTRE_Y = 2.75;                             // height of the plate centre above the bench
export const toScene = (p) => new THREE.Vector3(p.x * SCALE, p.y * SCALE + CENTRE_Y, p.z * SCALE);

const RED = 0xd32f2f, BLACK = 0x23282f, BLUE = 0x2563eb;
const T = PLATE_THICKNESS * SCALE;
export const ROD = 1.75;                                  // length of the insulating rod below the grip

const metal = (color, roughness = 0.3) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.85 });
const matte = (color, roughness = 0.55) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.08 });
const acrylic = () => new THREE.MeshPhysicalMaterial({
  color: 0xa5dcec, roughness: 0.06, metalness: 0, transparent: true, opacity: 0.42, clearcoat: 1, depthWrite: false
});
const acrylicEdge = new THREE.LineBasicMaterial({ color: 0x3f8fa6, transparent: true, opacity: 0.75 });

/** Clear acrylic block; the drawn edges keep it visible on a light background. */
function acrylicBlock(w, h, d, material, parent) {
  const block = mesh(new THREE.BoxGeometry(w, h, d), material, parent);
  block.add(new THREE.LineSegments(new THREE.EdgesGeometry(block.geometry), acrylicEdge));
  return block;
}

function mesh(geometry, material, parent, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = !material.transparent;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function canvasTexture(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return { ctx: canvas.getContext('2d'), texture };
}

/** Text label that always faces the viewer. */
export function makeLabel(text, { color = '#0f172a', background = 'rgba(255,255,255,0.9)', height = 0.2 } = {}) {
  const { ctx, texture } = canvasTexture(512, 112);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false, transparent: true, toneMapped: false }));
  sprite.renderOrder = 12;
  sprite.setText = (value, tint = color) => {
    if (sprite.text === value + tint) return;
    sprite.text = value + tint;
    ctx.clearRect(0, 0, 512, 112);
    ctx.font = '700 66px Nunito, Arial, sans-serif';
    const w = Math.min(500, ctx.measureText(value).width + 44);
    if (background) {
      ctx.fillStyle = background;
      ctx.beginPath(); ctx.roundRect(256 - w / 2, 8, w, 96, 26); ctx.fill();
    }
    ctx.fillStyle = tint;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(value, 256, 60, 490);
    texture.needsUpdate = true;
  };
  sprite.scale.set(height * 512 / 112, height, 1);
  sprite.setText(text);
  return sprite;
}

function chargeTexture(sign, color) {
  const { ctx, texture } = canvasTexture(96, 96);
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(48, 48, 44, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 5; ctx.strokeStyle = '#fff'; ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.fillRect(22, 42, 52, 12);
  if (sign > 0) ctx.fillRect(42, 22, 12, 52);
  return texture;
}
const chargeMaterials = {};
function chargeMaterial(sign) {
  chargeMaterials[sign] ??= new THREE.SpriteMaterial({ map: chargeTexture(sign, sign > 0 ? '#d32f2f' : '#2563eb'), transparent: true, toneMapped: false });
  return chargeMaterials[sign];
}

/** Path through the points with rounded corners. */
function cablePath(points, radius = 0.16) {
  const out = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i], a = points[i - 1].clone().sub(p), b = points[i + 1].clone().sub(p);
    const r = Math.min(radius, a.length() / 2.2, b.length() / 2.2);
    a.setLength(r).add(p); b.setLength(r).add(p);
    for (let k = 0; k <= 5; k++) {
      const t = k / 5;
      out.push(new THREE.Vector3().addScaledVector(a, (1 - t) ** 2).addScaledVector(p, 2 * t * (1 - t)).addScaledVector(b, t * t));
    }
  }
  out.push(points[points.length - 1]);
  const path = new THREE.CurvePath();
  for (let i = 1; i < out.length; i++) path.add(new THREE.LineCurve3(out[i - 1], out[i]));
  return path;
}

// ---------------------------------------------------------------------------
// Plates: metal sheets held in slotted acrylic stands (acrylic is the insulator)
// ---------------------------------------------------------------------------
const FINISH = {
  aluminium: { color: 0xc9d3de, roughness: 0.38, metalness: 0.6 },
  copper: { color: 0xd4713f, roughness: 0.3, metalness: 0.65 },
  iron: { color: 0x5b6067, roughness: 0.62, metalness: 0.6 },
  silver: { color: 0xffffff, roughness: 0.1, metalness: 0.85 }
};

class Plate {
  constructor(parent, side) {
    this.side = side;
    this.group = new THREE.Group();
    parent.add(this.group);
    this.sheet = mesh(new THREE.BoxGeometry(T, 1, 1), new THREE.MeshStandardMaterial({
      transparent: true, opacity: 0.8   // slightly clear, so the foil stays visible
    }), this.group, 0, CENTRE_Y);
    this.sheet.castShadow = true;
    this.tint = matte(RED);
    this.rim = mesh(new THREE.BoxGeometry(T * 1.12, 0.045, 1.004), this.tint, this.group);

    const clear = acrylic();
    this.foot = acrylicBlock(0.62, 0.09, 1, clear, this.group);
    this.foot.position.y = 0.145;
    this.legs = [-1, 1].map(() => ({
      post: acrylicBlock(0.2, 1, 0.26, clear, this.group),
      jaw: acrylicBlock(0.26, 0.24, 0.32, clear, this.group),
      screw: mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.09, 18), matte(0xf1f5f9), this.group)
    }));
    this.legs.forEach((l) => { l.screw.rotation.z = Math.PI / 2; });

    // Terminal on the outer face
    this.terminal = new THREE.Group();
    this.group.add(this.terminal);
    const nut = mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.05, 6), metal(0xc9a049), this.terminal, side * (T / 2 + 0.025));
    nut.rotation.z = Math.PI / 2;
    const cap = mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.16, 20), this.tint, this.terminal, side * (T / 2 + 0.13));
    cap.rotation.z = Math.PI / 2;

    this.charges = [];
    for (let i = 0; i < 26; i++) {
      const s = new THREE.Sprite(chargeMaterial(1));
      s.scale.setScalar(0.15);
      this.group.add(s);
      this.charges.push(s);
    }
  }

  layout(exp) {
    const s = exp.side * SCALE;
    this.group.position.x = this.side * (exp.gap / 2 * SCALE + T / 2);
    this.sheet.scale.set(1, s, s);
    this.rim.scale.z = s;
    this.rim.position.y = CENTRE_Y + s / 2;
    const bottom = CENTRE_Y - s / 2;
    this.foot.scale.z = s * 0.9;
    this.legs.forEach((l, i) => {
      const z = (i ? 1 : -1) * s * 0.3;
      l.post.scale.y = bottom - 0.19;
      l.post.position.set(0, 0.19 + (bottom - 0.19) / 2, z);
      l.jaw.position.set(0, bottom + 0.04, z);
      l.screw.position.set(this.side * 0.17, bottom + 0.06, z);
    });
    this.terminal.position.set(0, bottom + 0.42, s * 0.12);
  }

  setMaterial(name) {
    if (this.material === name) return;
    this.material = name;
    const { color, roughness, metalness } = FINISH[name];
    this.sheet.material.color.set(color);
    Object.assign(this.sheet.material, { roughness, metalness });
  }

  terminalPoint() {
    const p = this.terminal.position;
    return new THREE.Vector3(this.group.position.x + this.side * (T / 2 + 0.2), p.y, p.z);
  }

  /** The number of signs grows with the charge Q; most of it sits on the inner face. */
  showCharge(exp, visible) {
    const Q = -this.side * exp.plateCharge, sign = Q >= 0 ? 1 : -1;
    const live = Math.abs(Q) > 1e-12;
    this.tint.color.set(live ? (sign > 0 ? RED : BLUE) : 0x64748b);
    const s = exp.side * SCALE;
    const inner = !visible || !live ? 0 : Math.max(3, Math.min(20, Math.floor(s / 0.15), Math.round(3 + 0.8 * Math.sqrt(Math.abs(Q) * 1e9))));
    const outer = inner ? Math.max(1, Math.round(inner / 4)) : 0;
    this.charges.forEach((c, i) => {
      const onInner = i < inner, j = i - inner;
      c.visible = onInner || j < outer;
      if (!c.visible) return;
      c.material = chargeMaterial(sign);
      const f = onInner ? (i + 0.5) / inner : (j + 0.5) / outer;
      c.position.set((onInner ? -1 : 1) * this.side * (T / 2 + 0.05), CENTRE_Y + (f - 0.5) * s * 0.96, s / 2 + 0.02);
    });
  }
}

// ---------------------------------------------------------------------------
// Supply with a built-in digital voltmeter and working push buttons
// ---------------------------------------------------------------------------
const FACE = { w: 3.0, h: 1.2 };

class Supply {
  constructor(parent) {
    this.group = new THREE.Group();
    this.group.position.set(0, 0, 2.3);
    this.group.scale.setScalar(0.86);
    parent.add(this.group);
    const g = this.group;
    mesh(new RoundedBoxGeometry(FACE.w + 0.16, FACE.h + 0.12, 0.85, 4, 0.06), matte(0xd9e0e7, 0.45), g, 0, 0.74, 0);
    for (const x of [-1.3, 1.3]) for (const z of [-0.3, 0.3]) mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.08, 16), matte(BLACK), g, x, 0.04, z);

    const { ctx, texture } = canvasTexture(1500, 600);
    this.ctx = ctx; this.texture = texture;
    const face = mesh(new THREE.PlaneGeometry(FACE.w, FACE.h), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }), g, 0, 0.74, 0.427);
    face.castShadow = false;

    this.buttons = [];
    this.addButton('power', 0.66, 0.955, 0x0f9d58, 'ON');
    this.addButton('swap', 1.18, 0.955, 0x475569, 'SWAP');
    this.addButton('down', 0.66, 0.5, 0x1f2937, 'V −');
    this.addButton('up', 1.18, 0.5, 0x1f2937, 'V +');

    // Output sockets on the top. Their polarity never changes; the leads are swapped instead.
    this.jacks = [[-1.12, RED], [1.12, BLACK]].map(([x, color]) => {
      mesh(new THREE.CylinderGeometry(0.13, 0.14, 0.06, 28), matte(color), g, x, 1.43, 0);
      mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 20), metal(0xc9a049), g, x, 1.48, 0);
      return new THREE.Vector3(x, 1.52, 0).multiplyScalar(0.86).add(g.position);
    });
    this.signs = [['+', '#d32f2f', -1.12], ['−', '#23282f', 1.12]].map(([t, color, x]) => {
      const l = makeLabel(t, { color, height: 0.3 });
      l.position.set(x + (x < 0 ? 0.3 : -0.3), 1.62, 0);
      g.add(l);
      return l;
    });
  }

  addButton(name, x, y, color, text) {
    const { ctx, texture } = canvasTexture(256, 208);
    const material = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.5 });
    const body = matte(0xf8fafc);
    const box = mesh(new THREE.BoxGeometry(0.46, 0.37, 0.12), [body, body, body, body, material, body], this.group, x, y, 0.48);
    box.castShadow = false;
    const button = { name, box, material, ctx, texture, color, pressed: 0 };
    box.userData.button = name;
    this.buttons.push(button);
    this.paint(button, text, color);
  }

  paint(button, text, color) {
    if (button.text === text) return;
    button.text = text;
    const c = button.ctx;
    c.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
    c.fillRect(0, 0, 256, 208);
    c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 8;
    c.strokeRect(10, 10, 236, 188);
    c.fillStyle = '#fff';
    c.font = `800 ${text.length > 3 ? 74 : 92}px Nunito, Arial, sans-serif`;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text, 128, 110);
    button.texture.needsUpdate = true;
  }

  update(exp) {
    const power = this.buttons[0];
    this.paint(power, exp.powerOn ? 'ON' : 'OFF', exp.powerOn ? 0x0f9d58 : 0x9f1d1d);
    const state = `${exp.powerOn}|${exp.supplyVoltage}|${exp.wiring}|${exp.connected}`;
    if (state === this.state) return;
    this.state = state;
    const c = this.ctx;
    c.fillStyle = '#eef2f6'; c.fillRect(0, 0, 1500, 600);
    c.fillStyle = '#0f766e'; c.fillRect(0, 0, 1500, 84);
    c.fillStyle = '#fff'; c.textBaseline = 'middle'; c.textAlign = 'left';
    c.font = '800 50px Nunito, Arial, sans-serif';
    c.fillText('DIGITAL VOLTMETER', 40, 45);
    c.textAlign = 'right';
    c.fillText('DC SUPPLY  0–30 kV', 1462, 45);

    c.fillStyle = '#10181a';
    c.beginPath(); c.roundRect(40, 116, 880, 340, 22); c.fill();
    c.strokeStyle = '#64748b'; c.lineWidth = 8; c.stroke();
    c.fillStyle = exp.powerOn ? '#f1ff8f' : '#475243';
    c.font = '700 270px ui-monospace, Consolas, monospace';
    c.fillText(exp.powerOn ? (exp.supplyVoltage / 1000).toFixed(1) : '0.0', 690, 296);
    c.font = '700 110px Nunito, Arial, sans-serif';
    c.fillText('kV', 880, 350);

    c.textAlign = 'left';
    c.fillStyle = '#1e293b';
    c.font = '700 48px Nunito, Arial, sans-serif';
    const plus = exp.wiring > 0 ? 'LEFT' : 'RIGHT', minus = exp.wiring > 0 ? 'RIGHT' : 'LEFT';
    c.fillText(exp.connected ? `Wiring:  + to ${plus} plate,  − to ${minus} plate` : 'Leads unplugged: plate charge is fixed', 44, 526, 880);
    this.texture.needsUpdate = true;
  }

  animate(dt, hovered) {
    for (const b of this.buttons) {
      b.pressed = Math.max(0, b.pressed - dt * 5);
      b.box.position.z = 0.48 - 0.06 * Math.min(1, b.pressed);
      b.material.emissive.setHex(hovered === b.name ? 0x2a2a2a : 0);
    }
  }
}

// ---------------------------------------------------------------------------
// Leads from the supply to the plates
// ---------------------------------------------------------------------------
class Leads {
  constructor(parent) {
    this.group = new THREE.Group();
    parent.add(this.group);
    this.materials = [matte(RED, 0.4), matte(BLACK, 0.4)];
  }

  update(exp, plates, supply) {
    const key = `${exp.gap}|${exp.area}|${exp.wiring}|${exp.connected}`;
    if (key === this.key) return;
    this.key = key;
    this.group.children.forEach((c) => c.geometry.dispose());
    this.group.clear();
    const BENCH = 0.05;
    supply.jacks.forEach((jack, i) => {
      const home = i ? 1 : -1;                            // + socket is on the left, - socket on the right
      const end = plates[home * exp.wiring < 0 ? 0 : 1];
      const t = end.terminalPoint();
      const out = end.side * Math.max(2.05, Math.abs(t.x) + 0.4);
      const v = (x, y, z) => new THREE.Vector3(x, y, z);
      const atPlate = [v(out, BENCH, t.z), v(out, t.y, t.z), t];
      let points;
      if (!exp.connected) {
        const z = 1.7;                                    // plug lies on the bench
        points = [v(out + end.side * 0.45, BENCH + 0.02, z), v(out, BENCH, z), ...atPlate];
      } else if (end.side === home) {
        const x = home * 2.05;
        points = [jack, v(jack.x, 1.85, jack.z), v(x, 1.85, jack.z), v(x, BENCH, jack.z), v(out, BENCH, t.z + 0.6), ...atPlate];
      } else {                                            // swapped: the leads cross behind the supply
        const lane = i ? 1.35 : 1.65, y = i ? BENCH + 0.09 : BENCH;
        points = [jack, v(jack.x, 1.85, jack.z), v(jack.x, 1.85, lane), v(jack.x, y, lane), v(out, y, lane), ...atPlate];
      }
      mesh(new THREE.TubeGeometry(cablePath(points), 240, 0.036, 10, false), this.materials[i], this.group);
      const plug = mesh(new THREE.CylinderGeometry(0.062, 0.055, 0.2, 18), this.materials[i], this.group);
      if (exp.connected) plug.position.copy(jack).y += 0.1;
      else { plug.position.copy(points[0]); plug.rotation.z = Math.PI / 2; }
    });
  }
}

// ---------------------------------------------------------------------------
// Gold foil on an insulating rod
// ---------------------------------------------------------------------------
class Probe {
  constructor(parent) {
    this.group = new THREE.Group();                       // origin = upper edge of the foil
    parent.add(this.group);
    const g = this.group;
    mesh(new THREE.CylinderGeometry(0.02, 0.02, ROD, 18), new THREE.MeshPhysicalMaterial({ color: 0xbfe6f0, roughness: 0.1, transparent: true, opacity: 0.75, clearcoat: 1 }), g, 0, ROD / 2 + 0.01);
    mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.55, 24), matte(BLACK), g, 0, ROD + 0.27);
    for (let i = 0; i < 6; i++) {
      const r = mesh(new THREE.TorusGeometry(0.073, 0.01, 8, 24), matte(0x4b5563), g, 0, ROD + 0.08 + i * 0.075);
      r.rotation.x = Math.PI / 2;
    }
    mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.035, 28), matte(0x0d9488), g, 0, ROD - 0.01);
    this.bar = mesh(new THREE.CylinderGeometry(0.013, 0.013, FOIL.width * SCALE + 0.04, 12), metal(0xc9a049), g);
    this.bar.rotation.order = 'YXZ';

    this.geometry = new THREE.PlaneGeometry(1, 1, 6, FOIL.nodes);
    this.material = new THREE.MeshStandardMaterial({
      color: 0xffc93c, metalness: 0.75, roughness: 0.32, side: THREE.DoubleSide, emissive: 0x6b4700, emissiveIntensity: 0.35
    });
    this.foil = mesh(this.geometry, this.material, parent);
    this.foil.frustumCulled = false;

    // Larger invisible targets make the thin foil and rod easy to grab.
    const ghost = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
    this.grips = [
      mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.75, 10), ghost, g, 0, ROD + 0.2),
      mesh(new THREE.CylinderGeometry(0.07, 0.07, ROD, 8), ghost, g, 0, ROD / 2),
      this.foil
    ];
    // Ring for turning the foil: the two knobs mark the plane of the foil.
    this.ring = new THREE.Group();
    g.add(this.ring);
    const green = new THREE.MeshBasicMaterial({ color: 0x16a34a, toneMapped: false });
    this.ringMaterial = green;
    const R = 0.4;
    const loop = new THREE.Mesh(new THREE.TorusGeometry(R, 0.016, 10, 64), green);
    const ghostLoop = new THREE.Mesh(new THREE.TorusGeometry(R, 0.075, 8, 40), ghost);
    loop.rotation.x = ghostLoop.rotation.x = Math.PI / 2;
    this.ring.add(loop, ghostLoop);
    this.ringGrips = [ghostLoop, ...[-1, 1].map((s) => {
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 18, 14), green);
      knob.position.z = s * R;
      this.ring.add(knob);
      return knob;
    })];
    this.ring.position.y = 0.16;

    this.charges = Array.from({ length: 5 }, () => {
      const s = new THREE.Sprite(chargeMaterial(1));
      s.scale.setScalar(0.11);
      parent.add(s);
      return s;
    });
  }

  update(exp, showCharges) {
    this.group.position.copy(toScene(exp.hook));
    this.bar.rotation.set(Math.PI / 2, exp.yaw, 0);
    this.ring.rotation.y = exp.yaw;
    const tx = Math.sin(exp.yaw), tz = Math.cos(exp.yaw), W = FOIL.width * SCALE;
    const nx = Math.cos(exp.yaw), nz = -Math.sin(exp.yaw);
    const a = this.geometry.attributes.position, w = {};
    for (let row = 0; row <= FOIL.nodes; row++) {
      const p = toScene(exp.nodeWorld(row, w));
      for (let col = 0; col <= 6; col++) {
        const u = (col / 6 - 0.5) * W, k = 0.006 * Math.sin(row * 2.1 + col * 1.7) * (row / FOIL.nodes);
        a.setXYZ(row * 7 + col, p.x + tx * u + nx * k, p.y, p.z + tz * u + nz * k);
      }
    }
    a.needsUpdate = true;
    this.geometry.computeVertexNormals();
    this.geometry.computeBoundingSphere();

    const n = showCharges && Math.abs(exp.q) > 5e-12 ? Math.min(5, 1 + Math.floor(1.2 * Math.sqrt(Math.abs(exp.q) * 1e9))) : 0;
    this.charges.forEach((c, i) => {
      c.visible = i < n;
      if (!c.visible) return;
      c.material = chargeMaterial(exp.q > 0 ? 1 : -1);
      const p = toScene(exp.nodeWorld(Math.round(1 + ((i + 0.5) / n) * (FOIL.nodes - 1)), w));
      c.position.set(p.x + tx * W * 0.5, p.y, p.z + tz * W * 0.5 + 0.03);
    });
  }
}

// ---------------------------------------------------------------------------
// Force arrows on the foil
// ---------------------------------------------------------------------------
class ForceArrow {
  constructor(parent, color, text) {
    this.group = new THREE.Group();
    parent.add(this.group);
    const m = new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true });
    this.shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1, 12), m);
    this.head = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.15, 18), m);
    this.shaft.renderOrder = this.head.renderOrder = 9;
    this.group.add(this.shaft, this.head);
    this.label = makeLabel(text, { color: `#${color.toString(16).padStart(6, '0')}`, background: null, height: 0.24 });
    parent.add(this.label);
  }

  set(origin, vector, length) {
    this.group.visible = this.label.visible = length > 0.03;
    if (!this.group.visible) return;
    const d = vector.clone().normalize();
    this.group.position.copy(origin);
    this.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
    this.shaft.scale.y = length;
    this.shaft.position.y = length / 2;
    this.head.position.y = length + 0.05;
    this.label.position.copy(origin).addScaledVector(d, length + 0.27);
  }

  hide() { this.group.visible = this.label.visible = false; }
}

export class Apparatus {
  constructor(scene) {
    const bench = mesh(new RoundedBoxGeometry(5.4, 0.1, 6.4, 2, 0.03), matte(0xe7d3b1, 0.8), scene, 0, -0.05, 0.75);
    bench.castShadow = false;
    mesh(new RoundedBoxGeometry(3.4, 0.1, 3.3, 2, 0.03), matte(0x3a4452), scene, 0, 0.05, -0.1);
    this.plates = [new Plate(scene, -1), new Plate(scene, 1)];
    this.supply = new Supply(scene);
    this.leads = new Leads(scene);
    this.probe = new Probe(scene);
    this.electric = new ForceArrow(scene, 0xc2410c, 'qE');
    this.weight = new ForceArrow(scene, 0x475569, 'mg');

    // Separation d, marked under the plates
    this.dimension = new THREE.Group();
    scene.add(this.dimension);
    const ink = new THREE.MeshBasicMaterial({ color: 0x1e293b });
    this.dimBar = mesh(new THREE.BoxGeometry(1, 0.014, 0.014), ink, this.dimension);
    this.dimEnds = [-1, 1].map(() => mesh(new THREE.BoxGeometry(0.014, 0.16, 0.014), ink, this.dimension));
    [this.dimBar, ...this.dimEnds].forEach((m) => { m.castShadow = false; });
    this.dimLabel = makeLabel('d', { height: 0.22 });
    this.dimension.add(this.dimLabel);
  }

  layout(exp) {
    const key = `${exp.gap}|${exp.area}`;
    if (key === this.key) return;
    this.key = key;
    this.plates.forEach((p) => p.layout(exp));
    const d = exp.gap * SCALE, s = exp.side * SCALE;
    this.dimension.position.set(0, CENTRE_Y - s / 2 - 0.14, s / 2);
    this.dimBar.scale.x = d;
    this.dimEnds.forEach((m, i) => { m.position.x = (i ? 1 : -1) * d / 2; });
    this.dimLabel.position.set(0, -0.2, 0);
    this.dimLabel.setText(`d = ${fmt(exp.gap * 100, 1)} cm`);
  }

  update(exp, show) {
    this.layout(exp);
    this.plates.forEach((p) => { p.setMaterial(exp.material); p.showCharge(exp, show.charges); });
    this.supply.update(exp);
    this.leads.update(exp, this.plates, this.supply);
    this.probe.update(exp, show.charges);

    const r = exp.reading, origin = toScene(r.centre), unit = 0.55;    // the weight mg is drawn 0.55 long
    const f = new THREE.Vector3(r.force.x, r.force.y, r.force.z);
    if (show.forces) {
      this.weight.set(toScene(exp.nodeWorld(FOIL.nodes)), new THREE.Vector3(0, -1, 0), unit);
      this.electric.set(origin, f, Math.min(1.5, unit * f.length() / r.weight));
    } else { this.weight.hide(); this.electric.hide(); }
    if (!show.labels) this.weight.label.visible = this.electric.label.visible = false;
    this.dimLabel.visible = show.labels;
  }
}
