// app.js — connects the experiment, the 3D scene and the page

import { Experiment, V_MAX } from './physics.js';
import { LabScene } from './scene.js';
import { UI } from './ui.js';
import { ReadingsTable } from './observation.js';
import { Calculation, initFormula } from './reference.js';
import { initDashboard } from './dashboard.js';
import { initHelp } from './help.js';
import { $, clamp } from './utils.js';

const exp = new Experiment();
let ui;

const actions = {
  /** Buttons on the supply and their copies in the right panel. */
  button(name) {
    if (name === 'power') exp.powerOn = !exp.powerOn;
    if (name === 'swap' && exp.connected) exp.wiring = -exp.wiring;
    if (name === 'up' || name === 'down') {
      const V = exp.supplyVoltage + (name === 'up' ? 500 : -500);
      exp.supplyVoltage = clamp(Math.round(V / 100) * 100, 0, V_MAX);
    }
    ui.sync();
  },
  moved() { ui?.sync(); },
  rotated(angle) { exp.setYaw(angle); ui.sync(); },
  record() { table.record(); $('recordButton').textContent = `Recorded (${table.rows.length})`; setTimeout(() => { $('recordButton').textContent = 'Record Reading'; }, 1200); },
  reset() { exp.reset(); touches.length = 0; scene?.resetView(); ui.sync(); }
};

let scene = null;
try {
  scene = new LabScene(exp, actions);
} catch (error) {
  console.error(error);
  $('threeViewport').innerHTML = '<p class="webgl-message">The 3D view needs WebGL. Please turn on hardware acceleration in the browser and reload the page.</p>';
}

const table = new ReadingsTable(exp);
const calculation = new Calculation(exp);
ui = new UI(exp, scene, actions, calculation);
initDashboard((section) => ui.open(section));
initFormula();
initHelp();
ui.showDashboard();

// The foil counts as bouncing when it has touched both plates several times in the last moments.
const touches = [];
let lastContacts = 0;
function watchBounce(time) {
  if (exp.contacts < lastContacts) lastContacts = 0;
  if (exp.contacts > lastContacts) touches.push({ time, side: Math.sign(exp.contactSide) });
  lastContacts = exp.contacts;
  while (touches.length && time - touches[0].time > 2) touches.shift();
  exp.bouncing = touches.filter((t) => t.side < 0).length > 1 && touches.filter((t) => t.side > 0).length > 1;
}

let last = performance.now(), sinceSync = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.04, (now - last) / 1000);
  last = now;
  exp.step(dt);
  watchBounce(now / 1000);
  sinceSync += dt;
  if (sinceSync > 0.1) { sinceSync = 0; ui.sync(); }
  if (scene && (!ui.section || ui.section === 'simulation')) scene.render(dt, !ui.section);
}
requestAnimationFrame(frame);

export { exp, scene, ui };
