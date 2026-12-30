import { $ } from './utils.js';

export function initHelp() {
  const helpOverlay = $('#helpOverlay');
  const helpPopover = $('#helpPopover');
  const helpButton = $('#helpButton');
  const closeHelpButton = $('#closeHelpButton');
  const questionList = $('#faqQuestionList');
  const procedureContent = $('#faqProcedureContent');

  const procedureData = {
    load: { title: 'Why is a Load Used?', subtitle: 'The 10 Ω resistor and switch across the coil', steps: [{"title":"An emf alone does not damp the magnet","desc":"A changing flux induces an emf in the coil even when the circuit is open. A current flows only when the circuit is complete. A voltmeter has a very high resistance, so with the voltmeter alone almost no current flows."},{"title":"What the load does","desc":"The 10 Ω resistor completes the circuit across the coil, so the induced emf drives a current $I = \\varepsilon / (R_{coil} + 10\\,\\Omega)$."},{"title":"Lenz’s Law becomes visible","desc":"This current produces its own magnetic field, which opposes the motion of the magnet. The swing therefore dies away much faster."},{"title":"Where the energy goes","desc":"The mechanical energy of the frame is converted into electrical energy and then into heat, $P = I^2R$, in the coil and the load. The lamp on the load box glows while current flows."},{"title":"Compare for yourself","desc":"Release the frame with the switch closed, then reset, open the switch and release from the same angle. The emf is still induced, but the amplitude falls much more slowly, mainly because of the Damping Factor (friction and air)."}], tip: 'The readings show the induced emf of the coil. With the switch closed, part of it drops across the coil’s own resistance, so a voltmeter across the load would read less: $V = \\varepsilon \\times 10/(R_{coil}+10)$.' },
    procedure: { title: 'Simulation Procedure', subtitle: 'Follow these steps in order', steps: [{"title":"Set up","desc":"Open the Simulation section. The semicircular frame with the magnet is mounted on the stand with the coil at its centre. Select <strong>Oscillate</strong> mode."},{"title":"Give it an angle","desc":"Set the <strong>Initial Angle</strong> under Variables. Set Coil Turns, Magnet Strength and Damping."},{"title":"Close the circuit","desc":"Keep the switch on the 10 Ω load closed (click it, or tick <strong>Coil circuit closed</strong>), then click <strong>Release</strong>."},{"title":"Observe","desc":"As the magnet moves towards the coil the flux increases and an emf is induced. As it moves away the emf reverses, giving an opposite peak."},{"title":"Record","desc":"Open <strong>Observation</strong> for the alternating peaks and <strong>Graph</strong> for emf and angle against time."},{"title":"Lenz’s Law","desc":"The induced current opposes the motion, so the amplitude falls. Open the switch and release again: the oscillations die out much more slowly."},{"title":"Faraday’s Law","desc":"Change one quantity at a time (angle, turns, magnet strength) and compare the peak emf."},{"title":"Direction","desc":"Click <strong>Reverse Poles</strong> and note that the sign of the emf reverses."},{"title":"Manual mode","desc":"Drag the frame slowly, then quickly. Faster motion gives a larger emf; a magnet at rest gives none."}], tip: 'The emf is zero when the magnet is exactly at the centre, and largest just on either side of it.' },
    voltmeter: {
      title: "How to Use the Voltmeter & Controls",
      subtitle: "Measuring induced Electromotive Force (EMF) and reading signal polarity",
      steps: [
        { 
          title: "Purpose of the Voltmeter", 
          desc: "The voltmeter measures the instantaneous <strong>induced Electromotive Force (EMF, $\\varepsilon$)</strong> generated across the coil when magnetic flux changes over time according to Faraday's Law." 
        },
        { 
          title: "Power Switch (Right Side)", 
          desc: "Click the toggle switch on the <strong>right side panel</strong> of the 3D Voltmeter to turn the device ON or OFF. Red indicates the meter is active; Green indicates it is powered off." 
        },
        { 
          title: "Display Mode Switch (Top Panel)", 
          desc: "Click the mode buttons located on the <strong>top panel</strong> of the voltmeter to toggle between <strong>Digital</strong> numeric readout and <strong>Analog</strong> needle deflection mode." 
        },
        { 
          title: "Understanding Signal Polarity (+ / −)", 
          desc: "The sign of the EMF shows the direction of the induced current. It is opposite while the magnet approaches the coil (flux increasing) and while it leaves (flux decreasing), as <strong>Lenz's Law</strong> requires. Reversing the poles or the direction of motion flips the sign." 
        }
      ],
      tip: "A stationary magnet produces 0 V regardless of field strength because induced voltage strictly requires a changing magnetic flux ($\\frac{d\\Phi}{dt} \\neq 0$)."
    },
    simulation: {
      title: "How the Simulation Section Works",
      subtitle: "Operating Modes and Step-by-Step Experimental Procedure",
      steps: [
        { 
          title: "Operating Modes", 
          desc: "• <strong>Oscillate Mode (Pendulum):</strong> Simulates a bar magnet swinging on a rigid pendulum frame through the coil under gravity and electromagnetic resistance.<br>• <strong>Manual Drag Mode:</strong> Enables interactive manual positioning of the magnet frame to observe real-time rate of magnetic flux change ($\\frac{d\\Phi}{dt}$) and instantaneous EMF ($\\varepsilon$)." 
        },
        { 
          title: "Phase A: Investigating Faraday's Law", 
          desc: "• <strong>Initial Setup:</strong> Set mode to Oscillate Mode.<br>• <strong>Coil Turns ($N$):</strong> Set initial angle $\\theta = 22^\\circ$. Compare peak voltage for $N = 100, 250,$ and $500$ to verify $\\varepsilon \\propto N$.<br>• <strong>Entrance Velocity ($\\frac{d\\Phi}{dt}$):</strong> With $N = 250$, test release angles $10^\\circ$, $15^\\circ$, and $25^\\circ$ to observe how higher velocity increases peak voltage." 
        },
        { 
          title: "Phase B: Verifying Lenz's Law & Direction", 
          desc: "• <strong>Polarity Inversion:</strong> Run oscillation with default polarity ($+1$) and observe $+/-$ deflection sequence. Click <strong>Reverse Poles</strong> ($-1$) to confirm the signal direction flips.<br>• <strong>Electromagnetic Damping:</strong> Release with the coil circuit closed and then open to see the damping caused by the induced current. The Damping Factor represents only friction and air resistance." 
        },
        { 
          title: "Phase C: Manual Rate-of-Flux Exploration", 
          desc: "• Switch to <strong>Manual Drag Mode</strong>. Drag the magnet through the coil slowly, then quickly; note how faster speed yields higher peak EMF.<br>• Hold the magnet stationary inside the coil to verify that $\\varepsilon = 0$ when there is no relative motion ($\\frac{d\\Phi}{dt} = 0$)." 
        }
      ],
      tip: "The EMF peaks as a pole of the magnet enters or leaves the coil, where the flux changes fastest. At the exact center the flux is at its maximum, so the EMF passes through zero and changes sign."
    },
    graph: {
      title: "How the Graph Section Works",
      subtitle: "Analyzing live Oscillograms and real-time parameter variations",
      steps: [
        { 
          title: "Real-Time 5.0s Trailing Window", 
          desc: "The graph renders continuous live oscillograms using a 5-second sliding time window, plotting instantaneous <strong>Induced EMF ($\\varepsilon$)</strong> and <strong>Displacement ($\\theta$)</strong> as the experiment runs." 
        },
        { 
          title: "Dynamic Control Tweaking (Oscillate Mode)", 
          desc: "You can adjust controls like <strong>Coil Turns ($N$)</strong>, <strong>Magnet Strength ($B$)</strong>, or <strong>Damping</strong> on the fly while the magnet is in motion. The graph instantly reflects these changes—increasing turns or field strength will immediately boost waveform amplitude, while raising damping accelerates peak decay." 
        },
        { 
          title: "Manual Drag Mode Graphing", 
          desc: "In Manual Drag Mode, the live graph responds directly to interactive hand dragging. Rapid drag movements generate steep voltage spikes ($\\pm \\varepsilon$), slow drags create low-amplitude waves, and holding the magnet stationary produces a flat line at zero voltage ($\\varepsilon = 0\\text{ V}$)." 
        },
        { 
          title: "Dual Oscillogram Tracking", 
          desc: "• <strong>Induced EMF vs Time ($\\varepsilon(t)$):</strong> Displays alternating voltage peaks and signal direction (+ / −) demonstrating Lenz's Law.<br>• <strong>Displacement vs Time ($\\theta(t)$):</strong> Tracks angular position in degrees over time." 
        }
      ],
      tip: "The EMF crosses zero at $\\theta = 0^\\circ$, where the flux is at its maximum. Its two opposite peaks lie just on either side, where the rate of flux change ($\\frac{d\\Phi}{dt}$) is greatest."
    },
    observation: {
      title: "How Observation Data is Collected & Logged",
      subtitle: "Automatic peak detection, data logging, and real-time graph plotting",
      steps: [
        { 
          title: "8 Primary Physical Parameters Tracked", 
          desc: "The simulation continuously updates these parameters during motion:<br>• <strong>Time ($t$):</strong> Simulation elapsed time in seconds.<br>• <strong>Displacement ($\\theta$):</strong> Angular position in degrees ($^\\circ$).<br>• <strong>Speed ($\\omega$):</strong> Angular velocity ($\\text{rad/s}$).<br>• <strong>Induced EMF ($\\mathcal{E}$):</strong> Instantaneous voltage generated across the coil.<br>• <strong>Magnetic Flux ($\\Phi$):</strong> Magnetic flux through the coil ($\\text{mWb}$).<br>• <strong>Field Intensity ($B$):</strong> Surface magnetic field strength ($\\text{mT}$).<br>• <strong>Induced Current ($I$):</strong> Generated current ($\\text{mA}$) based on circuit resistance $R$.<br>• <strong>Heat Energy ($E$):</strong> Dissipated energy ($E = \\int I^2 R \\, dt$)." 
        },
        { 
          title: "Automatic Peak Detection & Data Logging", 
          desc: "Peak voltage events are automatically logged into the Observation Data Table:<br><br><strong>Oscillate Mode:</strong> Each pass through the coil gives two peaks of opposite sign: one as the magnet enters and one as it leaves. The time, position and speed in the row are those at the peak.<br><br><strong>Manual Drag Mode:</strong> Peak readings are recorded dynamically when:<br>• Instantaneous EMF magnitude reaches $\\ge 0.005\\text{ V}$.<br>• EMF drops below $40\\%$ of the active peak magnitude or drag direction reverses.<br>• A minimum time interval of $0.2\\text{ s}$ or polarity sign flip occurs to avoid noise." 
        },
        { 
          title: "Data Table Structure & Peak Badges", 
          desc: "The table logs 5 distinct columns per row:<br><br><strong>Peak | Time (t) | Position (θ) | Speed (ω) | Induced EMF (E)</strong><br><br>• <strong>[MAX]</strong> badge (#0d9488) tags the global maximum peak.<br>• <strong>[MIN]</strong> badge (#e11d48) tags the lowest/negative peak.<br><br>Example:<br>1 | 0.26 s | 5.9° | 1.80 rad/s | -2.428 V [MIN]<br>2 | 0.38 s | -5.9° | 1.76 rad/s | +2.373 V [MAX]" 
        },
        { 
          title: "Real-Time Oscillogram Graph Plotting", 
          desc: "The live graph uses a 5.0-second trailing window to render dual oscillograms:<br><br>• <strong>EMF vs. Time Curve ($\\mathcal{E}(t)$):</strong> Rendered in Teal (#168983), tracking voltage swings, direction (+ / −), and Lenz's Law polarity shifts.<br><br>• <strong>Displacement vs. Time Curve ($\\theta(t)$):</strong> Rendered in Orange (#b36d24), tracking angular position from $-25^\\circ$ to $+25^\\circ$.<br><br><strong>Live Adjustments (Oscillate Mode):</strong> Changing Coil Turns ($N$), Magnet Strength ($B$), or Damping immediately alters graph amplitude and decay rates.<br><br><strong>Interactive Drag (Manual Mode):</strong> Rapid drags generate steep voltage spikes; slow drags produce low-amplitude waves; holding magnet stationary produces flat $0\\text{ V}$ line." 
        }
      ],
      tip: "The [MAX] and [MIN] badges help identify the highest positive and negative EMF peaks, demonstrating the symmetrical nature of Lenz's Law—equal magnitude peaks occur in opposite directions."
    },
    results: {
      title: "How Results are Calculated",
      subtitle: "Real-time physics calculations and energy summary dashboard",
      steps: [
        { 
          title: "Instantaneous Readouts Display", 
          desc: "The Results panel displays 8 real-time parameters updated continuously during simulation:<br><br>• <strong>Angle ($\\theta$):</strong> Current angular position in degrees.<br>• <strong>Velocity ($\\omega$):</strong> Angular velocity in rad/s.<br>• <strong>Flux ($\\Phi$):</strong> Magnetic flux through the coil in mWb.<br>• <strong>EMF ($\\mathcal{E}$):</strong> Instantaneous induced voltage in volts.<br>• <strong>Field at coil ($B$):</strong> Magnetic field strength at coil position in mT.<br>• <strong>Induced current ($I$):</strong> Generated current in mA.<br>• <strong>Oscillations:</strong> Count of complete oscillations completed.<br>• <strong>Motion:</strong> Current state (Stationary, Toward +x, Toward −x)." 
        },
        { 
          title: "Energy Dissipation Tracking", 
          desc: "The heat readout shows <strong>Electrical energy dissipated</strong> in millijoules (mJ):<br><br>• Calculated using $E = \\int I^2 R \\, dt$ where $R$ is circuit resistance.<br>• The heat bar visually represents cumulative energy converted from mechanical to thermal.<br>• As energy dissipates, the mechanical amplitude decays over time (electromagnetic damping)." 
        },
        { 
          title: "Right Side Panel: Recorded Peaks", 
          desc: "The right side panel in the Results section displays:<br><br>• <strong>Recorded Peaks:</strong> Number of voltage peaks captured during the experiment.<br>• <strong>Total Energy Dissipated:</strong> Cumulative heat energy in mJ.<br>• <strong>Max Field:</strong> Peak magnetic field strength recorded at coil position ($B_{max}$ in mT).<br><br>These values update in real-time as the experiment runs." 
        },
        { 
          title: "Real-Time Updates & Conservation of Energy", 
          desc: "All Results panel values update continuously during simulation:<br><br>• As the magnet oscillates, mechanical energy is converted to electrical energy.<br>• Electrical energy is dissipated as heat through circuit resistance.<br>• The heat bar shows energy conversion in real-time.<br>• Damping causes amplitude to decay, demonstrating <strong>conservation of energy</strong>—mechanical energy decreases as heat energy increases." 
        }
      ],
      tip: "The energy dissipation bar demonstrates the principle of energy conservation—mechanical energy from the swinging magnet is converted to electrical energy and finally dissipated as heat in the circuit resistance."
    },
    calculation: {
      title: "How the Calculation Section Works",
      subtitle: "A separate worked example with your own values; it does not read the simulation",
      steps: [
        { 
          title: "Interactive Parameter Controls", 
          desc: "The Calculation section provides 5 adjustable input parameters that drive all physics calculations:<br><br>• <strong>Coil Turns ($N$):</strong> Number of turns in the coil (10-1000).<br>• <strong>Magnet Strength ($B$):</strong> Magnetic field strength in Tesla (0.1-2.0 T).<br>• <strong>Coil Area ($A$):</strong> Cross-sectional area of the coil in m² (adjustable via slider).<br>• <strong>Time Interval ($\\Delta t$):</strong> Time step for flux change calculation in seconds.<br>• <strong>Circuit Resistance ($R$):</strong> Total resistance of the circuit in ohms (Ω)." 
        },
        { 
          title: "Step-by-Step Calculation Process", 
          desc: "The system performs sequential calculations in this order:<br><br><strong>Step 1 - Magnetic Flux ($\\Phi$):</strong><br>$\\Phi = B \\times A$<br>(field at right angles to the plane of the coil)<br><br><strong>Step 2 - Induced EMF ($\\mathcal{E}$):</strong><br>$\\mathcal{E} = N \\times \\frac{\\Delta\\Phi}{\\Delta t}$<br>(magnitude from Faraday's Law, with the flux rising from zero to $\\Phi$ in time $\\Delta t$)<br><br><strong>Step 3 - Induced Current ($I$):</strong><br>$I = \\frac{\\mathcal{E}}{R}$<br>(Ohm's Law)<br><br><strong>Step 4 - Dissipated Power ($P$):</strong><br>$P = I^2 \\times R$<br>(Joule heating / $I^2R$ losses)" 
        },
        { 
          title: "Right Side Panel - Calculated Results Display", 
          desc: "The right side panel shows the computed results for the current parameter values:<br><br>• <strong>Magnetic Flux ($\\Phi$):</strong> Current flux value in milliWebers (mWb).<br>• <strong>Induced EMF ($\\mathcal{E}$):</strong> Calculated voltage in volts (V).<br>• <strong>Induced Current ($I$):</strong> Calculated current in milliamps (mA).<br>• <strong>Dissipated Power ($P$):</strong> Rate at which energy is lost as heat, in milliwatts (mW).<br><br>Each value updates in real-time as you adjust any input parameter." 
        },
        { 
          title: "Visualizing the Relationships", 
          desc: "The Calculation section helps visualize key physics relationships:<br><br>• <strong>EMF ∝ N:</strong> Increasing turns linearly increases induced EMF.<br>• <strong>EMF ∝ B:</strong> Stronger magnets produce higher EMF.<br>• <strong>EMF ∝ A:</strong> Larger coil area captures more flux, increasing EMF.<br>• <strong>EMF ∝ 1/Δt:</strong> Faster flux change produces higher EMF.<br>• <strong>I ∝ 1/R:</strong> Lower resistance yields higher current.<br>• <strong>P ∝ I²R:</strong> Power dissipation scales with current squared." 
        }
      ],
      tip: "Try varying one parameter at a time while keeping others constant to verify each relationship. For example, double the coil turns ($N$) and observe the EMF double—directly demonstrating Faraday's Law ($\\mathcal{E} \\propto N$)."
    }
  };

  function renderProcedure(key) {
    const data = procedureData[key];
    if (!data || !procedureContent) return;

    let stepsHtml = data.steps.map((step, idx) => `
      <div class="faq-step-card">
        <div class="step-badge">${idx + 1}</div>
        <div class="step-body">
          <h4 class="step-title">${step.title}</h4>
          <p class="step-desc">${step.desc}</p>
        </div>
      </div>
    `).join('');

    procedureContent.innerHTML = `
      <div class="faq-content-header">
        <h3>${data.title}</h3>
        <p class="faq-content-subtitle">${data.subtitle}</p>
      </div>
      <div class="faq-steps-list">
        ${stepsHtml}
      </div>
      <div class="faq-callout-tip">
        <strong>Pro Tip:</strong> ${data.tip}
      </div>
    `;

    if (window.katex) {
      procedureContent.querySelectorAll('.step-desc, .faq-callout-tip').forEach(el => {
        el.innerHTML = el.innerHTML.replace(/\$([^$]+)\$/g, (match, tex) => {
          try { return window.katex.renderToString(tex, { throwOnError: false }); } 
          catch (e) { return match; }
        });
      });
    }
  }

  if (questionList) {
    questionList.addEventListener('click', (e) => {
      const item = e.target.closest('.faq-q-item');
      if (!item) return;

      document.querySelectorAll('.faq-q-item').forEach(el => el.classList.remove('is-active'));
      item.classList.add('is-active');

      renderProcedure(item.getAttribute('data-question'));
    });
  }

  function openHelpModal() {
    if (!helpOverlay) return;

    if (helpPopover) {
      helpPopover.style.top = '';
      helpPopover.style.left = '';
      helpPopover.style.position = '';
    }

    helpOverlay.hidden = false;
    helpOverlay.setAttribute('aria-hidden', 'false');

    const activeItem = document.querySelector('.faq-q-item.is-active') || document.querySelector('.faq-q-item');
    if (activeItem) {
      activeItem.classList.add('is-active');
      renderProcedure(activeItem.getAttribute('data-question'));
    }
  }

  function closeHelpModal() {
    if (!helpOverlay) return;
    helpOverlay.hidden = true;
    helpOverlay.setAttribute('aria-hidden', 'true');
  }

  if (helpButton) helpButton.addEventListener('click', openHelpModal);
  if (closeHelpButton) closeHelpButton.addEventListener('click', closeHelpModal);
  if (helpOverlay) {
    helpOverlay.addEventListener('click', (event) => {
      if (event.target === helpOverlay) closeHelpModal();
    });
  }

  // Handle keyboard escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !helpOverlay.hidden) {
      closeHelpModal();
    }
  });
}