// ui.js — right-hand controls, live readings and section switching

import { $, DEG, clamp, fmt, signed } from './utils.js';
import { AIR_BREAKDOWN, MATERIALS, V_MAX } from './physics.js';
import { LIMITS } from './scene.js';
import { describeFoil } from './observation.js';
import { drawInfo, drawResults } from './reference.js';

/**
 * Sliders. `get` and `set` work in the unit shown beside the box.
 * LIMITS are in metres, so positions are multiplied by 100 for cm.
 */
const VARIABLES = [
  { id: 'phi', slot: 'rotationSlot', label: 'Rotation', unit: '°', min: -90, max: 90, step: 1, digits: 0, get: (e) => e.yaw * DEG, set: (e, v) => e.setYaw(v / DEG * 0.99999) },

  { id: 'V', slot: 'plateVariables', label: 'Voltage V', unit: 'kV', min: 0, max: V_MAX / 1000, step: 0.1, digits: 1, get: (e) => e.supplyVoltage / 1000, set: (e, v) => { e.supplyVoltage = v * 1000; } },
  { id: 'd', slot: 'plateVariables', label: 'Separation d', unit: 'cm', min: 5, max: 20, step: 0.5, digits: 1, get: (e) => e.gap * 100, set: (e, v) => e.setGeometry({ gap: v / 100 }) },
  { id: 'A', slot: 'plateVariables', label: 'Plate area A', unit: 'cm²', min: 200, max: 900, step: 10, digits: 0, get: (e) => e.area * 1e4, set: (e, v) => e.setGeometry({ area: v / 1e4 }) },
  { id: 'er', slot: 'plateVariables', label: 'Relative permittivity εᵣ', unit: '', min: 1, max: 5, step: 0.1, digits: 1, get: (e) => e.epsR, set: (e, v) => { e.epsR = v; } },

  { id: 'q', slot: 'foilVariables', label: 'Foil charge q', unit: 'nC', min: -15, max: 15, step: 0.05, digits: 2, get: (e) => e.q * 1e9, set: (e, v) => { e.q = v * 1e-9; } },
  { id: 'm', slot: 'foilVariables', label: 'Foil mass m', unit: 'mg', min: 2, max: 50, step: 0.5, digits: 1, get: (e) => e.mass * 1e6, set: (e, v) => { e.mass = v * 1e-6; } },
  ...[['x', 'Position left / right'], ['y', 'Height from centre'], ['z', 'Position front / back']].map(([axis, label]) => ({
    id: axis, slot: 'foilVariables', label, unit: 'cm', min: LIMITS[axis][0] * 100, max: LIMITS[axis][1] * 100, step: 0.5, digits: 1,
    get: (e) => e.target[axis] * 100, set: (e, v) => { e.target[axis] = v / 100; }
  }))
];

function buildVariables(exp) {
  for (const v of VARIABLES) {
    const row = document.createElement('div');
    row.className = 'var-div';
    row.innerHTML = `
      <label class="var-label" for="${v.id}Number">${v.label}</label>
      <span class="custom-stepper">
        <input id="${v.id}Number" class="var-number-input" type="number" min="${v.min}" max="${v.max}" step="${v.step}" />
        <span class="stepper-arrow-box">
          <button type="button" class="step-btn step-up" aria-label="Increase ${v.label}">▲</button>
          <button type="button" class="step-btn step-down" aria-label="Decrease ${v.label}">▼</button>
        </span>
      </span>
      <span class="var-unit">${v.unit}</span>
      <input id="${v.id}Slider" type="range" min="${v.min}" max="${v.max}" step="${v.step}" aria-label="${v.label}" />`;
    $(v.slot).append(row);
    v.row = row;
    v.number = row.querySelector('[type=number]');
    v.slider = row.querySelector('[type=range]');
    const apply = (value) => { if (Number.isFinite(value)) v.set(exp, clamp(value, v.min, v.max)); };
    v.slider.addEventListener('input', () => apply(Number(v.slider.value)));
    v.number.addEventListener('change', () => { if (v.number.value !== '') apply(Number(v.number.value)); v.number.blur(); });
    v.number.addEventListener('keydown', (e) => { if (e.key === 'Enter') v.number.blur(); });
    row.querySelector('.step-up').addEventListener('click', () => apply(v.get(exp) + v.step));
    row.querySelector('.step-down').addEventListener('click', () => apply(v.get(exp) - v.step));
  }
}

const TITLES = { diagram: 'Diagram', formula: 'Formula', simulation: 'Simulation', observation: 'Observation', calculation: 'Calculation', results: 'Results' };

