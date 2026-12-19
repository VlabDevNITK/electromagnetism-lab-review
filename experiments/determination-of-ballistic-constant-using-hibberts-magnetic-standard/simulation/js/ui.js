import { ballisticExperiment, calibrateTrials, completeTrialRow, configureExperimentParameters, correctedThrow, resetBallisticExperiment } from './physics.js';

const $ = id => document.getElementById(id);
const number = (value, digits = 4) => Number.isFinite(value) ? value.toFixed(digits) : '—';
const manualObservations = [];
let graphNeedsRefresh = true;
let trajectoryWasActive = false;
let lastCalibrationSignature = '';
let lastTrajectoryPointCount = -1;

const FORMULAS = [
  { id: 'charge', label: 'Ballistic constant', latex: String.raw`Q=K\theta`, usage: 'Use the mean damping-corrected scale throw after both commutator directions have been recorded.', variables: [['Q', 'Charge delivered during the flux transition (C)'], ['K', 'Ballistic constant of the galvanometer (C cm⁻¹)'], ['\\theta', 'Mean damping-corrected throw (cm)']] },
  { id: 'emf', label: 'Hibbert induced emf', latex: String.raw`\varepsilon=-n\frac{d\Phi}{dt}`, usage: 'Use this to describe the emf induced while the HMS coil moves and its linked magnetic flux changes.', variables: [['\\varepsilon', 'Induced electromotive force (V)'], ['n', 'Number of turns in the HMS coil'], ['\\Phi', 'Magnetic flux per turn (Wb)'], ['t', 'Time (s)']] },
  { id: 'current', label: 'Circuit current', latex: String.raw`I=\frac{\varepsilon}{R+r_{\mathrm{HMS}}+G}`, usage: 'Use this to find the induced current from the emf and the complete resistance in the discharge circuit.', variables: [['I', 'Induced circuit current (A)'], ['R', 'Resistance-box setting (Ω)'], ['r_{\\mathrm{HMS}}', 'HMS winding resistance (Ω)'], ['G', 'Galvanometer resistance (Ω)']] },
  { id: 'total-charge', label: 'Known HMS charge', latex: String.raw`Q=\int I\,dt=\frac{n\Phi}{R+r_{\mathrm{HMS}}+G}`, usage: 'Use this to calculate the known charge supplied by a complete change of HMS flux through the connected circuit.', variables: [['Q', 'Total charge through the galvanometer (C)'], ['n', 'HMS turns'], ['\\Phi', 'Maximum flux per turn (Wb)'], ['R+r_{\\mathrm{HMS}}+G', 'Total circuit resistance (Ω)']] },
  { id: 'damping', label: 'Damping correction', latex: String.raw`\theta=\theta_1\left(\frac{\theta_1}{\theta_3}\right)^{1/4}`, usage: 'Apply this separately to the θ₁ and θ₃ scale readings in each direction before taking their mean.', variables: [['\\theta_1', 'First throw (cm)'], ['\\theta_3', 'Third throw (cm)'], ['\\theta', 'Damping-corrected throw (cm)']] },
  { id: 'calibration', label: 'Ballistic-constant pair', latex: String.raw`K=\frac{n\Phi}{R_1-R_2}\frac{\theta_{R_2}-\theta_{R_1}}{\theta_{R_1}\theta_{R_2}}`, usage: 'Calculate K for several pairs of complete resistance readings and report their arithmetic mean.', variables: [['K', 'Ballistic constant (C cm⁻¹)'], ['\\theta_R', 'Mean corrected throw at resistance R (cm)'], ['n\\Phi', 'Flux linkage of the HMS (Wb-turn)']] }
];

