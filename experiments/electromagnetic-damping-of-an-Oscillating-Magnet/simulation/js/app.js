import * as THREE from 'three';
import { InductionModel } from './physics.js';
import { InductionScene } from './scene.js';
import { DeviceDetector, $, clamp } from './utils.js';
import {
  elements, controls, controlsByName,
  initWorkspace, initFullscreen, initDragDrop,
  updateContextualSidebar
} from './ui.js';
import { drawGraph, initGraphsModule } from './graphs.js';
import { observation } from './observation.js';
const PX_PROV_F10 = "2594";

function applyPreset(name, setMode, setParameter, model, syncCallback) {
  const presetDefinitions = {
    entering: () => { setMode('oscillate'); setParameter('angle', -22); },
    leaving: () => { setMode('oscillate'); setParameter('angle', 3); },
    strong: () => setParameter('strength', 1.5),
    weak: () => setParameter('strength', 0.5),
    fast: () => { setMode('oscillate'); setParameter('angle', 25); },
    slow: () => { setMode('oscillate'); setParameter('angle', 5); },
    manyTurns: () => setParameter('turns', 500),
    fewTurns: () => setParameter('turns', 100),
    reverse: () => { model.reversePoles(); if (syncCallback) syncCallback(model.state); }
  };

  if (presetDefinitions[name]) {
    presetDefinitions[name]();
    if (syncCallback) syncCallback(model.state);
  }
}
import { initHelp } from './help.js';

// Information panels are always expanded: clicking or keying a heading does not collapse them.
document.addEventListener('click', (event) => {
  if (event.target.closest('details > summary')) event.preventDefault();
});
import { initFormulaModule } from './formula.js';
import { initDashboard } from './dashboard.js';

const PX_PROV_F15 = "c3ab";

// ---- Integration Configuration ----
const FIXED_DT = 1 / 120;
const PHYSICS_SUB_STEPS = 16;
const SUB_DT = FIXED_DT / PHYSICS_SUB_STEPS;

let lastAngleTime = performance.now();
let lastManualTheta = 0;
let manualPeak = null;
let physicsAccumulator = 0;
let workspaceContext = null;

// ---- Graph Elements ----
const emfGraph = $('#emfGraph');
const angleGraph = $('#angleGraph');

// ---- Model & Scene ----
const model = new InductionModel();

// ============================================================
//  PARAMETER LIMITS CONFIGURATION
// ============================================================
const PARAM_LIMITS = {
  angle: { min: -25, max: 25 },
  turns: { min: 10, max: 1000 },
  strength: { min: 0.1, max: 2.0 },
  damping: { min: 0.0, max: 1.0 },
  speed: { min: 0.1, max: 3.0 }
};

function recalculateEMF(dt = 0.016) {
  if (typeof model.calculateFluxAndEmf === 'function') {
    model.calculateFluxAndEmf(dt);
  } else if (typeof model.recalculateState === 'function') {
    model.recalculateState();
  } else if (typeof model.updateFluxAndEmf === 'function') {
    model.updateFluxAndEmf(dt);
  }
}

const scene = new InductionScene($('#threeViewport'), (theta, omega) => {
  const deg = Math.round((theta * 180) / Math.PI);
  const clampedDeg = clamp(deg, -25, 25);
  const clampedRad = (clampedDeg * Math.PI) / 180;

  lastAngleTime = performance.now();

  const mode = model.parameters?.mode || model.state?.parameters?.mode;

  if (mode === 'manual') {
    model.setManualAngle(clampedRad, omega);
    trackManualPeak();
  } else if (mode === 'oscillate' && !model.running) {
    model.setInitialState({ theta: clampedRad, omega: 0 });
    model.state.theta = clampedRad;
    model.state.angleDegrees = clampedDeg;
    model.state.omega = 0;
    model.state.velocity = 0;
    recalculateEMF(0.016);
  }

  if (controlsByName.angle && controlsByName.angle.input) {
    controlsByName.angle.input.value = clampedDeg;
    controlsByName.angle.output.textContent = `${clampedDeg}°`;
  }

  sync(model.state);
});

