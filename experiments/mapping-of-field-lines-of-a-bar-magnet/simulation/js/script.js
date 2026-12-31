"use strict";
// 1 unit = 1 cm. Geographic North = -z, East = +x.
const $ = id => document.getElementById(id);
const canvas = $("simscreen");
document.head.insertAdjacentHTML("beforeend", "<style>#status,.canvas-overlay{display:none !important}</style>");
const BH = 0.38e-4, K = BH * 1e7;          // K = 4π·Bh/μ0 = 380
const HALF = 28, H = 0.15, NEEDLE = 1.3;    // board half-size, working height, half needle

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x808080);
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 500);
camera.position.set(0, 58, 54);
const renderer = new THREE.WebGLRenderer({canvas, antialias:true});
renderer.setPixelRatio(window.devicePixelRatio);
const controls = new THREE.OrbitControls(camera, canvas);
controls.maxPolarAngle = 1.45; controls.minDistance = 12; controls.maxDistance = 110;
controls.saveState();
scene.add(new THREE.AmbientLight(0xffffff, 0.75));
const sun = new THREE.DirectionalLight(0xffffff, 0.45); sun.position.set(10, 30, 15); scene.add(sun);

const lambert = c => new THREE.MeshLambertMaterial({color:c});
const basic = c => new THREE.MeshBasicMaterial({color:c});
function add(parent, geo, mat, x = 0, y = 0, z = 0){
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m;
}
const boxGeo = (w, h, d) => new THREE.BoxGeometry(w, h, d);
function label(parent, text, x, y, z, size = 3, color = "#111"){
    const c = document.createElement("canvas"); c.width = 256; c.height = 64;
    const g = c.getContext("2d");
    g.font = "bold 40px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillStyle = color; g.fillText(text, 128, 32);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c), depthTest:false}));
    s.position.set(x, y, z); s.scale.set(size * 4, size, 1); parent.add(s);
}

// ---- board, plain paper and directions ----
add(scene, boxGeo(HALF * 2 + 6, 2, HALF * 2 + 6), lambert(0xc9962c), 0, -1.2, 0);
add(scene, boxGeo(HALF * 2, 0.2, HALF * 2), basic(0xfffdf5), 0, -0.1, 0);
label(scene, "North", 0, 1, -HALF - 1.5); label(scene, "South", 0, 1, HALF + 1.5);
label(scene, "E", HALF + 1.5, 1, 0); label(scene, "W", -HALF - 1.5, 1, 0);

// an X marks a neutral point
function cross(parent, x, z, color){
    [1, -1].forEach(k => add(parent, boxGeo(2.2, 0.1, 0.35), basic(color), x, 0.25, z).rotation.y = k * Math.PI / 4);
}

$("status").style.visibility = "hidden";   // black box; the teal #step popup stays
document.querySelector(".canvas-overlay").style.display = "none";

// ---- state ----
let dir = 1, L = 4, M = 0.8, magnetOn = false, compassOn = false, finding = false, byHand = 0, done = false;
const OWN = 4;
const GAP = 2.5;                // cm: how far from the last point still connects to the same line
let path = null, tracing = null, marks = [], flowing = [], stepTimer;
const shown = new Set();           // cleared on Reset and when the magnet is turned
function guide(text){
    if(shown.has(text)) return;
    shown.add(text);
    clearTimeout(stepTimer); $("step").innerHTML = text; $("step").style.display = "block";
    stepTimer = setTimeout(() => $("step").style.display = "none", 4500);
}
const magnet = new THREE.Group(), lineGroup = new THREE.Group(), traced = new THREE.Group(), neutrals = new THREE.Group();
scene.add(magnet, lineGroup, traced, neutrals);

// ---- physics: poles ±P at z = ∓dir·L (metres inside), Earth's field towards -z ----
function field(x, z, earth = finding || !magnetOn){
    const l = L / 100, P = M / (2 * l);
    let bx = 0, bz = earth ? -BH : 0;
    if(magnetOn) [[-dir * l, P], [dir * l, -P]].forEach(([pz, q]) => {
        const rx = x / 100, rz = z / 100 - pz, r3 = Math.pow(Math.hypot(rx, rz), 3) || 1e-9;
        bx += 1e-7 * q * rx / r3; bz += 1e-7 * q * rz / r3;
    });
    const size = Math.hypot(bx, bz);
    return {x:bx / size, z:bz / size, size};
}
const inMagnet = (x, z, m = 0) => magnetOn && Math.abs(x) < 1.2 + m && Math.abs(z) < L + m;

