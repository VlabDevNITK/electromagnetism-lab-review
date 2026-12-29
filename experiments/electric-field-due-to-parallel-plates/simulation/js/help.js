// help.js — procedure and operating guide

import { $, tex } from './utils.js';

const TOPICS = [
  { title: 'Procedure', heading: 'Simulation Procedure', subtitle: 'Follow these steps in order', steps: [
    ['Start the supply', 'Open the Simulation section. The supply is on at 3.0 kV and the foil hangs in the middle of the gap.'],
    ['Look around', 'Drag empty space to turn the view and use the mouse wheel to zoom. Keep <strong>Electric field lines</strong> ticked to see the direction of the field.'],
    ['Charge the foil', 'Drag the foil until it touches the positive plate, then release it near the middle. It is now positively charged.'],
    ['Read the values', 'Read the field, charge, force and deflection under <strong>Readings at the Foil</strong>.'],
    ['Record', 'When the foil is at rest, press <strong>Record Reading</strong>.'],
    ['Change the voltage', 'Increase the voltage, record again and compare the field and the deflection.'],
    ['Change the separation', 'Change d at the same voltage and record again.'],
    ['Reverse the wiring', 'Press <strong>Reverse Wiring</strong> and watch the field and the force reverse.'],
    ['Go outside the plates', 'Move the foil outside the gap, then farther away, and record at each place.'],
    ['Rotate the foil', 'Set Rotation to 0°, 45° and 90° and compare the deflection.'],
    ['Fixed charge', 'Choose <strong>Fixed charge</strong>, change the plate area A and note how the field changes.'],
    ['Change the material', 'Choose another plate metal at the same V and d and compare the field.'],
    ['Observation', 'Open the Observation section and study the table.'],
    ['Calculation', 'Open Calculation to work out E, F and θ from your values.'],
    ['Results', 'Open Results to read the conclusions.']
  ], tip: 'Press Discharge Foil before charging the foil again from the other plate.' },

  { title: 'Supply and Voltmeter', subtitle: 'The buttons on the supply and in the right panel', steps: [
    ['Switch on and off', 'The <strong>ON</strong> button on the supply switches the voltage. The voltmeter shows it in kilovolts.'],
    ['Set the voltage', '<strong>V −</strong> and <strong>V +</strong> change it by 0.5 kV per press, up to 30 kV. Hold a button to keep changing it. The Voltage slider does the same.'],
    ['Reverse the leads', '<strong>SWAP</strong> on the supply, or <strong>Reverse Wiring</strong>, interchanges the two leads. The plates change sign and the field reverses.']
  ], tip: 'With Fixed charge the leads are unplugged, so the voltage controls do not act on the plates.' },

  { title: 'Moving and Rotating the Foil', subtitle: 'Drag it, or use the handles and sliders', steps: [
    ['Drag', 'Drag the foil or its rod to move it. The rod is lifted over a plate when the plate is in the way.'],
    ['Rotate', 'With the handle set to <strong>Rotate</strong>, drag the green ring to turn the foil. The Rotation slider gives exact angles.'],
    ['Move along one direction', 'With the handle set to <strong>Move</strong>, drag an arrow.'],
    ['Labels', 'Tick <strong>Labels</strong> under Show to name the force arrows and the separation d.']
  ], tip: 'The view returns to the default each time you open the Simulation section.' },

  { title: 'Charging the Foil', subtitle: 'By contact or with the slider', steps: [
    ['Contact', 'Move the foil until it touches a plate. It takes charge of the same sign as that plate and is pushed away.'],
    ['Slider', 'The Foil charge q slider gives the foil a known charge without contact.'],
    ['Discharge', '<strong>Discharge Foil</strong> makes the foil neutral again.'],
    ['Bouncing', 'At a high voltage the foil may swing across, touch the other plate, change its sign and keep bouncing.']
  ], tip: 'At a high voltage even a neutral foil near an edge can be pulled in, because the field there is not uniform.' },

  { title: 'Field and Plate Area', subtitle: 'What changes the field', steps: [
    ['Field lines', 'Field lines start on the positive plate and end on the negative plate. A line fades where the field is weak.'],
    ['Distance', 'Keep a fixed charge on the foil and move it from the middle to the outside. The field, force and deflection fall.'],
    ['Fixed voltage', `The supply holds V. A larger area draws more charge, but the central field ${'$E = V/d$'} stays almost the same.`],
    ['Fixed charge', `Q cannot change. A larger area spreads it out, so ${'$E = Q/(\\varepsilon_0 A)$'} falls.`]
  ], tip: 'E = V/d is accurate only while the gap d is small compared with the side of the plate.' },

  { title: 'Fixed Voltage and Fixed Charge', subtitle: 'What the supply holds constant', steps: [
    ['Fixed voltage', 'The plates stay joined to the supply, so V is held constant. The supply adds or removes charge whenever the capacity of the plates changes.'],
    ['Fixed charge', 'The leads are unplugged. The charge Q that was on the plates stays there, because it has nowhere to go. V now changes instead. The Voltage slider and Reverse Wiring are switched off.'],
    ['Change the separation d', 'Fixed voltage: a larger d gives a weaker field, $E = V/d$. Fixed charge: a larger d raises V. For very large plates E would not change, but these plates are small, so the field still falls somewhat.'],
    ['Change the area A', 'Fixed voltage: the central field stays almost the same and Q grows. Fixed charge: the same Q spreads over more area, so E and V fall.'],
    ['Change the permittivity', 'Raise $\\varepsilon_r$. Fixed voltage: E stays the same and Q grows. Fixed charge: E and V fall by the factor $\\varepsilon_r$.'],
    ['Try it', 'Set 3.0 kV, choose <strong>Fixed charge</strong>, then change d or A. Watch the voltage in the note below the two buttons.']
  ], tip: 'Set the voltage and keep the supply on before choosing Fixed charge. If the supply is off, the plates are left with no charge.' },

  { title: 'Plate Material', subtitle: 'Why the readings stay the same', steps: [
    ['Choose a metal', 'Select Aluminium, Copper, Iron or Silver under Plate Variables.'],
    ['Compare', 'The field, the plate charge and the force on the foil do not change. Only the look of the plates changes.'],
    ['Reason', 'Every metal is a conductor. Its free charges settle until the whole plate is at one potential, so the field outside depends on V or Q, d, A and the shape of the plates, not on the metal.']
  ], tip: 'Conductivity decides only how quickly the charges settle, which is far too fast to see.' },

  { title: 'Recording and Calculating', subtitle: 'From the foil to the field', steps: [
    ['Record', 'Press <strong>Record Reading</strong> after the foil has come to rest. The row appears in the Observation section.'],
    ['Calculate', 'Open Calculation to follow the steps with the live values, or type your own readings.']
  ], tip: 'Change one variable at a time, so that you know what caused the change.' }
];