const DIAGRAM_INFO = {
  'images/ballistic-galvanometer-circuit_diagram.webp': {
    caption: 'Ballistic galvanometer circuit used to measure the first angular throw.',
    content: `<div class="info-card"><span class="info-eyebrow">Ballistic galvanometer</span><p>A sensitive moving-coil instrument that measures charge from its damping-corrected throw.</p><div class="sidebar-equation" data-latex="Q=K\\theta"></div></div><div class="info-card"><span class="info-eyebrow">Key components</span><p><span data-latex="G"></span> is the galvanometer and <span data-latex="R"></span> sets the circuit resistance.</p></div>`
  },
  'images/HMS_Circuit_Diagram.png': {
    caption: 'HMS connection showing the magnetic standard used as the known-flux source.',
    content: `<div class="info-card"><span class="info-eyebrow">HMS</span><p><strong>Hibbert’s Magnetic Standard</strong> provides a known magnetic flux change for calibrating the galvanometer.</p><div class="sidebar-equation" data-latex="Q=\\frac{n\\Phi}{R+r_{\\mathrm{HMS}}+G}"></div></div><div class="info-card"><span class="info-eyebrow">What it supplies</span><p><span data-latex="n"></span> is the coil turns and <span data-latex="\\Phi"></span> is the marked flux per turn.</p></div>`
  },
  'images/lab_circuit_Connection.webp': {
    caption: 'Complete laboratory connection for recording the galvanometer first throw.',
    content: `<div class="info-card"><span class="info-eyebrow">Complete connection</span><p>This view combines the HMS, resistance box, tapping switch, commutator, and ballistic galvanometer.</p></div><div class="info-card"><span class="info-eyebrow">Before release</span><ol><li>Set <span data-latex="R"></span>.</li><li>Connect the circuit and open the tapping switch.</li><li>Raise the HMS coil, then release it.</li></ol></div>`
  }
};

function renderLatex(element, latex, displayMode = true) {
  if (window.katex) window.katex.render(latex, element, { displayMode, throwOnError: false });
  else element.textContent = latex;
}

function renderStaticLatex(scope = document) {
  scope.querySelectorAll?.('[data-latex]').forEach(element => renderLatex(element, element.dataset.latex, element.classList.contains('sidebar-equation')));
}

function buildCalculation() {
  const panel = $('calculation')?.querySelector('.calculation-panel');
  if (!panel) return;
  panel.innerHTML = `
    <p>Keep the HMS turns fixed, record θ₁ and θ₃ in both directions, and use the live values below to check the calibration.</p>
    <div class="ballistic-input-grid">
      
      <label>HMS turns <span data-latex="n"></span><input id="ballisticTurns" type="number" min="1" step="1" value="100"></label>
      <label>Maximum flux <span data-latex="\\Phi\\;(\\mathrm{Wb})"></span><input id="ballisticFlux" type="number" min="0" step="any" value="0.0002"></label>
      <label>Galvanometer resistance <span data-latex="G\\;(\\Omega)"></span><input id="ballisticResistance" type="number" min="0" step="any" value="500"></label>
      <label>Moment of inertia <span data-latex="J\\;(\\mathrm{kg\\,m^2})"></span><input id="ballisticInertia" type="number" min="0" step="any" value="0.000001"></label>
      <label>Torsion constant <span data-latex="S\\;(\\mathrm{N\\,m/rad})"></span><input id="ballisticTorsion" type="number" min="0" step="any" value="0.0000025"></label>
      <label>Damping coefficient <span data-latex="c\\;(\\mathrm{N\\,m\\,s/rad})"></span><input id="ballisticDamping" type="number" min="0" step="any" value="0.0000002"></label>
      <label>Torque constant <span data-latex="\\tau/I\\;(\\mathrm{N\\,m/A})"></span><input id="ballisticTorque" type="number" min="0" step="any" value="0.004"></label>
    </div>
    <div id="ballisticCalculationOutput" class="calculation-output"></div>
    <button id="ballisticResetExperiment" class="control-btn secondary" type="button">Reset observations</button>`;
  const fields = { ballisticTurns: 'turns', ballisticFlux: 'maximumFlux', ballisticResistance: 'galvanometerResistance', ballisticInertia: 'momentOfInertia', ballisticTorsion: 'torsionalConstant', ballisticDamping: 'dampingCoefficient', ballisticTorque: 'torqueConstant' };
  const update = () => {
    const values = {};
    Object.entries(fields).forEach(([id, key]) => { values[key] = Number($(id).value); });
    configureExperimentParameters(values);
  };
  Object.keys(fields).forEach(id => $(id).addEventListener('change', update));
  $('ballisticResetExperiment').addEventListener('click', resetBallisticExperiment);
  renderStaticLatex(panel); update();
}