// ---- compass and pencil ----
const compass = new THREE.Group(), needle = new THREE.Group(), pencil = new THREE.Group();
add(compass, new THREE.CylinderGeometry(1.7, 1.7, 0.5, 40), new THREE.MeshLambertMaterial({color:0xdde8f0, transparent:true, opacity:0.6}), 0, 0.25, 0);
add(compass, new THREE.TorusGeometry(1.7, 0.14, 10, 40), lambert(0xb08d3c), 0, 0.5, 0).rotation.x = Math.PI / 2;
[[1, 0xd50000], [-1, 0x1e50ff]].forEach(([s, color]) => {
    add(needle, new THREE.ConeGeometry(0.35, NEEDLE, 4), basic(color), s * NEEDLE / 2, 0, 0).rotation.z = -s * Math.PI / 2;
});
needle.position.y = 0.75; compass.add(needle);
add(pencil, new THREE.CylinderGeometry(0.2, 0.2, 5, 8), lambert(0xf4b400), 0, 3.2, 0);
add(pencil, new THREE.ConeGeometry(0.2, 0.7, 8), basic(0x222222), 0, 0.35, 0).rotation.x = Math.PI;
pencil.rotation.z = -0.5; pencil.visible = compass.visible = false;
scene.add(compass, pencil);
const isWeak = () => finding && field(compass.position.x, compass.position.z).size < 0.08 * BH;

function updateNeedle(){
    const f = field(compass.position.x, compass.position.z);
    needle.rotation.y = isWeak() ? performance.now() / 250 : Math.atan2(-f.z, f.x);
}
function say(text){ $("status").textContent = text; }

// ---- magnet and theoretical field lines ----
function buildMagnet(){
    magnet.clear();
    if(!magnetOn) return;
    [[-1, 0xd50000, "N"], [1, 0x1e50ff, "S"]].forEach(([s, color, t]) => {
        add(magnet, boxGeo(2.4, 1.4, L), lambert(color), 0, 0.7, s * dir * L / 2);
        const c = document.createElement("canvas"); c.width = c.height = 128;
        const g = c.getContext("2d");
        g.font = "bold 96px Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#fff"; g.fillText(t, 64, 70);
        add(magnet, new THREE.PlaneGeometry(1.8, 1.8), new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(c), transparent:true}), 0, 1.42, s * dir * L / 2).rotation.x = -Math.PI / 2;
    });
}

function tube(parent, points, radius, color){
    const curve = new THREE.CatmullRomCurve3(points);
    add(parent, new THREE.TubeGeometry(curve, points.length * 2, radius, 6, false), basic(color));
    return curve;
}
function flow(curve, color){
    for(let i = 0; i < 4; i++){
        const a = add(lineGroup, new THREE.ConeGeometry(0.45, 1.2, 10), basic(color));
        flowing.push({a, curve, offset:i / 4});
    }
}
function arrow(parent, at, tangent, color){
    const a = add(parent, new THREE.ConeGeometry(0.45, 1.2, 10), basic(color), at.x, at.y, at.z);
    a.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent);
}

function buildLines(){
    lineGroup.clear();
    flowing = [];
    if(!magnetOn || !$("showLines").checked) return;
    // a stronger magnet is drawn with more lines (field-line density shows strength)
    const count = 5 + Math.round(M * 1.5), nz = -dir * L, green = 0x00796b;
    for(let i = 0; i < count; i++){
        const angle = (55 + i * 105 / (count - 1)) * Math.PI / 180;   // from the N pole, away from the magnet
        [1, -1].forEach(side => {
            let x = side * 0.15 * Math.sin(angle), z = nz - dir * 0.15 * Math.cos(angle);
            const pts = [new THREE.Vector3(0, H, nz)];
            for(let k = 0; k < 1500 && Math.hypot(x, z + nz) > 0.3; k++){
                const a = field(x, z, false), m = field(x + a.x * 0.15, z + a.z * 0.15, false);
                x += m.x * 0.3; z += m.z * 0.3;
                if(k % 3 === 0) pts.push(new THREE.Vector3(x, H, z));
            }
            pts.push(new THREE.Vector3(0, H, -nz));
            const curve = tube(lineGroup, pts, 0.1, green);
            flow(curve, green);
        });
    }
    // return path inside the magnet: South to North
    [-0.7, 0, 0.7].forEach(x => {
        tube(lineGroup, [new THREE.Vector3(x, 1.55, -nz), new THREE.Vector3(x, 1.55, nz)], 0.07, 0xffffff);
        
    });
}