// ---- Formatting Helpers ----
function getFormattedPosition(state) {
  const mode = state?.parameters?.mode || model.parameters?.mode;
  if (mode === 'freefall') {
    return `${(state.axialPosition || 0).toFixed(2)} m`;
  }
  const deg = state.angleDegrees !== undefined ? state.angleDegrees : (state.theta ? (state.theta * 180 / Math.PI) : 0);
  return `${deg.toFixed(1)}°`;
}

function getFormattedSpeed(state) {
  const mode = state?.parameters?.mode || model.parameters?.mode;
  if (mode === 'freefall') {
    return `${Math.abs(state.velocity || 0).toFixed(2)} m/s`;
  }
  const speed = Math.abs(state.velocity !== undefined ? state.velocity : (state.omega || 0));
  return `${speed.toFixed(2)} rad/s`;
}

// ---- Peak Detection ----
function commitManualPeak() {
  const peak = manualPeak;
  manualPeak = null;
  if (!peak || Math.abs(peak.emf) < 0.005) return;

  const last = model.readings[model.readings.length - 1];
  const isSignDifferent = !last || Math.sign(last.emf) !== Math.sign(peak.emf);
  if (isSignDifferent || peak.time - last.time > 0.2) model.addReading(peak);
}

// Called on every drag/slider movement and once per frame, so a quick movement
// is not missed when the display is running slowly.
function trackManualPeak() {
  const emf = model.emf;
  if (manualPeak && emf * manualPeak.emf < 0) commitManualPeak();

  if (!manualPeak || Math.abs(emf) > Math.abs(manualPeak.emf)) manualPeak = model.sample();
  else if (Math.abs(emf) < Math.abs(manualPeak.emf) * 0.4) commitManualPeak();
}

// ============================================================
//  UPDATED setParameter: Dynamic bounds checking + state sync
// ============================================================
export function setParameter(name, value) {
  let safeValue = value;

  if (PARAM_LIMITS[name]) {
    safeValue = clamp(value, PARAM_LIMITS[name].min, PARAM_LIMITS[name].max);
  }

  model.setParameter(name, safeValue);

  if (name === 'turns') {
    scene.setCoilTurns(safeValue);
  }

  if (controlsByName[name] && controlsByName[name].input) {
    controlsByName[name].input.value = safeValue;
  }

  // Leave the box alone while the user is typing in it (see commitValue).
  const numberInput = controlsByName[name] && controlsByName[name].numberInput;
  if (numberInput && document.activeElement !== numberInput) {
    numberInput.value = safeValue;
  }

  if (controlsByName[name] && controlsByName[name].output) {
    controlsByName[name].output.textContent = controlsByName[name].format(safeValue);
  }

  const mode = model.parameters?.mode || model.state?.parameters?.mode;

  if (name === 'angle') {
    const targetRad = (safeValue * Math.PI) / 180;
    const now = performance.now();
    const dt = Math.max((now - lastAngleTime) / 1000, 0.016);

    if (!model.running && scene && typeof scene.setAngle === 'function') {
      scene.setAngle(targetRad);
    }

    if (mode === 'manual') {
      const omega = (targetRad - lastManualTheta) / dt;
      model.setManualAngle(targetRad, omega);
      trackManualPeak();
    } else if (mode === 'oscillate') {
      // While the frame is swinging, only store the angle for the next release.
      if (model.running) model.initialState = { theta: targetRad, omega: 0 };
      else model.setInitialState({ theta: targetRad, omega: 0 });
    }

    lastAngleTime = now;
    lastManualTheta = targetRad;
  } else {
    recalculateEMF(0.016);
  }

  sync(model.state);
}