function buildFormula() {
  const select = $('formulaSelect');
  if (!select) return;
  select.replaceChildren(...FORMULAS.map(({ id, label }) => new Option(label, id)));
  const renderFormula = () => {
    const formula = FORMULAS.find(item => item.id === select.value) || FORMULAS[0];
    if ($('formulaUsage')) $('formulaUsage').textContent = formula.usage;
    if ($('formulaLatex')) renderLatex($('formulaLatex'), formula.latex);
    if ($('formulaVariables')) {
      $('formulaVariables').innerHTML = formula.variables.map(([symbol, description]) => `<li><span class="var-symbol" data-latex="${symbol}"></span><span class="var-desc">${description}</span></li>`).join('');
      renderStaticLatex($('formulaVariables'));
    }
  };
  select.addEventListener('change', renderFormula); renderFormula();
}

function buildDiagram() {
  const img = $('ballisticDiagramImage');
  document.querySelector('map[name="circuit-labels"]')?.remove();
  if (!img) return;
  const select = $('ballisticDiagramSelect');
  const update = () => {
    const info = DIAGRAM_INFO[select?.value] || DIAGRAM_INFO['images/ballistic-galvanometer-circuit_diagram.webp'];
    img.src = select?.value || img.src;
    img.alt = select?.selectedOptions[0]?.text || 'Circuit diagram';
    if ($('diagramCaption')) $('diagramCaption').textContent = info.caption;
    if ($('diagramInfo')) { $('diagramInfo').innerHTML = info.content; renderStaticLatex($('diagramInfo')); }
  };
  select?.addEventListener('change', update); update();
}

function formatReading(value, digits = 2) {
  return value === null || value === undefined || Number.isNaN(value) ? '—' : number(value, digits);
}

function trialCells(row) {
  return [
    row.trial, number(row.R, 2),
    formatReading(row.leftTheta1, 5), formatReading(row.leftTheta3, 5), formatReading(row.leftCorrected, 5),
    formatReading(row.rightTheta1, 5), formatReading(row.rightTheta3, 5), formatReading(row.rightCorrected, 5),
    formatReading(row.correctedMeanCm, 5), formatReading(row.ballisticConstantCm, 8)
  ].map(value => `<td>${value}</td>`).join('');
}

// The same summary under both tables.
function renderCalibrationSummary(target, trials, calibration) {
  if (!target) return;
  const { turns, maximumFlux } = ballisticExperiment.hmsStandard;
  const complete = trials.filter(row => row.complete && Number.isFinite(row.ballisticConstantCm));
  const meanK = complete.length ? complete.reduce((sum, row) => sum + row.ballisticConstantCm, 0) / complete.length : null;
  const items = [
    ['<span data-latex="n\\Phi\\;(\\mathrm{Wb\\,turn})"></span>', number(turns * maximumFlux, 5)],
    ['Complete resistance settings', String(complete.length)],
    ['Mean of the <span data-latex="K"></span> column (C/cm)', meanK === null ? '—' : number(meanK, 8)],
    ['<span data-latex="K"></span> from resistance pairs (C/cm)', calibration.ballisticConstant === null ? 'Needs two settings' : number(calibration.ballisticConstant, 8)],
    ['Fitted <span data-latex="r_{\\mathrm{HMS}}+G\\;(\\Omega)"></span>', calibration.fittedInternalResistance === null ? 'Needs two settings' : number(calibration.fittedInternalResistance, 2)]
  ];
  const html = items.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('');
  if (target.dataset.content === html) return;
  target.dataset.content = html;
  target.innerHTML = html;
  renderStaticLatex(target);
}