// ---- neutral points (manual equations) ----
function neutralDistance(){              // metres, or null if there is none
    const l = L / 100;
    if(dir === 1){
        const s = Math.pow(M / K, 2 / 3) - l * l;
        return s > 0 ? Math.sqrt(s) : null;
    }
    let lo = l + 1e-5, hi = 1;
    for(let i = 0; i < 60; i++){
        const d = (lo + hi) / 2;
        if(2 * M * d / Math.pow(d * d - l * l, 2) > K) lo = d; else hi = d;
    }
    return lo;
}
function buildNeutrals(){
    neutrals.clear();
    const d = neutralDistance();
    if(!$("showNeutral").checked || !magnetOn || d === null) return;
    [1, -1].forEach(s => {
        const x = dir === 1 ? s * d * 100 : 0, z = dir === 1 ? 0 : s * d * 100;
        cross(neutrals, x, z, 0x7b1fa2);
    });
}

// ---- marking and tracing (lab method) ----
// ---- count the field lines traced on each side of the magnet ----
const NEED = 2;                 // lines required on EACH side (change to 3 if wanted)
let current = null;
function sides(){
    const found = {west:[], east:[]};
    new Set(traced.children.map(m => m.userData.line)).forEach(l => {
        if(!l || l.n < 3 || Math.abs(l.x / l.n) <= 0.5) return;
        const list = found[l.x < 0 ? "west" : "east"];
        // only repeating the same starting point counts once
        if(!list.some(q => Math.hypot(q.x - l.start.x, q.z - l.start.z) < 0.8)) list.push(l.start);
    });
    const west = found.west.length, east = found.east.length;
    return {west, east, enough:west >= NEED && east >= NEED};
}
const progress = () => sides().enough ? "" : "On either side of the magnet, draw at least 2 magnetic field lines.";
function complete(l){
    if(l.ended) return;
    l.ended = true;
    [[l.start, -1], [l.last, 1]].forEach(([p, way]) => {
        let {x, z} = p;
        const pts = [new THREE.Vector3(x, 0.1, z)];
        for(let i = 0; i < 700 && !inMagnet(x, z, 0) && Math.max(Math.abs(x), Math.abs(z)) < HALF - 1; i++){
            const f = field(x, z, false);
            x += way * 0.25 * f.x; z += way * 0.25 * f.z;
            pts.push(new THREE.Vector3(x, 0.1, z));
        }
        if(pts.length < 2) return;
        const first = traced.children.length;
        tube(traced, pts, 0.12, 0x222222);
        for(let i = 10; i < pts.length; i += 10) add(traced, new THREE.SphereGeometry(0.25, 10, 10), basic(0x222222), pts[i].x, 0.12, pts[i].z);
        traced.children.slice(first).forEach(m => m.userData.line = l);
    });
    const cos = pz => (l.start.z - pz) / Math.hypot(l.start.x, l.start.z - pz);
    l.id = Math.abs(cos(-dir * L) - cos(dir * L));
}
function segment(a, b){
    const first = traced.children.length;
    tube(traced, [new THREE.Vector3(a.x, 0.1, a.z), new THREE.Vector3(b.x, 0.1, b.z)], 0.12, 0x222222);
    add(traced, new THREE.SphereGeometry(0.25, 10, 10), basic(0x222222), b.x, 0.12, b.z);
    current.n++; current.x += b.x;
    traced.children.slice(first).forEach(m => m.userData.line = current);
}
const end = sign => {
    const p = compass.position, f = field(p.x, p.z);
    return {x:p.x + sign * NEEDLE * f.x, z:p.z + sign * NEEDLE * f.z};
};
// join a compass placed on or near the line being traced: dots follow the field from the last mark
const JOIN = 2.5;               // how far (cm) the compass may be from the line and still join it
function bridge(){
    const c = compass.position;
    let {x, z} = path, best = Math.hypot(c.x - x, c.z - z), at = 0;
    const pts = [path];
    for(let i = 1; i < 800; i++){
        const f = field(x, z, false);
        x += 0.25 * f.x; z += 0.25 * f.z;
        if(inMagnet(x, z, 0) || Math.max(Math.abs(x), Math.abs(z)) > HALF - 1) break;
        pts.push({x, z});
        const gap = Math.hypot(c.x - x, c.z - z);
        if(gap < best){ best = gap; at = i; }
    }
    if(best > JOIN) return;                       // far from this line: it starts a new one
    const stop = at - Math.round(NEEDLE / 0.25);  // the needle's south end goes here
    let prev = path;
    for(let i = 1; i <= stop; i++){
        const step = Math.hypot(pts[i].x - prev.x, pts[i].z - prev.z);
        if(step >= 2 * NEEDLE || (i === stop && step > 0.6)){ segment(prev, pts[i]); prev = pts[i]; }
    }
    path = prev;
    let cx = path.x, cz = path.z;
    for(let i = 0; i < 12; i++){ const f = field(cx, cz); cx = path.x + NEEDLE * f.x; cz = path.z + NEEDLE * f.z; }
    c.set(cx, 0, cz);
}
function mark(manual){
    if(!compassOn || !magnetOn || finding) return;
    if(isWeak()) return say("The needle has no fixed direction here: a neutral point.");
    if(manual && path && current && !current.ended) bridge();
    const s = end(-1), n = end(1);
    if(path && Math.hypot(n.x - path.x, n.z - path.z) < 0.3) return;   // same point marked again
    const joined = path && Math.hypot(s.x - path.x, s.z - path.z) < GAP;
    if(!joined && current && current.n >= 3) complete(current);
    if(!joined || !current) current = {n:0, x:0, start:s, fromPole:Math.hypot(s.x, s.z + dir * L) < 6};
    segment(joined ? path : s, n);
    current.last = n;
    started = true; done = false; hideTip();
    path = n; pencil.position.set(n.x, 0, n.z); pencil.visible = true;
    if(manual) ++byHand;
    if(current.n >= 3 && (Math.hypot(n.x, n.z - dir * L) < 3)) complete(current);
    sync();
    if(manual) say(byHand < OWN ? `Marked. Drag the blue end onto this point and mark again (${OWN - byHand} more to unlock Trace Field Line).` : `Marked. Continue by hand, or click Trace Field Line. ${progress()}`);
}
function stopTrace(text){ clearInterval(tracing); tracing = null; if(text){ if(current && current.n >= 3) complete(current); say(`${text} ${progress()}`); } sync(); }
function step(){
    let {x, z} = path;
    for(let i = 0; i < 12; i++){ const f = field(x, z); x = path.x + NEEDLE * f.x; z = path.z + NEEDLE * f.z; }
    if(inMagnet(x, z, 0.3) || (!finding && Math.hypot(x, z - dir * L) < 2.6)) return stopTrace("The line has reached the magnet. Start another line.");
    if(Math.abs(x) > HALF - 2 || Math.abs(z) > HALF - 2) return stopTrace("The line has left the paper. Start another line.");
    compass.position.set(x, 0, z);
    if(isWeak()) return stopTrace("The line has come to a neutral point.");
    mark();
}

