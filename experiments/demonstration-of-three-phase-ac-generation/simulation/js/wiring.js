/* ==========================================================================
   wiring.js — star connection between real terminals
   Layout:
   - Live terminals (right and top of the generator) feed three lamps stacked in a column
   - The three other coil ends are joined at the generator (star point); one black
     neutral wire runs from there to the neutral junction
   - The other side of every lamp joins one neutral rail, which ends at the same junction
   - A CRO probe is tapped from each live lead; CRO ground joins the junction
   ========================================================================== */
(function () {
  'use strict';

  const svg = document.getElementById('simulation-canvas');
  const layer = document.getElementById('wires');
  const plugLayer = document.getElementById('wire-plugs');
  if (!svg || !layer || !plugLayer) return;
  const NS = 'http://www.w3.org/2000/svg';

  const PHASE = { 1: '#ea580c', 2: '#0284c7', 3: '#9333ea' };
  const NEUTRAL = '#334155';
  const EARTH = '#16a34a';
  const RADIUS = 9;

  /* ---- routes: (a = start terminal, b = end terminal) -> list of corner points ----
     Each lamp is connected across its own winding (live -> lamp -> neutral).
     The CRO channel is a high-resistance probe tapped off the live lead, so it
     is in parallel with the lamp and draws practically no current. */
  const LANE = { 1: 50, 2: 70, 3: 90 };                  // distance of each riser left of its lamp post
  const DROP = { 1: 62, 3: 80 };                          // height of the run below a lamp post (probe 1, live lead 3)
  const liveRoute = {
    1: (a, b) => [a, { x: a.x, y: a.y - 30 }, { x: b.x - LANE[1], y: a.y - 30 }, { x: b.x - LANE[1], y: b.y }, b],
    2: (a, b) => [a, { x: b.x - LANE[2], y: a.y }, { x: b.x - LANE[2], y: b.y }, b],
    3: (a, b) => [a, { x: a.x, y: b.y + DROP[3] }, { x: b.x - LANE[3], y: b.y + DROP[3] }, { x: b.x - LANE[3], y: b.y }, b]   // starts on the left: passes under the generator
  };
  const probeRoute = (k) => (a, b) => {                   // from the lamp post, back to the riser, then to the CRO
    const x = a.x - LANE[k];
    return [{ x, y: a.y }, { x, y: a.y + DROP[k] }, { x: b.x, y: a.y + DROP[k] }, b];
  };
  /* Probes 2 and 3 branch off where the live lead turns up to its lamp, and go straight on to the CRO. */
  const cornerProbe = (corner, cro) => [corner, { x: cro.x, y: corner.y }, cro];
  const returnRoute = (a, b) => [a, { x: a.x + 34, y: a.y }, { x: a.x + 34, y: b.y }, b];
  const starLink = (a, b) => {                            // joins a coil end to the star point
    const x = a.x < b.x ? a.x - 28 : a.x + 28, y = b.y + 40;
    return [a, { x, y: a.y }, { x, y }, { x: b.x, y }, b];
  };
  const neutralLead = (a, b) => [a, { x: a.x, y: b.y }, b];
  const groundDrop = (a, b) => [a, { x: a.x, y: b.y }, b];

  const WIRES = [];
  [1, 2, 3].forEach((k) => {
    const lead = { color: PHASE[k], width: 4.2, phase: k, plug: 'banana', hideInDirect: true };
    WIRES.push(
      Object.assign({ id: 'live' + k, from: 'stud-p' + k + '-live', to: 'lamp' + k + '-L', route: liveRoute[k] }, lead),
      Object.assign({ id: 'probe' + k, from: 'lamp' + k + '-L', to: 'anchor-ch' + k, route: probeRoute(k), hidePlugA: true, junction: true }, lead),
      Object.assign({ id: 'return' + k, from: 'lamp' + k + '-R', to: 'bus-n', route: returnRoute }, lead, { color: NEUTRAL, width: 3.6, hidePlugB: true }),
      { id: 'direct' + k, from: 'stud-p' + k + '-live', to: 'anchor-ch' + k, color: PHASE[k], width: 4.2, phase: k, plug: 'banana', directOnly: true, directRoute: k }
    );
  });
  WIRES.push(
    { id: 'star2', from: 'stud-p2-neu', to: 'stud-p1-neu', color: NEUTRAL, width: 3.6, phase: 2, route: starLink, plug: 'banana' },
    { id: 'star3', from: 'stud-p3-neu', to: 'stud-p1-neu', color: NEUTRAL, width: 3.6, phase: 3, route: starLink, plug: 'banana' },
    { id: 'neutral', from: 'stud-p1-neu', to: 'bus-n', color: NEUTRAL, width: 3.6, phase: 1, route: neutralLead, plug: 'banana', hidePlugB: true },
    { id: 'ground', from: 'anchor-gnd', to: 'bus-n', color: EARTH, width: 3.4, phase: 1, route: groundDrop, plug: 'bnc', hidePlugB: true, junction: true, dotAtEnd: true }
  );

  /* ---- build DOM once ---- */
  function el(name, attrs, parent) {
    const node = document.createElementNS(NS, name);
    Object.entries(attrs || {}).forEach(([k, v]) => node.setAttribute(k, v));
    if (parent) parent.appendChild(node);
    return node;
  }
  function shade(hex, amount) {
    const n = parseInt(hex.slice(1), 16);
    const f = (v) => Math.max(0, Math.min(255, Math.round(v * (1 + amount))));
    return 'rgb(' + f((n >> 16) & 255) + ',' + f((n >> 8) & 255) + ',' + f(n & 255) + ')';
  }
  function buildPlug(parent, kind, color) {
    const g = el('g', { class: 'wire-plug' }, parent);
    if (kind === 'bnc') {
      el('rect', { x: 0, y: -7, width: 22, height: 14, rx: 3, fill: '#1f2937', stroke: '#0b1220', 'stroke-width': 1 }, g);
      el('rect', { x: 0, y: -7, width: 5, height: 14, rx: 2, fill: color, stroke: '#0b1220', 'stroke-width': 0.8 }, g);
      el('path', { d: 'M9,-7 V7 M13,-7 V7 M17,-7 V7', stroke: '#475569', 'stroke-width': 1 }, g);
    } else {
      el('rect', { x: 0, y: -4.5, width: 15, height: 9, rx: 2.4, fill: shade(color, -0.35), stroke: '#0b1220', 'stroke-width': 1 }, g);
      el('rect', { x: 0, y: -4.5, width: 4, height: 9, rx: 1.5, fill: '#cbd5e1', stroke: '#0b1220', 'stroke-width': 0.8 }, g);
    }
    return g;
  }
  WIRES.forEach((w) => {
    w.g = el('g', { 'data-wire': w.id }, layer);
    w.halo = el('path', { class: 'wire-halo', 'stroke-width': w.width + 3.2 }, w.g);
    w.body = el('path', { class: 'wire-body', stroke: w.color, 'stroke-width': w.width }, w.g);
    w.sheen = el('path', { class: 'wire-sheen', 'stroke-width': Math.max(1, w.width * 0.28) }, w.g);
    w.plugA = buildPlug(plugLayer, w.plug, w.color);
    w.plugB = buildPlug(plugLayer, 'banana', w.color);
    if (w.junction) w.dot = el('circle', { r: 5, fill: w.color, stroke: '#fff', 'stroke-width': 1.4 }, plugLayer);
  });

  /* ---- geometry helpers ---- */
  function clean(pts) {
    const out = [];
    pts.forEach((p) => {
      const last = out[out.length - 1];
      if (last && Math.abs(last.x - p.x) < 0.01 && Math.abs(last.y - p.y) < 0.01) return;
      out.push(p);
    });
    for (let i = out.length - 2; i > 0; i -= 1) { // drop collinear middle points
      const a = out[i - 1], b = out[i], c = out[i + 1];
      if ((Math.abs(a.x - b.x) < 0.01 && Math.abs(b.x - c.x) < 0.01) || (Math.abs(a.y - b.y) < 0.01 && Math.abs(b.y - c.y) < 0.01)) out.splice(i, 1);
    }
    return out;
  }
  function rounded(pts, r) {
    if (pts.length < 2) return '';
    let d = 'M' + pts[0].x.toFixed(1) + ' ' + pts[0].y.toFixed(1);
    for (let i = 1; i < pts.length - 1; i += 1) {
      const p0 = pts[i - 1], p1 = pts[i], p2 = pts[i + 1];
      const l1 = Math.hypot(p1.x - p0.x, p1.y - p0.y), l2 = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const rr = Math.min(r, l1 / 2, l2 / 2);
      const a = { x: p1.x - ((p1.x - p0.x) / l1) * rr, y: p1.y - ((p1.y - p0.y) / l1) * rr };
      const b = { x: p1.x + ((p2.x - p1.x) / l2) * rr, y: p1.y + ((p2.y - p1.y) / l2) * rr };
      d += ' L' + a.x.toFixed(1) + ' ' + a.y.toFixed(1) + ' Q' + p1.x.toFixed(1) + ' ' + p1.y.toFixed(1) + ' ' + b.x.toFixed(1) + ' ' + b.y.toFixed(1);
    }
    const e = pts[pts.length - 1];
    return d + ' L' + e.x.toFixed(1) + ' ' + e.y.toFixed(1);
  }
  function place(plug, p, toward) {
    const ang = (Math.atan2(toward.y - p.y, toward.x - p.x) * 180) / Math.PI;
    plug.setAttribute('transform', 'translate(' + p.x.toFixed(1) + ' ' + p.y.toFixed(1) + ') rotate(' + ang.toFixed(1) + ')');
  }

  /* ---- terminal lookup (in coordinate system of #wires layer) ---- */
  const anchorCache = {};
  function terminal(id, inv) {
    const node = anchorCache[id] || (anchorCache[id] = document.getElementById(id));
    if (!node) return null;
    const r = node.getBoundingClientRect();
    if (!r.width && !r.height) return null; // hidden (display:none) terminal
    const pt = svg.createSVGPoint();
    pt.x = r.left + r.width / 2;
    pt.y = r.top + r.height / 2;
    const q = pt.matrixTransform(inv);
    return { x: q.x, y: q.y };
  }

  function update() {
    const ctm = layer.getScreenCTM();
    if (!ctm) return;
    const inv = ctm.inverse();
    const mode = (window.ACGeneratorRuntime && window.ACGeneratorRuntime.PHYSICS.phaseMode) || 3;
    const dc = !!(window.ACGeneratorRuntime && window.ACGeneratorRuntime.PHYSICS.directConnect);

    WIRES.forEach((w) => {
      if (w.dot) w.dot.style.display = 'none';
      let fromId = w.from, toId = w.to;
      let routeFn = w.route;

      if ((w.directOnly && !dc) || (w.hideInDirect && dc)) {
        w.g.style.display = 'none';
        w.plugA.style.display = 'none';
        w.plugB.style.display = 'none';
        return;
      }

      const a = w.phase <= mode ? terminal(fromId, inv) : null;
      const b = w.phase <= mode ? terminal(toId, inv) : null;
      if (!a || !b) {
        w.g.style.display = 'none';
        w.plugA.style.display = 'none';
        w.plugB.style.display = 'none';
        return;
      }
      w.g.style.display = '';
      w.plugA.style.display = (w.hidePlugA || (dc && w.hidePlugAInDirect)) ? 'none' : '';
      w.plugB.style.display = (w.hidePlugB || (dc && w.hidePlugBInDirect)) ? 'none' : '';
      let pts;
      const k = w.phase, isProbe = w.directRoute || w.id === 'probe' + k;
      if (isProbe) {
        const lamp = terminal('lamp' + k + '-L', inv), stud = terminal('stud-p' + k + '-live', inv);
        if (!lamp || !stud) {
          w.g.style.display = 'none';
          w.plugA.style.display = 'none';
          w.plugB.style.display = 'none';
          return;
        }
        const live = liveRoute[k](stud, lamp);
        const probe = k === 1 ? probeRoute(k)(lamp, b) : cornerProbe(live[live.length - 3], b);
        // direct connect has no lamp: the live lead runs on into the probe
        pts = clean(w.directRoute ? live.slice(0, k === 1 ? -2 : -3).concat(k === 1 ? probe.slice(1) : probe) : probe);
      } else {
        pts = clean(routeFn(a, b));
      }
      if (w.dot) { const p = pts[w.dotAtEnd ? pts.length - 1 : 0]; w.dot.style.display = ''; w.dot.setAttribute('cx', p.x); w.dot.setAttribute('cy', p.y); }
      const d = rounded(pts, RADIUS);
      w.halo.setAttribute('d', d);
      w.body.setAttribute('d', d);
      w.sheen.setAttribute('d', d);
      place(w.plugA, pts[0], pts[1]);
      place(w.plugB, pts[pts.length - 1], pts[pts.length - 2]);
    });
  }

  window.ACWiring = { update, WIRES };
})();