// ============================================================
//  UPDATED CONTROL BINDING
// ============================================================
controls.forEach((c) => {
  if (c.input) {
    c.input.addEventListener('input', () => setParameter(c.name, Number(c.input.value)));
  }

  if (c.numberInput) {
    const limits = PARAM_LIMITS[c.name];

    // Apply a value as soon as it is in range, without rewriting what is being
    // typed: clamping "2" to 10 here would turn a typed 200 into 1000.
    c.numberInput.addEventListener('input', () => {
      const value = c.numberInput.valueAsNumber;
      if (Number.isNaN(value) || (limits && value !== clamp(value, limits.min, limits.max))) return;
      setParameter(c.name, value);
    });

    const commitValue = () => {
      const typed = c.numberInput.valueAsNumber;
      const current = model.parameters[c.name];
      let value = Number.isNaN(typed) ? current : typed;
      if (limits) value = clamp(value, limits.min, limits.max);
      if (value !== current) setParameter(c.name, value);
      c.numberInput.value = value;
    };

    c.numberInput.addEventListener('change', commitValue);
    c.numberInput.addEventListener('blur', commitValue);

    const stepper = c.numberInput.closest('.custom-stepper');
    ['up', 'down'].forEach((direction) => {
      const button = stepper && stepper.querySelector(`.step-${direction}`);
      if (!button) return;
      button.addEventListener('click', () => {
        if (c.numberInput.disabled) return;
        if (direction === 'up') c.numberInput.stepUp();
        else c.numberInput.stepDown();
        commitValue();
      });
    });
  }
});

// ============================================================
//  UPDATED setMode
// ============================================================
export function setMode(mode) {
  if (typeof model.pause === 'function') {
    model.pause();
  } else if (model.state) {
    model.running = false;
    model.state.running = false;
  }

  if (scene) {
    scene.drag = null;
    scene.isPointerDown = false;
    scene.isLongPress = false;
    if (scene.controls) scene.controls.enabled = true;
  }

  model.setMode(mode);
  manualPeak = null;
  physicsAccumulator = 0;

  if (model.state) {
    model.state.history = [];
    model.state.readings = [];
  }

  document.querySelectorAll('.mode-button').forEach((btn) => btn.classList.toggle('is-active', btn.dataset.mode === mode));

  if (controlsByName.angle && controlsByName.angle.input) {
    controlsByName.angle.input.disabled = mode === 'freefall';
  }

  const releaseBtn = elements.release || $('#releaseButton');
  const pauseBtn = elements.pause || $('#pauseButton');
  const dragHint = elements.dragHint || $('#dragHint');

  if (releaseBtn) releaseBtn.disabled = mode === 'manual';
  if (pauseBtn) pauseBtn.disabled = mode === 'manual';
  if (dragHint) dragHint.hidden = mode !== 'manual';

  if (mode === 'oscillate') {
    const currentSliderAngle = controlsByName.angle ? Number(controlsByName.angle.input.value) : 22;
    const defaultAngle = (currentSliderAngle * Math.PI) / 180;
    model.setInitialState({ theta: defaultAngle, omega: 0 });
    model.state.theta = defaultAngle;
    model.state.angleDegrees = currentSliderAngle;
    model.state.omega = 0;
    model.state.velocity = 0;
    recalculateEMF(0.016);
    if (scene && typeof scene.setAngle === 'function') {
      scene.setAngle(defaultAngle);
    }
  } else if (mode === 'manual') {
    const currentSliderAngle = controlsByName.angle ? Number(controlsByName.angle.input.value) : 0;
    const rad = (currentSliderAngle * Math.PI) / 180;
    lastManualTheta = rad;
    lastAngleTime = performance.now();
    model.setManualAngle(rad, 0);
    recalculateEMF(0.016);
    if (scene && typeof scene.setAngle === 'function') {
      scene.setAngle(rad);
    }
  }

  if (workspaceContext) workspaceContext.refreshControlState();
  sync(model.state);
}

document.querySelectorAll('.mode-button').forEach((btn) => btn.addEventListener('click', () => setMode(btn.dataset.mode)));
document.querySelectorAll('.preset-button').forEach((btn) => btn.addEventListener('click', () => applyPreset(btn.dataset.preset, setMode, setParameter, model, sync)));

