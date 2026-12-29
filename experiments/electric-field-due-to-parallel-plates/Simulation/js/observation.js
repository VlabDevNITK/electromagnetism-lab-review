// observation.js — describes in words what the foil is doing, and keeps the readings table

import { MATERIALS } from './physics.js';
import { $, DEG, fmt, signed } from './utils.js';

const NEUTRAL = 5e-12;                                    // C, below this the foil counts as neutral

/** Short text for the current state of the foil. */
export function describeFoil(exp) {
  const r = exp.reading, V = exp.plateVoltage, q = exp.q;
  const plate = (side) => (-side * V > 0 ? 'positive' : 'negative');
  const sideName = (side) => (side < 0 ? 'left' : 'right');
  const charge = q > 0 ? 'positively' : 'negatively';
  const theta = Math.abs(r.theta) * DEG;
  const angle = `${fmt(theta, 1)}°`;

  if (Math.abs(V) < 1) {
    return Math.abs(q) < NEUTRAL
      ? 'No voltage across the plates: there is no field and the neutral foil hangs straight.'
      : `No voltage across the plates: the ${charge} charged foil feels no field from them.`;
  }
  if (exp.contactSide) {
    const s = Math.sign(exp.contactSide);
    return `Touching the ${plate(s)} plate: the foil takes ${plate(s)} charge from it and is pushed away.`;
  }
  if (exp.bouncing) return 'The foil is bouncing between the plates, carrying charge from one to the other.';

  if (Math.abs(q) < NEUTRAL) {
    if (r.place === 'between') return 'Neutral foil between the plates: equal and opposite induced charges, so no resultant force.';
    if (theta > 0.3) return `Neutral foil near the edge: weakly drawn towards the stronger field (${angle}).`;
    return 'Neutral foil outside the gap: no noticeable force.';
  }
  if (Math.abs(Math.cos(exp.yaw)) < 0.18) {
    return `Foil edge-on to the plates: the force acts in the plane of the foil, so it cannot swing.`;
  }

  // Direction in which the free end has moved, along x.
  const move = Math.sign(r.theta * Math.cos(exp.yaw));
  const share = r.E / Math.abs(V / exp.gap) * 100;
  if (r.place === 'between') {
    if (theta < 0.3) return `The ${charge} charged foil is almost undeflected: the force is very small.`;
    return `The ${charge} charged foil is repelled by the ${plate(-move)} plate and attracted by the ${plate(move)} plate (${angle}).`;
  }
  const near = r.centre.x < 0 ? -1 : 1;
  const verb = theta < 0.3 ? 'hardly deflected by' : move === near ? 'repelled by' : 'attracted by';
  const where = r.place === 'fringe' ? 'In the fringing field' : `Outside, behind the ${sideName(near)} plate`;
  return `${where}: the ${charge} charged foil is ${verb} the ${plate(near)} plate (${angle}). The field here is ${fmt(share, 0)}% of V/d.`;
}

const PLACE = { between: 'Between the plates', left: 'Outside, left', right: 'Outside, right', fringe: 'Beyond the edge' };

function behaviour(exp) {
  const r = exp.reading;
  const theta = Math.abs(r.theta) * DEG;
  if (exp.contactSide) return 'touching a plate';
  if (exp.bouncing) return 'bouncing between the plates';
  if (theta < 0.3) return 'no deflection';
  const move = Math.sign(r.theta * Math.cos(exp.yaw));
  const towards = -move * exp.plateVoltage > 0 ? '+' : '−';
  if (r.place === 'between') return `towards the ${towards} plate`;
  const near = r.centre.x < 0 ? -1 : 1;
  return `${move === near ? 'repelled by' : 'attracted by'} the ${-near * exp.plateVoltage > 0 ? '+' : '−'} plate`;
}

export class ReadingsTable {
  constructor(exp) {
    this.exp = exp;
    this.rows = [];
    $('recordReading').addEventListener('click', () => this.record());
    $('clearReadings').addEventListener('click', () => { this.rows = []; this.draw(); });
    this.draw();
  }

  record() {
    const e = this.exp, r = e.reading;
    this.rows.push([
      MATERIALS[e.material].name,
      signed(e.plateVoltage / 1000), fmt(e.gap * 100, 1), fmt(e.area * 1e4, 0),
      signed(e.plateVoltage / e.gap / 1000, 1), fmt(r.E / 1000, 1), signed(e.q * 1e9), fmt(r.F * 1e6, 1),
      fmt(e.yaw * DEG, 0), fmt(Math.abs(r.theta) * DEG, 1), `${PLACE[r.place]}: ${behaviour(e)}`
    ]);
    this.draw();
  }

  draw() {
    $('observationRows').innerHTML = this.rows.length
      ? this.rows.map((row, i) => `<tr><td>${i + 1}</td>${row.map((c, k) => `<td${k === 6 && c[0] === '+' ? ' class="positive-reading"' : k === 6 && c[0] === '−' ? ' class="negative-reading"' : ''}>${c}</td>`).join('')}</tr>`).join('')
      : '<tr><td colspan="12">No readings yet. Set up the foil in the Simulation section and press Record Reading.</td></tr>';
  }
}