// ---- neutral points and calculation (manual equations 2.4, 2.7, 2.8) ----
const markGroup = new THREE.Group(); scene.add(markGroup);
function notify(text){ guide(text); }          // one popup only: the teal box in the centre
function markNeutral(){
    if(!compassOn) return say("Place the compass first.");
    const d = neutralDistance();
    if(d === null) return notify("No neutral point for these values.");
    const p = compass.position;
    const hit = [1, -1].find(s => Math.hypot(p.x - (dir === 1 ? s * d * 100 : 0), p.z - (dir === 1 ? 0 : s * d * 100)) < 1.5);
    if(!hit) return notify(neutralHint());
    if(marks.some(m => m.side === hit)) return notify("This one is marked. Find the one on the other side.");
    marks.push({side:hit, x:p.x, z:p.z});
    notify(`Neutral point ${marks.length} of 2 marked.`);
    sync();
    cross(markGroup, p.x, p.z, 0x1565c0);
    p.x += 3; p.z += 3;                    // move the compass aside so the X is seen
    guide(marks.length === 1 ? "First neutral point marked. Now find the second on the opposite side." : "Both marked. Click <b>Calculate M &amp; P</b>.");
}
function record(){
    if(marks.length < 2) return say("Mark both neutral points first.");
    const twoD = Math.hypot(marks[0].x - marks[1].x, marks[0].z - marks[1].z);
    const d = twoD / 200, l = L / 100;       // metres
    done = true; sync();
    const calc = dir === 1 ? 380 * Math.pow(d * d + l * l, 1.5) : 380 * Math.pow(d * d - l * l, 2) / (2 * d);
    const P = calc / (2 * l);
    const set = (k, v) => $(k + dir).textContent = v;
    set("len", L * 2); set("mom", M.toFixed(1)); set("pos", dir === 1 ? "Equatorial line" : "Axial line");
    set("d", (d * 100).toFixed(2)); set("calc", calc.toFixed(3)); set("p", P.toFixed(2));
    const [dm, lm] = [d.toFixed(4), l.toFixed(3)];
    const formula = dir === 1 ? "M = 380 (d² + L²)<sup>3/2</sup>" : "M = 380 (d² − L²)² / 2d";
    const values = dir === 1 ? `380 × (${dm}² + ${lm}²)<sup>3/2</sup>` : `380 × (${dm}² − ${lm}²)² / (2 × ${dm})`;
    const both = $("d1").textContent !== "–" && $("d-1").textContent !== "–";
    $("observation").innerHTML = `d = ${twoD.toFixed(2)} / 2 = ${(d * 100).toFixed(2)} cm = ${dm} m<br>L = ${L * 2} / 2 = ${L} cm = ${lm} m<br><br>` +
        `${formula}<br>= ${values}<br>= <b>${calc.toFixed(3)} A m²</b><br><br>P = M / 2L<br>= ${calc.toFixed(3)} / ${(2 * l).toFixed(2)}<br>= <b>${P.toFixed(2)} A m</b>` +
        (both ? "<br><br>North towards North: neutral points on the equatorial line. North towards South: on the axial line." : "");
    guide(both ? "Experiment complete. Compare the two columns." : "Now select the <b>opposite orientation</b> and repeat.");
    sync();
}