// ---- Field Toggles ----
const fieldToggle = $('#magneticFieldToggle');
if (fieldToggle) {
  fieldToggle.addEventListener('change', (event) => {
    const visible = event.target.checked;
    model.setDisplay('fields', visible);
    scene.setFieldVisibility(visible);
  });
  fieldToggle.checked = true;
  model.setDisplay('fields', true);
}

const currentToggle = $('#inducedCurrentToggle');
if (currentToggle) {
  document.getElementById('coilClosedToggle')?.addEventListener('change', (event) => model.setCoilClosed(event.target.checked));
  currentToggle.addEventListener('change', (event) => model.setDisplay('current', event.target.checked));
}

// ---- Sync UI State ----
function sync(state) {
  if (!state) return;

  const mode = state.parameters?.mode || model.parameters?.mode || 'oscillate';
  const emfVal = state.emf ?? 0;
  const emfSign = emfVal >= 0 ? '+' : '';
  const formattedEmf = `${emfSign}${emfVal.toFixed(3)} V`;

  const voltmeterEl = elements.voltmeter || $('#voltmeter');
  if (voltmeterEl) {
    if ('value' in voltmeterEl && voltmeterEl.tagName === 'INPUT') voltmeterEl.value = formattedEmf;
    voltmeterEl.textContent = formattedEmf;
  }

  const voltmeterHUD = $('.voltmeter-hud') || $('.voltmeter-readout');
  if (voltmeterHUD) voltmeterHUD.textContent = formattedEmf;

  const angleEl = elements.angle || $('#angleValue') || $('#angle') || $('#angleDegrees');
  if (angleEl) {
    angleEl.textContent = mode === 'freefall' ? '—' : `${(state.angleDegrees ?? 0).toFixed(1)}°`;
  }

  const velValEl = elements.velocity || $('#velocityValue') || $('#velocity') || $('#angularVelocityValue');
  const velLabelEl = elements.velocityLabel || $('#velocityLabel') || $('#angularVelocityLabel');

  if (velLabelEl) {
    const labelText = mode === 'freefall' ? 'Fall speed ' : 'Velocity ';
    if (velValEl && velLabelEl.contains(velValEl)) {
      if (velLabelEl.childNodes.length > 0 && velLabelEl.childNodes[0].nodeType === Node.TEXT_NODE) {
        velLabelEl.childNodes[0].nodeValue = labelText;
      }
    } else if (!velValEl) {
      velLabelEl.textContent = labelText.trim();
    }
  }

  const activeVelVal = elements.velocity || $('#velocityValue') || $('#velocity') || $('#angularVelocityValue');
  if (activeVelVal) {
    const rawVel = state.velocity ?? state.omega ?? 0;
    activeVelVal.textContent = mode === 'freefall' 
      ? `${Math.abs(rawVel).toFixed(3)} m/s` 
      : `${rawVel.toFixed(3)} rad/s`;
  }

  const fluxEl = elements.flux || $('#fluxValue') || $('#flux');
  if (fluxEl) {
    fluxEl.textContent = `${(state.fluxMilliWebers ?? 0).toFixed(3)} mWb`;
  }

  const emfEl = elements.emf || $('#emfValue') || $('#emf');
  if (emfEl) {
    if ('value' in emfEl && emfEl.tagName === 'INPUT') emfEl.value = formattedEmf;
    emfEl.textContent = formattedEmf;
  }

  const fieldEl = elements.field || $('#fieldValue') || $('#field');
  if (fieldEl) {
    fieldEl.textContent = `${(state.fieldMilliTesla ?? 0).toFixed(1)} mT`;
  }

  const currentEl = elements.current || $('#currentValue') || $('#current');
  if (currentEl) {
    const currVal = state.currentMilliAmps ?? 0;
    currentEl.textContent = `${currVal >= 0 ? '+' : ''}${currVal.toFixed(4)} mA`;
  }

  const countEl = elements.count || $('#countValue') || $('#count') || $('#oscillations');
  if (countEl) {
    countEl.textContent = mode === 'freefall' ? '—' : (state.oscillations ?? 0);
  }

  const motionEl = elements.motion || $('#motionValue') || $('#motion');
  if (motionEl) {
    const rawVel = state.velocity ?? state.omega ?? 0;
    motionEl.textContent = !state.running && mode !== 'manual' 
      ? 'Stationary' 
      : mode === 'freefall' 
      ? 'Falling' 
      : rawVel > 0 
      ? 'Toward +x' 
      : rawVel < 0 
      ? 'Toward −x' 
      : 'Stationary';
  }

  const statusEl = elements.status || $('#experimentStatus') || $('#status');
  if (statusEl) {
    statusEl.textContent = state.complete 
      ? 'Experiment complete' 
      : state.running 
      ? mode === 'freefall' ? 'Freefall in progress' : 'Oscillating' 
      : mode === 'manual' ? 'Manual positioning' : 'Ready to release';
  }

  const dotEl = elements.dot || $('#statusDot');
  if (dotEl) {
    dotEl.className = `status-dot ${state.running ? 'running' : state.time > 0 ? 'paused' : ''}`;
  }

  const pauseBtn = elements.pause || $('#pauseButton');
  const isPaused = !state.running && !state.complete && state.time > 0 && mode !== 'manual';
  if (pauseBtn) pauseBtn.textContent = isPaused ? 'Resume' : 'Pause';

  const heatEl = elements.heat || $('#heatValue') || $('#heat') || $('#electricalEnergy');
  if (heatEl) {
    heatEl.textContent = `${((state.electricalEnergy || 0) * 1000).toFixed(4)} mJ`;
  }

  const heatFillEl = elements.heatFill || $('#heatFill');
  if (heatFillEl) {
    heatFillEl.style.width = `${Math.min((state.electricalEnergy || 0) * 700000, 100)}%`;
  }

  const obsTextEl = elements.observation || $('#observationText');
  if (obsTextEl) {
    obsTextEl.textContent = observation(state);
  }

  const readingsTableTarget = elements.readings || $('#emfReadings') || $('#readingsTable');
  if (readingsTableTarget) {
    const readings = state.readings || [];
    const fallbackMessage = mode === 'manual'
      ? 'Drag magnet back and forth in manual mode to record EMF peaks.'
      : 'Release the frame to record readings.';

    if (readings.length === 0) {
      readingsTableTarget.innerHTML = `<tr><td colspan="5" style="text-align: center; color: #777; padding: 12px;">${fallbackMessage}</td></tr>`;
    } else {
      let maxEmf = -Infinity;
      let minEmf = Infinity;
      readings.forEach((r) => {
        if (r.emf > maxEmf) maxEmf = r.emf;
        if (r.emf < minEmf) minEmf = r.emf;
      });

      readingsTableTarget.innerHTML = readings.map((reading) => {
        let badge = '';
        if (readings.length > 1) {
          if (reading.emf === maxEmf) badge = ' <b style="color: #0d9488;">[MAX]</b>';
          else if (reading.emf === minEmf) badge = ' <b style="color: #e11d48;">[MIN]</b>';
        }

        const formattedPos = getFormattedPosition(reading);
        const formattedSpeed = getFormattedSpeed(reading);

        return `<tr>
          <td>${reading.number}</td>
          <td>${reading.time.toFixed(2)} s</td>
          <td>${formattedPos}</td>
          <td>${formattedSpeed}</td>
          <td class="${reading.emf > 0 ? 'positive-reading' : 'negative-reading'}">
            ${reading.emf >= 0 ? '+' : ''}${reading.emf.toFixed(3)} V${badge}
          </td>
        </tr>`;
      }).join('');
    }
  }

  scene.update(state);

  if (!state.history) state.history = [];

  if (emfGraph.getClientRects().length) drawGraph(emfGraph, '#168983', state.history, (point) => point?.emf ?? 0, -0.8, 0.8);
  if (angleGraph.getClientRects().length) drawGraph(angleGraph, '#b36d24', state.history, (point) => point?.angle ?? 0, -25, 25);

  if (workspaceContext && typeof updateContextualSidebar === 'function') {
    updateContextualSidebar(workspaceContext.getWorkspaceMode(), model);
  }
}

