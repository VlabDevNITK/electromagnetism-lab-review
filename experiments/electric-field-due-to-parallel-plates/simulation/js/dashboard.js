// dashboard.js — first screen: one preview card per section

import { $, renderTex } from './utils.js';

const CARDS = [
  ['diagram', 'Diagram', '<img class="dash-diagram-img" src="images/Parallel-Plate Diagram.png" alt="" />'],
  ['formula', 'Formula', '<div id="dashFormula" class="dash-formula-primary"></div>'],
  ['simulation', 'Simulation', '<div id="dashSim" class="dash-sim-bg"></div>'],
  ['observation', 'Observation', `<div class="dash-obs-bg"><table class="dash-obs-table"><thead><tr><th>V (kV)</th><th>d (cm)</th><th>V/d (kV/m)</th></tr></thead>
    <tbody><tr><td>2.00</td><td>10.0</td><td>20.0</td></tr><tr><td>3.00</td><td>10.0</td><td>30.0</td></tr><tr><td>3.00</td><td>15.0</td><td>20.0</td></tr></tbody></table></div>`],
  ['calculation', 'Calculation', `<div class="dash-calc-bg"><div class="dash-calc-step"><b>Step 1: Field</b>E = V / d<span>= 3000 V / 0.1 m = 30 kV/m</span></div>
    <div class="dash-calc-step"><b>Step 2: Force</b>F = q E<span>= 0.6 nC × 30 kV/m = 18 µN</span></div></div>`],
  ['results', 'Results', `<div class="dash-results-bg"><div class="dash-result-pill">Between plates<b>E = V/d</b></div><div class="dash-result-pill">Direction<b>+ to −</b></div>
    <div class="dash-result-pill">Force on foil<b>F = qE</b></div><div class="dash-result-pill">Outside<b>E fades</b></div></div>`]
];

export function initDashboard(open) {
  $('dashboardView').innerHTML = `<div class="dashboard-cards-grid">${CARDS.map(([id, title, preview]) => `
    <div class="dash-preview-card" data-section="${id}" tabindex="0" role="button" aria-label="Open ${title}">
      <div class="dash-preview-area">
        <div class="dash-preview-content">${preview}</div>
        <div class="dash-preview-badge"><img src="images/${id}.svg" alt="" /></div>
      </div>
      <div class="dash-card-label">${title}</div>
    </div>`).join('')}</div>`;
  renderTex($('dashFormula'), 'E = \\frac{V}{d} = \\frac{Q}{\\varepsilon_0 A}');
  document.querySelectorAll('.dash-preview-card').forEach((card) => {
    card.addEventListener('click', () => open(card.dataset.section));
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(card.dataset.section); }
    });
  });
}
