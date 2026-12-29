// reference.js — Formula, Calculation and Results sections, and the information beside them

import { EPS0, FOIL, G, MATERIALS } from './physics.js';
import { $, DEG, fmt, signed, renderTex, tex } from './utils.js';

// ---------------------------------------------------------------------------
// Formula
// ---------------------------------------------------------------------------
const FORMULAS = [
  { name: 'Uniform field between the plates', tex: 'E = \\frac{V}{d}',
    use: 'Field in the middle of the gap when the plate separation is small compared with the plate size. It is directed from the positive to the negative plate.',
    vars: [['E', 'Electric field (V/m or N/C)'], ['V', 'Potential difference (V)'], ['d', 'Plate separation (m)']] },
  { name: 'Field from the charge on the plates (Gauss’s law)', tex: 'E = \\frac{\\sigma}{\\varepsilon_0\\varepsilon_r} = \\frac{Q}{\\varepsilon_0\\varepsilon_r A}',
    use: 'Use this when the charge on the plates is known. If Q is fixed, a larger area spreads the charge out and weakens the field. For very large plates, changing d alone does not change it. For plates of this size it changes somewhat.',
    vars: [['\\sigma', 'Surface charge density (C/m²)'], ['Q', 'Charge on each plate (C)'], ['A', 'Area of one plate (m²)'], ['\\varepsilon_0', '8.854 × 10⁻¹² C²/(N·m²)']] },
  { name: 'Charge on the plates', tex: '\\sigma = \\varepsilon_0\\varepsilon_r E, \\qquad Q = \\sigma A',
    use: 'Gives the surface charge that produces a field E between the plates. It ignores the field at the edges and backs, so real plates carry somewhat more charge than this.',
    vars: [['\\sigma', 'Surface charge density (C/m²)'], ['\\varepsilon_r', 'Relative permittivity of the medium'], ['A', 'Area of one plate (m²)']] },
  { name: 'Force on the charged foil', tex: '\\vec F = q\\,\\vec E',
    use: 'A positive foil is pushed along the field, towards the negative plate. A negative foil is pushed the opposite way. Reversing the field reverses the force.',
    vars: [['F', 'Electric force (N)'], ['q', 'Charge on the foil (C)'], ['E', 'Field at the foil (N/C)']] },
  { name: 'Deflection of the foil', tex: '\\tan\\theta = \\frac{qE\\cos\\varphi}{mg}',
    use: 'Balance of the electric force and the weight for a hanging foil. The foil bends only across its face, so only the part of the force along its normal counts.',
    vars: [['\\theta', 'Angle from the vertical'], ['\\varphi', 'Rotation of the foil (0° = face to the plates)'], ['m', 'Mass of the foil (kg)'], ['g', '9.81 m/s²']] },
  { name: 'Charge taken from a plate by contact', tex: 'q = \\sigma a = \\varepsilon_0\\varepsilon_r E a',
    use: 'A foil lying on a plate becomes part of its surface and takes the charge that was on that area. It has the same sign as the plate, so the foil is then repelled.',
    vars: [['a', `Area of the foil, ${fmt(FOIL.area * 1e4, 0)} cm²`], ['\\sigma', 'Surface charge density at the contact (C/m²)']] },
  { name: 'Field of finite plates', tex: '\\vec E(\\vec r) = \\frac{1}{4\\pi\\varepsilon_0\\varepsilon_r}\\int \\frac{\\sigma\\,(\\vec{r}-\\vec{r}^{\\,\\prime})}{\\left|\\vec{r}-\\vec{r}^{\\,\\prime}\\right|^{3}}\\,dA^{\\prime}',
    use: 'Coulomb’s law summed over both plates. It gives the curved field at the edges and the weak field outside, which dies away with distance. The simulation uses this sum everywhere.',
    vars: [['\\vec{r}', 'Point where the field is found'], ['\\vec{r}^{\\,\\prime}', 'Point on a plate'], ['\\sigma', 'Charge density at that point (C/m²)'], ['dA^{\\prime}', 'Small area of the plate (m²)']] },
  { name: 'Neutral foil in a non-uniform field', tex: 'F = \\tfrac{1}{2}\\,\\alpha\\,\\nabla E^2',
    use: 'A neutral foil has induced charges of both signs. In a uniform field the two forces cancel. Near an edge they do not, and the foil is drawn weakly towards the stronger field.',
    vars: [['\\alpha', 'Polarisability of the foil (C·m²/V)'], ['\\nabla E^2', 'Rate of change of E² with position']] }
];