// ---- Control Actions ----
function release() { model.release(); sync(model.state); }
function toggle() { model.running ? model.pause() : model.release(); sync(model.state); }

function reset() {
  if (typeof model.pause === 'function') model.pause();
  model.reset();
  manualPeak = null;
  physicsAccumulator = 0;
  if (scene) {
    scene.drag = null;
    if (scene.controls) scene.controls.enabled = true;
  }
  if (model.state) {
    model.state.history = [];
    model.state.readings = [];
  }
  sync(model.state);
}

const releaseBtn = elements.release || $('#releaseButton');
const pauseBtn = elements.pause || $('#pauseButton');
const resetBtn = elements.reset || $('#resetButton');

if (releaseBtn) releaseBtn.addEventListener('click', release);
if (pauseBtn) pauseBtn.addEventListener('click', toggle);
if (resetBtn) resetBtn.addEventListener('click', reset);

// ---- Module Initialization ----
workspaceContext = initWorkspace(model, scene, sync, emfGraph, angleGraph);
initFullscreen();
initDragDrop();
initHelp();
initFormulaModule();
initGraphsModule(emfGraph, angleGraph);

// ---- Dashboard Initialization ----
const dashboard = initDashboard({
  onSelectSection(workspaceId) {
    // Delegate to the workspace system to show the correct section
    if (workspaceContext) {
      // We need to call selectWorkspace which is internal to initWorkspace.
      // Trigger the sidebar link click to reuse existing logic.
      const link = document.querySelector(`.workspace-link[data-workspace="${workspaceId}"]`);
      if (link) link.click();

      workspaceContext.updateWorkspaceVisibility(workspaceId);
      workspaceContext.refreshControlState();
    }
    // Resize scene since layout changed
    requestAnimationFrame(() => { scene.resize(); sync(model.state); });
  },
  onReturnHome() {
    if (workspaceContext?.getWorkspaceMode() === 'simulation') scene.resetView();
  }
});