const math = (text) => text.replace(/\$([^$]+)\$/g, (_, latex) => tex(latex));

export function initHelp() {
  const overlay = $('helpOverlay'), list = $('faqQuestionList'), openButton = $('helpButton');
  list.innerHTML = TOPICS.map((t, i) => `<li class="faq-q-item" data-topic="${i}" tabindex="0" role="button"><span class="q-number">${i + 1}</span><span class="q-title">${t.title}</span></li>`).join('');
  const show = (i) => {
    list.querySelectorAll('li').forEach((item, k) => item.classList.toggle('is-active', k === i));
    const t = TOPICS[i];
    $('faqProcedureContent').innerHTML = `
      <div class="faq-content-header"><h3>${t.heading ?? t.title}</h3><p class="faq-content-subtitle">${t.subtitle}</p></div>
      <div class="faq-steps-list">${t.steps.map(([title, desc], k) => `
        <div class="faq-step-card"><div class="step-badge">${k + 1}</div><div class="step-body"><h4 class="step-title">${title}</h4><p class="step-desc">${math(desc)}</p></div></div>`).join('')}
      </div>
      <div class="faq-callout-tip"><strong>Pro Tip:</strong> ${t.tip}</div>`;
    overlay.querySelector('.faq-procedure-viewport').scrollTop = 0;
  };
  const pick = (e) => {
    const item = e.target.closest('.faq-q-item');
    if (item) show(Number(item.dataset.topic));
  };
  const close = () => { overlay.hidden = true; openButton.focus(); };
  list.addEventListener('click', pick);
  list.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(e); } });
  openButton.addEventListener('click', () => { overlay.hidden = false; show(0); $('closeHelpButton').focus(); });
  $('closeHelpButton').addEventListener('click', close);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !overlay.hidden) close(); });
}