// Readings are kept as typed; every derived value is worked out here with the
// instrument constants set in Calculation.
function renderManualObservations() {
  const rows = $('manualReadings');
  if (!rows) return;
  const { hmsStandard, galvanometer } = ballisticExperiment;
  const trials = manualObservations.map((reading, index) => completeTrialRow({
    ...reading, trial: index + 1,
    charge: hmsStandard.turns * hmsStandard.maximumFlux / (reading.R + hmsStandard.windingResistance + galvanometer.resistance),
    leftCorrected: correctedThrow(reading.leftTheta1, reading.leftTheta3),
    rightCorrected: correctedThrow(reading.rightTheta1, reading.rightTheta3)
  }));
  const html = trials.length
    ? trials.map((row, index) => `<tr>${trialCells(row)}<td><button type="button" class="manual-delete" data-index="${index}" aria-label="Remove reading ${row.trial}" title="Remove reading">×</button></td></tr>`).join('')
    : '<tr><td colspan="11">No manual readings added.</td></tr>';
  if (rows.dataset.content !== html) { rows.dataset.content = html; rows.innerHTML = html; }
  renderCalibrationSummary($('manualSummary'), trials, calibrateTrials(trials, hmsStandard.turns, hmsStandard.maximumFlux));
}

function buildManualObservation() {
  const form = $('manualObservationForm');
  if (!form) return;
  const message = text => { $('manualMessage').textContent = text; };
  const read = id => $(id).value.trim() === '' ? null : Number($(id).value);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const R = read('manualResistance');
    if (!Number.isFinite(R) || R === null || R < 0) { message('Enter the resistance-box setting in ohms.'); return; }
    const entry = { R };
    for (const side of ['Left', 'Right']) {
      const first = read(`manual${side}1`), third = read(`manual${side}3`);
      if (first === null && third === null) continue;
      if (first === null || third === null) { message(`${side}: enter both θ₁ and θ₃.`); return; }
      if (!(first > 0 && third > 0)) { message(`${side}: θ₁ and θ₃ must be greater than zero.`); return; }
      if (third > first) { message(`${side}: θ₃ cannot be larger than θ₁, because damping reduces each throw.`); return; }
      entry[`${side.toLowerCase()}Theta1`] = first;
      entry[`${side.toLowerCase()}Theta3`] = third;
    }
    if (!('leftTheta1' in entry) && !('rightTheta1' in entry)) { message('Enter θ₁ and θ₃ for at least one side.'); return; }
    // As in the live table, the second direction completes the open row of the same resistance.
    const open = manualObservations.find(row => row.R === R && !('leftTheta1' in row && 'rightTheta1' in row) &&
      !('leftTheta1' in row && 'leftTheta1' in entry) && !('rightTheta1' in row && 'rightTheta1' in entry));
    if (open) Object.assign(open, entry); else manualObservations.push(entry);
    const row = open || entry;
    const missing = !('leftTheta1' in row) ? 'left' : !('rightTheta1' in row) ? 'right' : null;
    form.reset();
    if (missing) $('manualResistance').value = R;
    message(missing ? `Now add the ${missing} throw at the same resistance.` : '');
    renderManualObservations();
  });
  $('manualClear').addEventListener('click', () => { manualObservations.length = 0; message(''); renderManualObservations(); });
  $('manualReadings').addEventListener('click', event => {
    const button = event.target.closest('.manual-delete');
    if (!button) return;
    manualObservations.splice(Number(button.dataset.index), 1);
    renderManualObservations();
  });
  renderManualObservations();
}

function renderObservation(state) {
  if ($('observationText')) $('observationText').textContent = `${state.validationMessage} Circuit: ${state.circuitClosed ? 'CLOSED' : 'OPEN'}; HMS coil: ${state.hms.position}.`;
  const rows = $('emfReadings');
  if (!rows) return;
  rows.innerHTML = state.observation.trials.length
    ? state.observation.trials.map(row => `<tr>${trialCells(row)}</tr>`).join('')
    : '<tr><td colspan="10">No complete opposite-direction observations recorded.</td></tr>';
  renderCalibrationSummary($('liveSummary'), state.observation.trials, state.calibration);
  renderManualObservations();
}

function calculationReadout(latex, value) {
  return `<div class="calculation-readout"><span data-latex="${latex}"></span><strong>${value}</strong></div>`;
}