export function initFormula() {
  const select = $('formulaSelect');
  select.innerHTML = FORMULAS.map((f, i) => `<option value="${i}">${f.name}</option>`).join('');
  const show = () => {
    const f = FORMULAS[select.value];
    $('formulaUsage').textContent = f.use;
    renderTex($('formulaLatex'), f.tex);
    $('formulaVariables').innerHTML = f.vars.map(([s, t]) => `<li><strong>${tex(s)}</strong><span>${t}</span></li>`).join('');
  };
  select.addEventListener('change', show);
  show();
}

// ---------------------------------------------------------------------------
// Calculation
// ---------------------------------------------------------------------------
const INPUTS = [
  ['V', 'Voltage V (kV)', 0.1], ['d', 'Separation d (cm)', 0.5], ['A', 'Plate area A (cm²)', 10], ['er', 'Relative permittivity εᵣ', 0.1],
  ['q', 'Foil charge q (nC)', 0.05], ['m', 'Foil mass m (mg)', 0.5], ['phi', 'Foil rotation φ (°)', 5], ['theta', 'Measured deflection θ (°)', 0.1]
];

export class Calculation {
  constructor(exp) {
    this.exp = exp;
    $('calcInputs').innerHTML = INPUTS.map(([id, label, step]) => `<label>${label}<input id="calc_${id}" type="number" step="${step}" /></label>`).join('');
    $('calcInputs').addEventListener('input', () => this.solve());
    $('calcLive').addEventListener('click', () => this.useLive());
  }

  useLive() {
    const e = this.exp;
    const live = {
      V: Math.abs(e.plateVoltage) / 1000, d: e.gap * 100, A: e.area * 1e4, er: e.epsR, q: Math.abs(e.q) * 1e9,
      m: e.mass * 1e6, phi: Math.abs(e.yaw) * DEG, theta: Math.abs(e.reading.theta) * DEG
    };
    for (const [id] of INPUTS) $(`calc_${id}`).value = String(Number(live[id].toFixed(id === 'q' ? 3 : 2)));
    this.solve();
  }

  solve() {
    const v = Object.fromEntries(INPUTS.map(([id]) => [id, Number($(`calc_${id}`).value)]));
    const steps = [];
    const add = (title, formula, working, result) => steps.push(`<div class="calc-step"><h4>${title}</h4><p>${tex(formula)}</p><p>${working}</p><p>${result}</p></div>`);
    if (!(v.d > 0 && v.A > 0 && v.er >= 1 && v.m > 0)) {
      $('calcSteps').innerHTML = '<div class="calc-step"><h4>Check the values</h4><p>d, A and m must be greater than zero, and εᵣ must be at least 1.</p></div>';
      return;
    }
    const E = v.V * 1e3 / (v.d / 100);
    const sigma = EPS0 * v.er * E, Q = sigma * v.A * 1e-4, F = v.q * 1e-9 * E, W = v.m * 1e-6 * G, cos = Math.max(0, Math.cos(v.phi / DEG));
    add('Step 1: Field between the plates', 'E = \\dfrac{V}{d}', `= ${fmt(v.V * 1000, 0)} V / ${fmt(v.d / 100, 3)} m`, `= ${fmt(E / 1000, 2)} kV/m`);
    add('Step 2: Surface charge density', '\\sigma = \\varepsilon_0\\varepsilon_r E', `= 8.854×10⁻¹² × ${v.er} × ${fmt(E, 0)} V/m`, `= ${fmt(sigma * 1e9, 1)} nC/m²`);
    add('Step 3: Charge on each plate', 'Q = \\sigma A', `= ${fmt(sigma * 1e9, 1)} nC/m² × ${fmt(v.A * 1e-4, 4)} m²`, `= ${fmt(Q * 1e9, 3)} nC (edges and backs ignored)`);
    add('Step 4: Electric force and weight', 'F = qE, \\quad W = mg', `F = ${fmt(v.q, 3)} nC × ${fmt(E / 1000, 2)} kV/m = ${fmt(F * 1e6, 2)} µN`, `W = ${fmt(v.m, 1)} mg × 9.81 m/s² = ${fmt(W * 1e6, 2)} µN`);
    add('Step 5: Expected deflection', '\\tan\\theta = \\dfrac{qE\\cos\\varphi}{mg}', `= ${fmt(F * 1e6, 2)} × ${fmt(cos, 3)} / ${fmt(W * 1e6, 2)}`, `θ = ${fmt(Math.atan(F * cos / W) * DEG, 1)}°`);
    if (v.q > 0 && cos > 0.05 && v.theta > 0 && v.theta < 90) {
      const Em = W * Math.tan(v.theta / DEG) / (v.q * 1e-9 * cos);
      add('Step 6: Field from the measured deflection', 'E = \\dfrac{mg\\tan\\theta}{q\\cos\\varphi}', `= ${fmt(W * 1e6, 2)} µN × ${fmt(Math.tan(v.theta / DEG), 3)} / (${fmt(v.q, 3)} nC × ${fmt(cos, 3)})`,
        `= ${fmt(Em / 1000, 2)} kV/m${E ? `, which is ${fmt(Em / E * 100, 0)}% of V/d` : ''}`);
    } else {
      add('Step 6: Field from the measured deflection', 'E = \\dfrac{mg\\tan\\theta}{q\\cos\\varphi}', 'Needs a charged, deflected foil that is not edge-on.', 'Charge the foil in the Simulation section.');
    }
    $('calcSteps').innerHTML = steps.join('');
  }
}