// ---- hints ----
function neutralHint(){
    const p = compass.position, off = dir === 1 ? p.z : p.x, along = dir === 1 ? p.x : p.z;
    if(Math.abs(off) > 0.9) return `Not yet. Move back to the ${dir === 1 ? "East–West line" : "magnet's axis"} through the centre.`;
    const x = dir === 1 ? along : 0, z = dir === 1 ? 0 : along;
    const all = field(x, z), own = field(x, z, false);
    const magnetWins = all.x * own.x + all.z * own.z > 0;
    return magnetWins ? "Close the gap: the magnet is still stronger here, so move farther away." : "Earth's field is stronger here, so move closer to the magnet.";
}
// ---- diagram guides (manual figures 2.1, 2.2) ----
const guides = new THREE.Group(); scene.add(guides);
let guideKey = "";
const bar = (x, z, w, d, color) => add(guides, boxGeo(w, 0.05, d), basic(color), x, 0.08, z);
function buildGuides(){
    const key = [magnetOn, finding, dir, L, marks.length, compassOn].join();
    if(key === guideKey) return;
    guideKey = key; guides.clear();
    if(compassOn){                              // direction cross, aligned with geographic North
        bar(20, -18, 0.15, 7, 0x222222); bar(20, -18, 7, 0.15, 0x222222);
        [["N", 20, -23], ["S", 20, -13], ["E", 25, -18], ["W", 15, -18]].forEach(([t, x, z]) => label(guides, t, x, 0.5, z, 2, "#c00000"));
    }
}