function renderCalculation(state) {
  const out = $('ballisticCalculationOutput');
  if (!out) return;
  const c = state.calibration, circuit = state.circuit;
  out.innerHTML = [
    calculationReadout('n', number(state.hmsStandard.turns, 0)),
    calculationReadout('\\Phi\\;(\\mathrm{Wb/turn})', number(state.hmsStandard.maximumFlux, 7)),
    calculationReadout('r_{\\mathrm{HMS}}\\;(\\Omega)', number(state.hmsStandard.windingResistance, 2)),
    calculationReadout('R\\;(\\mathrm{k\\Omega})', number(circuit.externalResistance / 1000, 3)),
    calculationReadout('R_{\\mathrm{total}}\\;(\\mathrm{k\\Omega})', number(circuit.totalResistance / 1000, 3)),
    calculationReadout('Q\\;(\\mathrm{C})', number(circuit.charge, 8)),
    calculationReadout('K\\;(\\mathrm{C/cm})', c.ballisticConstant === null ? 'Awaiting complete opposite-direction observations' : number(c.ballisticConstant, 8)),
    calculationReadout('r_{\\mathrm{HMS}}+G\\;(\\Omega)', c.fittedInternalResistance === null ? 'Requires two resistance values' : number(c.fittedInternalResistance, 2))
  ].join('');
  renderStaticLatex(out);
}

function renderResult(state) {
  const result = $('ballisticResult');
  if (!result) return;
  const c = state.calibration;
  result.innerHTML = c.ballisticConstant === null
    ? `<p><strong>Experiment status:</strong> ${state.status}</p><p><span data-latex="K"></span> awaits complete θ₁/θ₃ readings in both commutator directions. Resistance settings started: <strong>${state.observation.trials.length}</strong>.</p>`
    : `<p><strong>Calibration complete</strong> — Ballistic galvanometer calibrated using Hibbert’s Magnetic Standard.</p><p><span data-latex="K=${number(c.ballisticConstant, 8)}\\;\\mathrm{C/cm}"></span></p><p>Complete resistance settings: <strong>${state.observation.trials.filter(row => row.complete).length}</strong>; fitted <span data-latex="r_{\\mathrm{HMS}}+G"></span> = <strong>${number(c.fittedInternalResistance, 2)} Ω</strong>.</p>`;
  renderStaticLatex(result);
}

function renderLiveReadout(state) {
  const set = (id, text) => { const el = $(id); if (el) el.textContent = text; };
  set('angleValue', `${(state.galvanometer.angle * 180 / Math.PI).toFixed(2)}°`);
  set('velocityValue', `${state.galvanometer.angularVelocity.toFixed(4)} rad/s`);
  set('fluxValue', `${((state.observation.flux || 0) * 1e3).toFixed(4)} mWb`);
  set('emfValue', `${state.circuit.emf.toFixed(5)} V`);
  set('currentValue', `${(state.circuit.current * 1e3).toFixed(4)} mA`);
  set('chargeValue', `${Math.abs(state.circuit.charge).toExponential(4)} C`);
  set('countValue', String(state.observation.trials.length));
  set('motionValue', state.circuit.transientActive ? 'Flux transition / throw' : (Math.abs(state.galvanometer.angularVelocity) > 0.004 ? 'Free oscillation' : 'Stationary'));
  set('heatValue', `${(state.circuit.energyDissipated * 1e3).toFixed(5)} mJ`);
  const fill = $('heatFill'); if (fill) fill.style.width = `${Math.min(100, state.circuit.energyDissipated * 1e8)}%`;
}

