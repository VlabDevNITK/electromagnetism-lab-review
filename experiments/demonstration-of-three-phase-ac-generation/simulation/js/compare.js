/* ==========================================================================
   compare.js — shows with two indicator bulbs why more phases are better.
   "Total light"  : the power of all lamps added together at each instant.
   "Neutral wire" : a bulb lit by the current in the common return (i1+i2+i3).
   ========================================================================== */
(function () {
  'use strict';
  const runtime = window.ACGeneratorRuntime, P = runtime.PHYSICS, S = runtime.state;
  const host = document.getElementById('phaseCompare');
  if (!host) return;
  const bulb = (id, label) => '<div><svg viewBox="-30 -80 60 76" aria-hidden="true"><circle id="' + id + 'Halo" cy="-45" r="29" fill="#ffe27a" opacity="0"/>' +
    '<path d="M-10,-22 C-10,-30 -20,-35 -20,-48 A20,20 0 0 1 20,-48 C20,-35 10,-30 10,-22 Z" fill="#e8eef6" stroke="#94a3b8"/>' +
    '<path id="' + id + 'Glow" d="M-10,-22 C-10,-30 -20,-35 -20,-48 A20,20 0 0 1 20,-48 C20,-35 10,-30 10,-22 Z" fill="#ffc21a" opacity="0"/>' +
    '<rect x="-10" y="-22" width="20" height="16" fill="#94a3b8"/></svg>' + label + '</div>';
  host.innerHTML = '<div class="phase-compare">' + bulb('cmpTotal', 'Total light of all lamps') + bulb('cmpNeutral', 'Lamp in neutral wire') + '</div>' +
    '<table class="phase-facts"><tbody id="cmpFacts"></tbody></table><p class="phase-note" id="cmpNote"></p>';
  const FACTS = {
    1: [['Lamps supplied', '1'], ['Power flicker', '100 %'], ['Neutral current', '1.00 × I'], ['Wires needed', '2'], ['Power per wire', '0.50 P'],
      'The total power falls to zero twice in every cycle, so the light pulses.'],
    2: [['Lamps supplied', '2'], ['Power flicker', '0 %'], ['Neutral current', '1.41 × I'], ['Wires needed', '3'], ['Power per wire', '0.67 P'],
      'Better than 1-phase: the two pulses fill each other’s gaps, so total power is steady. But the neutral wire must carry 1.41 times a line current.'],
    3: [['Lamps supplied', '3'], ['Power flicker', '0 %'], ['Neutral current', '0'], ['Wires needed', '3 (balanced load)'], ['Power per wire', '1.00 P'],
      'Better than 2-phase: total power is steady and the three currents cancel, so the neutral lamp stays dark and the neutral wire can be left out. Each wire delivers more power.']
  };
  const set = (id, level) => {
    const t = Math.max(0, Math.min(1, level));
    document.getElementById(id + 'Glow').setAttribute('opacity', t.toFixed(3));
    document.getElementById(id + 'Halo').setAttribute('opacity', (t * 0.55).toFixed(3));
  };
  let shown = 0;
  function tick() {
    const mode = P.phaseMode;
    if (mode !== shown) {
      shown = mode;
      const f = FACTS[mode];
      document.getElementById('cmpFacts').innerHTML = f.slice(0, 5).map((r) => '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td></tr>').join('');
      }
    document.getElementById('cmpNote').textContent = P.directConnect ? 'The bulbs are removed (Direct connect). Untick it to compare the light.' : FACTS[mode][5];
    // Same filament response as the lamps in the scene (about 30 ms).
    const w2 = 4 * Math.PI * (P.rpm / 60), tau = 0.03;
    const gain = 1 / Math.sqrt(1 + (w2 * tau) ** 2), lag = Math.atan(w2 * tau);
    const heat = P.directConnect ? 0 : Math.min(1, P.tempNorm);
    const off = runtime.phaseOffsets(mode).slice(0, mode);
    const pulse = (angle) => 1 - gain * Math.cos(2 * angle - lag);
    const total = off.reduce((sum, o) => sum + pulse(runtime.theta + o), 0) / 3;
    // Neutral current = sum of the phase currents: a sine of this amplitude and phase.
    const x = off.reduce((sum, o) => sum + Math.cos(o), 0), y = off.reduce((sum, o) => sum + Math.sin(o), 0);
    const amp = Math.hypot(x, y);
    const neutral = amp < 1e-6 ? 0 : amp * amp * pulse(runtime.theta + Math.atan2(y, x));
    set('cmpTotal', heat * total * 0.85);
    set('cmpNeutral', heat * neutral * 0.85);
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
})();