// ---- figure details from the manual: axis, 2d and 2L ----
const figure = new THREE.Group(); scene.add(figure);
let zones = [];                           // hover areas for the figure's lines
const zone = (x, z, w, d, text) => zones.push({x, z, w:Math.max(w / 2, 0.9), d:Math.max(d / 2, 0.9), text});
function drawFigure(){
    figure.clear(); zones = [];
    if(!magnetOn || !finding) return;
    const ns = dir === -1, blue = 0x2c6e91;
    add(figure, boxGeo(ns ? 0.12 : 50, 0.02, ns ? 50 : 0.12), basic(blue), 0, 0.03, 0);
    const axis = () => zone(0, 0, ns ? 0 : 50, ns ? 50 : 0, ns ? "Axial line: along the length of the magnet." : "Equatorial line: through the centre, at right angles to the magnet.");
    if(marks.length < 2) return axis();
    const span = (x, z, length, along, text) => {
        const w = along === "x";
        add(figure, boxGeo(w ? length : 0.15, 0.05, w ? 0.15 : length), basic(0x111111), x, 0.1, z);
        [-1, 1].forEach(k => add(figure, boxGeo(w ? 0.15 : 1.2, 0.05, w ? 1.2 : 0.15), basic(0x111111), x + (w ? k * length / 2 : 0), 0.1, z + (w ? 0 : k * length / 2)));
        zone(x, z, w ? length : 0, w ? 0 : length, text);
    };
    const twoD = Math.hypot(marks[0].x - marks[1].x, marks[0].z - marks[1].z);
    if(ns) span(9, 0, twoD, "z", `2d = ${twoD.toFixed(2)} cm`);
    else span(0, L + 4, twoD, "x", `2d = ${twoD.toFixed(2)} cm`);
    span(-4, 0, 2 * L, "z", `2L = ${2 * L} cm`);
    axis();
}

// ---- step-by-step control ----
function nextStep(){
    if(!compassOn) return "Click Place Compass.";
    if(!magnetOn) return "Click Place Magnet.";
    if(done) return $("d1").textContent !== "–" && $("d-1").textContent !== "–"
        ? "Experiment complete. Compare the two columns in Results."
        : "Choose the other direction under North pole towards, then trace again.";
    if(finding){
        if(marks.length === 2) return "Click Calculate M & P.";
        return `Drag the compass along the ${dir === 1 ? "East–West line" : "magnet's axis"} until the needle spins, then click Mark Neutral Point (${marks.length} of 2 marked).`;
    }
    if(tracing) return "Tracing the field line…";
    if(sides().enough) return "Field lines done. Click Find Neutral Points, or draw more lines.";
    if(!path) return "Click Mark Direction. On either side of the magnet, draw at least 2 magnetic field lines.";
    if(byHand < OWN) return "Drag the compass so its blue end sits on the last dot, then click Mark Direction.";
    return "Finish this line, then start another from a new spot. On either side of the magnet, draw at least 2 magnetic field lines.";
}
let lastStep = "";
function sync(){
    const text = nextStep();
    if(text !== lastStep){ lastStep = text; notify(text); }
    drawFigure();
    buildGuides();
    const off = (id, v) => $(id).disabled = v;
    off("compassBtn", compassOn);
    off("magnetBtn", !compassOn || magnetOn);
    off("markBtn", !magnetOn || finding || !!tracing);
    off("traceBtn", !path || byHand < OWN || finding || !!tracing);
    off("neutralMarkBtn", !magnetOn || !!tracing || marks.length === 2 || !(finding || sides().enough));
    off("recordBtn", marks.length < 2);
    // 2L and M: chosen once, before the first mark, then kept the same for both orientations
    ["lenSlider", "lenNumber", "momSlider", "momNumber"].forEach(id => off(id, started || !!tracing));
    // orientation: unlocks after Calculate M & P
    off("orientSelect", !done || !!tracing);
    off("showNeutral", !magnetOn || !(finding || sides().enough));
    const c = sides();
    $("neutralMarkBtn").title = finding || c.enough ? "" : "On either side of the magnet, draw at least 2 magnetic field lines.";
    $("neutralMarkBtn").textContent = finding ? "Mark Neutral Point" : "Find Neutral Points";
}
function startFinding(){
    stopTrace();
    new Set(traced.children.map(m => m.userData.line)).forEach(l => { if(l && l.n >= 3) complete(l); });
    started = true; done = false; hideTip(); finding = true; pencil.visible = false; path = null;
}
function showDefaultNeutrals(){
    const on = $("showNeutral").checked, d = neutralDistance();
    markGroup.clear(); marks = [];
    if(on){
        startFinding();
        if(d === null){ $("showNeutral").checked = false; say("No neutral point for these values."); }
        else {
            marks = [1, -1].map(s => ({side:s, x:dir === 1 ? s * d * 100 : 0, z:dir === 1 ? 0 : s * d * 100}));
            say("Neutral points marked. Click Calculate M & P.");
        }
    } else say("Find the neutral points yourself with the compass.");
    buildNeutrals(); sync();
}