export class UI {
  constructor(exp, scene, actions, calculation) {
    Object.assign(this, { exp, scene, calculation, section: null });
    buildVariables(exp);

    $('powerButton').addEventListener('click', () => actions.button('power'));
    $('reverseButton').addEventListener('click', () => actions.button('swap'));
    $('dischargeButton').addEventListener('click', () => { exp.q = 0; });
    $('resetButton').addEventListener('click', actions.reset);
    $('recordButton').addEventListener('click', actions.record);

    this.group('gizmoMode', (mode) => scene?.setGizmo(mode));
    $('plateMaterial').innerHTML = Object.entries(MATERIALS).map(([id, m]) => `<button class="mode-button" data-mode="${id}" type="button">${m.name}</button>`).join('');
    this.group('plateMaterial', (mode) => { exp.material = mode; this.sync(); });
    this.group('supplyMode', (mode) => exp.setConnected(mode === 'voltage'));
    for (const [id, key] of [['fieldToggle', 'field'], ['chargeToggle', 'charges'], ['forceToggle', 'forces'], ['labelToggle', 'labels']]) {
      $(id).addEventListener('change', (e) => { if (scene) scene.show[key] = e.target.checked; });
    }

    document.querySelectorAll('.workspace-link').forEach((b) => b.addEventListener('click', () => this.open(b.dataset.workspace)));
    $('dashboardCloseBtn').addEventListener('click', () => this.showDashboard());
    const full = (target) => () => (document.fullscreenElement ? document.exitFullscreen() : target.requestFullscreen?.())?.catch?.(() => {});
    $('fullscreenButton').addEventListener('click', full(document.documentElement));
    $('viewportFullscreenButton').addEventListener('click', full($('simulationWindow')));
  }

  group(id, onSelect) {
    $(id).addEventListener('click', (e) => {
      const mode = e.target.dataset.mode;
      if (!mode) return;
      this.mark(id, mode);
      onSelect(mode);
    });
  }

  mark(id, mode) {
    $(id).querySelectorAll('button').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.mode === mode);
      b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
    });
  }

  showDashboard() {
    this.section = null;
    document.body.classList.add('dashboard-active');
    this.scene?.resetView();
    this.scene?.mount($('dashSim'));
  }

  open(section) {
    this.section = section;
    document.body.classList.remove('dashboard-active');
    document.querySelectorAll('.workspace-link').forEach((b) => b.classList.toggle('is-active', b.dataset.workspace === section));
    document.querySelectorAll('[data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== section; });
    const sim = section === 'simulation';
    $('workspaceTitle').textContent = TITLES[section];
    $('simulationToolbar').hidden = !sim;
    $('controlPanel').hidden = !sim;
    $('infoPanel').hidden = sim;
    $('workspaceViewport').scrollTop = 0;
    if (sim) {
      this.scene?.mount($('threeViewport'));
      this.scene?.resetView();                              // always start from the default view
    }
    else drawInfo(section);
    if (section === 'calculation') this.calculation.useLive();
    this.sync();
  }

  /** Called several times a second: copies the state of the experiment into the page. */
  sync() {
    const e = this.exp, r = e.reading, active = document.activeElement;
    if (this.section === 'results') drawResults(e);
    if (this.section === 'observation') $('observationText').textContent = describeFoil(e);
    if (this.section !== 'simulation') return;

    for (const v of VARIABLES) {
      const value = v.get(e), text = value.toFixed(v.digits);
      if (v.id === 'q') {                                   // contact can give more charge than the usual range
        v.max = Math.max(15, Math.ceil(Math.abs(value)));
        v.min = -v.max;
        for (const input of [v.number, v.slider]) { input.min = v.min; input.max = v.max; }
      }
      if (v.id === 'V') for (const el of v.row.querySelectorAll('input, button')) el.disabled = !e.connected;
      if (active !== v.number) v.number.value = Number(text) === 0 ? (0).toFixed(v.digits) : text;
      if (Math.abs(Number(v.slider.value) - value) > v.step / 2) v.slider.value = value;
    }
    $('powerButton').textContent = e.powerOn ? 'Supply ON' : 'Supply OFF';
    $('powerButton').classList.toggle('primary', e.powerOn);
    $('reverseButton').disabled = !e.connected;
    this.mark('supplyMode', e.connected ? 'voltage' : 'charge');
    $('supplyNote').textContent = e.connected
      ? `V is held by the supply. Plate charge Q = ${fmt(Math.abs(e.plateCharge) * 1e9)} nC.`
      : `Leads unplugged. Q is fixed at ${fmt(Math.abs(e.plateCharge) * 1e9)} nC and the plate voltage is now ${fmt(Math.abs(e.plateVoltage) / 1000)} kV.`;
    if (Math.abs(e.plateVoltage / e.gap) > AIR_BREAKDOWN) $('supplyNote').textContent += ' Above 3000 kV/m real air would spark; the spark is not simulated.';
    this.mark('plateMaterial', e.material);
    const m = MATERIALS[e.material], power = Math.floor(Math.log10(m.conductivity));
    $('materialNote').textContent = `Conductivity ${fmt(m.conductivity / 10 ** power)} × 10${'⁶⁷'[power - 6]} S/m. The field is the same for every metal.`;

    $('hudField').textContent = `${fmt(r.E / 1000, 1)} kV/m`;
    $('hudCharge').textContent = `${signed(e.q * 1e9)} nC`;
    $('hudForce').textContent = `${fmt(r.F * 1e6, 1)} µN`;
    $('hudAngle').textContent = `${fmt(Math.abs(r.theta) * DEG, 1)}°`;

    const text = describeFoil(e);
    if ($('experimentStatus').textContent !== text) $('experimentStatus').textContent = text;
    $('statusDot').className = `status-dot ${Math.abs(e.plateVoltage) > 1 ? 'running' : ''}`;
  }
}