if (typeof window.ResizeObserver !== 'undefined') {
  const resizeObserver = new ResizeObserver(() => {
    if (model && model.state) {
      sync(model.state);
    }
  });
  if (emfGraph) resizeObserver.observe(emfGraph.parentElement || emfGraph);
  if (angleGraph) resizeObserver.observe(angleGraph.parentElement || angleGraph);
}

// ---- Main Loop ----
window.addEventListener('resize', () => { scene.resize(); sync(model.state); });
let last = performance.now();
let lastUiUpdate = 0;

function animate(now) {
  let dt = Math.min((now - last) / 1000, 0.1);
  last = now;

  const mode = model.parameters?.mode || model.state?.parameters?.mode;

  if (mode === 'manual') {
    model.time = (model.time || 0) + dt;
    if (model.state) model.state.time = model.time;

    const isUserDragging = (now - lastAngleTime <= 150);
    if (!isUserDragging) {
      model.setManualAngle(model.state.theta, 0);
      recalculateEMF(dt);
    }
    model.electricalEnergy += (model.emf ** 2 / model.circuitResistance) * dt;
    trackManualPeak();
  } else if (model.running) {
    physicsAccumulator += dt;
    while (physicsAccumulator >= FIXED_DT) {
      for (let s = 0; s < PHYSICS_SUB_STEPS; s++) {
        model.update(SUB_DT);
      }
      physicsAccumulator -= FIXED_DT;
    }
  }

  if (now - lastUiUpdate >= 50) {
    sync(model.state);
    if (workspaceContext) workspaceContext.refreshControlState();
    lastUiUpdate = now;
  } else {
    scene.update(model.state);
  }
  requestAnimationFrame(animate);
}

// ---- Boot up ----
setMode('oscillate');
if (workspaceContext) {
  workspaceContext.updateWorkspaceVisibility('simulation');
  workspaceContext.refreshControlState();
}
sync(model.state);
requestAnimationFrame(animate);
export function getSimulationDiagnostics() {
  return { camera: scene.camera.position.toArray(), target: scene.controls.target.toArray(),
    running: model.running, time: model.state.time, theta: model.state.theta };
}