// ---- controls ----
function clearTraces(){ stopTrace(); traced.clear(); markGroup.clear(); marks = []; path = current = null; finding = false; byHand = 0; $("showNeutral").checked = false; pencil.visible = false; }
const saved = {};
function refresh(){
    if(traced.children.length) saved[dir] = {key:`${L},${M}`, meshes:[...traced.children]};
    dir = Number($("orientSelect").value);
    L = Number($("lenSlider").value) / 2;
    M = Number($("momSlider").value);
    clearTraces();
    const old = saved[dir];               // bring back this orientation's lines if the magnet is unchanged
    if(magnetOn && old && old.key === `${L},${M}`){ old.meshes.forEach(m => traced.add(m)); done = true; sync(); }
    if(compassOn && inMagnet(compass.position.x, compass.position.z, 1.7)) compass.position.set(4, 0, -dir * (L + 0.5));
    buildMagnet(); buildLines(); buildNeutrals(); sync();
}
["len", "mom"].forEach(k => {
    const slider = $(k + "Slider"), box = $(k + "Number");
    slider.addEventListener("input", () => { box.value = slider.value; refresh(); });
    box.addEventListener("change", () => { slider.value = box.value || slider.value; box.value = slider.value; refresh(); });
});
$("orientSelect").addEventListener("change", () => {
    shown.clear();
    refresh();
    if(magnetOn){ compass.position.set(4, 0, -dir * (L + 0.5)); say("Magnet turned. Trace the field lines yourself: click Mark Direction."); }
});
$("showLines").addEventListener("change", () => {
    if($("showLines").checked) magnetOn = true;
    buildMagnet(); buildLines();
});
$("magnetBtn").onclick = () => {
    magnetOn = true;
    compass.position.set(4, 0, -Number($("orientSelect").value) * (Number($("lenSlider").value) / 2 + 0.5));
    refresh(); say("Step 3: click Mark Direction.");
    guide("The compass is beside the north pole. Click <b>Mark Direction</b>. On either side of the magnet, draw at least 2 magnetic field lines.");
};
$("compassBtn").onclick = () => {
    compassOn = compass.visible = true;
    compass.position.set(8, 0, 0); sync();
    say("Step 2: click Place Magnet.");
    guide("The red end points to geographic <b>North</b>. Click <b>Place Magnet</b>.");
};
$("markBtn").onclick = () => { stopTrace(); mark(true); };
$("traceBtn").onclick = () => {
    if(!path) return say("Click Mark Direction first.");
    if(!tracing) tracing = setInterval(step, 250);
};
$("recordBtn").onclick = record;
$("showNeutral").addEventListener("change", showDefaultNeutrals);
$("neutralMarkBtn").onclick = () => {
    if(finding) return markNeutral();
    startFinding(); sync();
    say("Drag the compass until the needle keeps spinning, then click Mark Neutral Point.");
    guide("<b>Earth's field is now added.</b> Neutral points are where it cancels the magnet's field.");
};
$("resetBtn").onclick = () => {
    shown.clear(); lastStep = "";
    magnetOn = compassOn = compass.visible = false;
    $("orientSelect").value = "1"; $("showLines").checked = false;
    $("lenSlider").value = $("lenNumber").value = 8;
    $("momSlider").value = $("momNumber").value = 0.8;
    $("observation").textContent = "Waiting for experiment...";
    document.querySelectorAll(".fl-table td").forEach(td => td.textContent = "–");
    started = done = false; controls.reset(); refresh(); Object.keys(saved).forEach(k => delete saved[k]);   // Reset forgets saved lines
    traced.clear(); delete saved[1]; delete saved[-1]; sync(); say("Step 1: click Place Compass.");
};