function draw(canvas, points, xKey, yKey, xLabel, yLabel) {
  if (!canvas) return;
  const cssWidth = canvas.clientWidth || 760;
  const cssHeight = canvas.clientHeight || 300;
  const scale = window.devicePixelRatio || 1;
  const pixelWidth = Math.round(cssWidth * scale), pixelHeight = Math.round(cssHeight * scale);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) { canvas.width = pixelWidth; canvas.height = pixelHeight; }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, cssWidth, cssHeight);
  const left = 58, top = 22, right = 18, bottom = 36, plotWidth = Math.max(1, cssWidth - left - right), plotHeight = Math.max(1, cssHeight - top - bottom);
  if (!points.length) {
    ctx.fillStyle = '#607170';
    ctx.font = '12px Nunito, sans-serif';
    ctx.fillText('Perform a valid throw to display this graph.', left, top + 20);
    return;
  }
  ctx.strokeStyle = '#94aaa7'; ctx.lineWidth = 1; ctx.strokeRect(left, top, plotWidth, plotHeight);
  ctx.fillStyle = '#405150'; ctx.font = '12px Nunito, sans-serif'; ctx.fillText(yLabel, 8, 16); ctx.fillText(xLabel, Math.max(left, cssWidth / 2 - 30), cssHeight - 10);
  const xs = points.map(p => p[xKey]), ys = points.map(p => p[yKey]);
  const range = values => { const lo = Math.min(...values), hi = Math.max(...values); const pad = hi === lo ? Math.max(Math.abs(lo) * .1, 1) : (hi - lo) * .06; return [lo - pad, hi + pad]; };
  const [xmin, xmax] = range(xs), [ymin, ymax] = range(ys);
  const point = p => ({ x: left + ((p[xKey] - xmin) / (xmax - xmin)) * plotWidth, y: top + (1 - (p[yKey] - ymin) / (ymax - ymin)) * plotHeight });
  ctx.strokeStyle = '#0f8f86'; ctx.lineWidth = 2; ctx.beginPath();
  points.forEach((p, i) => { const { x, y } = point(p); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke();
  ctx.fillStyle = '#087d76'; points.forEach(p => { const { x, y } = point(p); ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fill(); });
}

function renderGraphs(state) {
  if ($('graphs')?.hidden) return;
  const calibrationPoints = state.observation.trials
    .filter(point => point.complete && point.correctedThrow > 0)
    .map(point => ({ R: point.R / 1000, inverseThrow: 1 / point.correctedThrow }));
  const calibrationSignature = calibrationPoints.map(point => `${point.R}:${point.inverseThrow}`).join('|');
  if (graphNeedsRefresh || calibrationSignature !== lastCalibrationSignature) {
    draw($('ballisticCalibrationGraph'), calibrationPoints, 'R', 'inverseThrow', 'R (kΩ)', '1/θ (cm⁻¹)');
    lastCalibrationSignature = calibrationSignature;
  }

  const trajectoryIsActive = state.circuit.transientActive || Math.abs(state.galvanometer.angularVelocity) > 0.004;
  const trajectoryChangedDuringThrow = trajectoryIsActive && state.observation.trajectory.length !== lastTrajectoryPointCount;
  if (graphNeedsRefresh || trajectoryChangedDuringThrow || (trajectoryWasActive && !trajectoryIsActive)) {
    draw($('ballisticTrajectoryGraph'), state.observation.trajectory, 'time', 'angle', 't (s)', 'θ (rad)');
    lastTrajectoryPointCount = state.observation.trajectory.length;
  }
  trajectoryWasActive = trajectoryIsActive;
  graphNeedsRefresh = false;
}

function render(state = ballisticExperiment) {
  if (document.body.classList.contains('dashboard-active')) return;
  const visible = id => $(id)?.getClientRects().length;
  if (visible('observation')) renderObservation(state);
  if (visible('calculation')) renderCalculation(state);
  if (visible('results')) renderResult(state);
  if (visible('simulation')) renderLiveReadout(state);
  renderGraphs(state);
}
buildCalculation(); buildFormula(); buildDiagram(); buildManualObservation(); renderStaticLatex();
window.addEventListener('ballistic:statechange', event => render(event.detail));
window.addEventListener('workspace:change', () => { graphNeedsRefresh = true; render(); });
window.addEventListener('resize', () => { graphNeedsRefresh = true; render(); });
window.addEventListener('load', () => {
  const selectedFormula = FORMULAS.find(item => item.id === $('formulaSelect')?.value) || FORMULAS[0];
  if ($('formulaLatex')) renderLatex($('formulaLatex'), selectedFormula.latex);
  renderStaticLatex();
  graphNeedsRefresh = true;
  render();
});
render();