// ---------------------------------------------------------------------------
// Results
// ---------------------------------------------------------------------------
export function drawResults(exp) {
  const r = exp.reading, V = exp.plateVoltage, sigma = EPS0 * exp.epsR * exp.fieldAt(-exp.gap / 2 + 0.0005, 0, 0).x;
  const centre = exp.fieldAt(0, 0, 0);
  const rows = [
    ['Voltage across the plates', `${signed(V / 1000)} kV`], ['Uniform field V/d', `${signed(V / exp.gap / 1000, 1)} kV/m`],
    ['Computed field at the centre', `${signed(centre.x / 1000, 1)} kV/m`], ['Field at the foil', `${fmt(r.E / 1000, 1)} kV/m`],
    ['Plate material', MATERIALS[exp.material].name], ['Charge density at the plate centre', `${signed(sigma * 1e9, 1)} nC/m²`],
    ['Charge on the left plate', `${signed(exp.plateCharge * 1e9)} nC`], ['Charge on the foil', `${signed(exp.q * 1e9)} nC`],
    ['Electric force on the foil', `${fmt(r.F * 1e6, 1)} µN`], ['Weight of the foil', `${fmt(r.weight * 1e6, 1)} µN`],
    ['Deflection θ', `${fmt(Math.abs(r.theta) * DEG, 1)}°`], ['Contacts with the plates', String(exp.contacts)]
  ];
  $('resultsGrid').innerHTML = rows.map(([a, b]) => `<p>${a} <strong>${b}</strong></p>`).join('');
}

// ---------------------------------------------------------------------------
// Information panel beside the reading sections
// ---------------------------------------------------------------------------
const INFO = {
  diagram: ['Components', [['Plates', 'two metal sheets facing each other: aluminium, copper, iron or silver'], ['Stands', 'clear acrylic, which insulates the plates from the bench'], ['Supply', '0–30 kV DC with a digital voltmeter'], ['Leads', 'red from the + socket, black from the − socket'], ['Foil', `gold strip ${fmt(FOIL.width * 100, 0)} cm × ${fmt(FOIL.length * 100, 0)} cm on an insulating rod`]]],
  formula: ['Constants', [['ε₀', '8.854 × 10⁻¹² C²/(N·m²)'], ['g', '9.81 m/s²'], ['Foil area a', `${fmt(FOIL.area * 1e4, 0)} cm²`], ['1 kV/m', '1000 V/m = 1000 N/C']]],
  observation: ['What to Record', [['V and d', 'change one at a time and compare the deflection'], ['Position', 'record the foil between the plates, then at growing distances outside'], ['Sign', 'V and V/d are positive when the left plate is positive'], ['Rotation', 'compare φ = 0°, 45° and 90°'], ['Material', 'change the plate metal at the same V and d and compare the field']]],
  calculation: ['Notes', [['Inputs', 'type your own readings or take the live values. The foil must be at rest, not bouncing'], ['Step 5', 'holds for a foil hanging in the uniform central field'], ['Step 6', 'gives the field where the foil hangs. In the middle of the gap it should agree with V/d. It comes out a few per cent high, because the charged foil is also pulled by the charge it induces in the nearer plate. Outside the gap it is much smaller']]],
  results: ['Limits of the Formula', [['V/d', 'is close to the computed central field only while d is small compared with the plate side'], ['Edges', 'the field lines bulge outwards there, and some charge sits on the edges and backs of the plates'], ['Material', 'the field is the same for every metal, because each plate is at a single potential']]]
};

export function drawInfo(section) {
  const [title, items] = INFO[section];
  $('infoPanel').innerHTML = `<details class="side-details" open><summary>${title}</summary><div class="card-body"><ul class="info-list">${items.map(([a, b]) => `<li><strong>${a}:</strong> ${b}</li>`).join('')}</ul></div></details>`;
}