// ---- apparatus tooltips (hidden once the experiment starts) ----
let started = false;
const tip = document.createElement("div");
tip.style.cssText = "position:absolute;display:none;pointer-events:none;z-index:5;max-width:220px;padding:6px 10px;border-radius:5px;background:#111;color:#fff;font-size:13px";
canvas.parentElement.appendChild(tip);
const hideTip = () => tip.style.display = "none";
function showTip(e){
    if(e.buttons) return hideTip();
    aim(e);
    const p = ray.ray.intersectPlane(plane, new THREE.Vector3());
    const hit = p && zones.find(q => Math.abs(p.x - q.x) < q.w && Math.abs(p.z - q.z) < q.d);
    let text = hit ? hit.text : "";
    if(text || started){ /* no apparatus tips once the experiment starts */ }
    else if(compassOn && ray.intersectObject(compass, true).length) text = "Compass needle: the red end shows the direction of the field.";
    else if(magnetOn && ray.intersectObject(magnet, true).length) text = `Bar magnet: length 2L = ${L * 2} cm.`;
    if(!text) return hideTip();
    const r = canvas.parentElement.getBoundingClientRect();
    tip.textContent = text; tip.style.display = "block";
    tip.style.left = Math.min(e.clientX - r.left + 14, r.width - 230) + "px"; tip.style.top = (e.clientY - r.top + 14) + "px";
}
canvas.addEventListener("pointermove", showTip);
["pointerdown", "pointerleave"].forEach(t => canvas.addEventListener(t, hideTip));

// ---- dragging the compass ----
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
let dragging = false, moved = false, start = null;
function aim(e){
    const r = canvas.getBoundingClientRect();
    mouse.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
    ray.setFromCamera(mouse, camera);
}
canvas.addEventListener("pointerdown", e => {
    aim(e);
    if(compassOn && ray.intersectObject(compass, true).length){
        dragging = true; moved = false;
        const g = ray.ray.intersectPlane(plane, new THREE.Vector3()) || compass.position;
        start = {px:e.clientX, py:e.clientY, dx:compass.position.x - g.x, dz:compass.position.z - g.z}; controls.enabled = false; stopTrace(); canvas.setPointerCapture(e.pointerId);
    }
});
canvas.addEventListener("pointermove", e => {
    if(!dragging || (!moved && Math.hypot(e.clientX - start.px, e.clientY - start.py) < 6)) return;
    moved = true;
    aim(e);
    const p = ray.ray.intersectPlane(plane, new THREE.Vector3());
    if(!p || Math.abs(p.x) > HALF - 2 || Math.abs(p.z) > HALF - 2 || inMagnet(p.x + start.dx, p.z + start.dz, 1.6)) return;
    let x = p.x + start.dx, z = p.z + start.dz;
    if(path){                                   // help the south end meet the last mark
        const f = field(x, z);
        if(Math.hypot(x - NEEDLE * f.x - path.x, z - NEEDLE * f.z - path.z) < GAP){
            for(let i = 0; i < 12; i++){ const g = field(x, z); x = path.x + NEEDLE * g.x; z = path.z + NEEDLE * g.z; }
        }
    }
    compass.position.set(x, 0, z);
    say(isWeak() ? "The needle is not settling: this is a neutral point." : "The needle shows the resultant field.");
});
canvas.addEventListener("pointerup", e => {
    if(!dragging || moved) return;
    aim(e);
    const p = ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.75), new THREE.Vector3());
    const n = end(1);
    if(p && Math.hypot(p.x - n.x, p.z - n.z) < 1) mark(true);
});
["pointerup", "pointercancel"].forEach(t => canvas.addEventListener(t, () => { dragging = false; controls.enabled = true; }));

$("menuBtn").onclick = () => $("procedureModal").classList.add("open");
$("closeModal").onclick = () => $("procedureModal").classList.remove("open");
$("procedureModal").onclick = e => { if(e.target.id === "procedureModal") e.target.classList.remove("open"); };
new ResizeObserver(() => {
    camera.aspect = canvas.clientWidth / canvas.clientHeight; camera.updateProjectionMatrix();
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
}).observe(canvas);

(function animate(){
    requestAnimationFrame(animate);
    if(compassOn) updateNeedle();
    controls.update();
    const t = performance.now() * 0.00012, up = new THREE.Vector3(0, 1, 0);
    flowing.forEach(f => {
        const u = (t + f.offset) % 1;
        f.a.position.copy(f.curve.getPointAt(u));
        f.a.quaternion.setFromUnitVectors(up, f.curve.getTangentAt(u));
    });
    renderer.render(scene, camera);
})();

sync();
say("Step 1: click Place Compass.");
guide("Click <b>Place Compass</b> to begin.");