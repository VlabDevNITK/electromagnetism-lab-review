"use strict";

const state = {
    powerOn: false,
    mode: "aiding",
    r1: 50,
    r2: 50,
    r: 100,
    L1: 0.12,
    L2: 0.08,
    couplingCoeff: 0.60,
    M: 0,
    LPrime: 0,
    LDoublePrime: 0,
    nullDetected: false,
    sensitivityHigh: true,
    observations: [],
    wiringComplete: false,
    selectedTerminal: null,
    connections: []
};

const COLORS = {
    background:  0x1a202c,
    tableWood:   0x522c0e,
    tableTop:    0x723e1b,
    board:       0x1e2329,
    boardEdge:   0x2d353f,
    black:       0x0d0f11,
    blackMatte:  0x181a1c,
    silver:      0xe0e6ea,
    silverDark:  0xb0b8c0,
    brass:       0xf5c31e,
    brassDark:   0xc49808,
    cream:       0xe4d9c3,
    copper:      0xc87533,
    copperShiny: 0xe8972e,
    red:         0xd42020,
    redBright:   0xff2222,
    redMaroon:   0x8b0000,
    green:       0x22c55e,
    yellow:      0xdab010,
    blueCase:    0x1a4b9e,
    blueDark:    0x143880,
    wireRed:     0xef4444,
    wireBlack:   0x111317,
    wireYellow:  0xe8b800,
    wireGreen:   0x10b981,
    displayOff:  0x0d0303,
    displayOn:   0x061409,
    oakLight:    0xc8883a,
    oakDark:     0x9a5e20,
    panelGrey:   0xd8dade,
    offWhite:    0xf0f0f2
};

let scene, camera, renderer, controls, apparatus, raycaster, mouse;
let detectorGroup, detectorDisplay, detectorValueText, detectorLamp;
let acSourceGroup, acDisplay, acLamp, acPowerSwitch;
let resistanceBoxGroup;
let plugMeshes = [];
let r1Group, r2Group, l1Group, l2Group;
let termNodeA, termNodeB, termNodeC, termNodeD;
let termAcOut1, termAcOut2;
let termDetPos, termDetNeg;
let termBoxA, termBoxB;
let wireMeshes = [];
let externalWireMeshes = [];
let currentFlowGroup = null;
let currentFlowParticles = [];
let connectionHighlight = [];
let l2Wire1 = null, l2Wire2 = null;
const targets = [];
const V3 = THREE.Vector3;
const TABLE_Y = -1.80;

function mat(color, roughness, metalness) {
    return new THREE.MeshStandardMaterial({
        color: color,
        roughness: roughness !== undefined ? roughness : 0.38,
        metalness: metalness !== undefined ? metalness : 0.18
    });
}

function addBox(parent, w, h, d, x, y, z, material) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
}

function addCyl(parent, rT, rB, height, x, y, z, material, seg) {
    seg = seg || 24;
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rT, rB, height, seg), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
}

function addSph(parent, r, x, y, z, material) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 16), material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
}

function getWorldPos(obj) {
    const p = new V3();
    if (obj) {
        obj.getWorldPosition(p);
    }
    return p;
}

function makeTex(pw, ph, drawFn) {
    const canvas = document.createElement("canvas");
    canvas.width = pw;
    canvas.height = ph;
    const ctx = canvas.getContext("2d");
    drawFn(ctx, pw, ph);
    const tex = new THREE.CanvasTexture(canvas);
    tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    return {
        texture: tex,
        canvas,
        ctx
    };
}

function panelPlane(parent, w, h, x, y, z, drawFn) {
    const { texture } = makeTex(
        Math.round(w * 256),
        Math.round(h * 256),
        drawFn
    );
    const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({
            map: texture,
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide
        })
    );
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
}

function createWireMesh(p1, p2, color, radius, sag) {
    color = color || COLORS.wireBlack;
    radius = radius || 0.045;
    sag = sag || 0.20;
    const s = new V3(p1.x, p1.y, p1.z);
    const e = new V3(p2.x, p2.y, p2.z);
    const m = s.clone().add(e).multiplyScalar(0.5);
    const minWireY = TABLE_Y + 0.12;
    m.y = Math.max(minWireY, m.y - sag);
    const curve = new THREE.QuadraticBezierCurve3(s, m, e);

    const geo = new THREE.TubeGeometry(curve, 32, radius, 10, false);
    const mesh = new THREE.Mesh(geo, mat(color, 0.30, 0.30));

    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.userData.curve = curve;

    return mesh;
}

function addWire(parent, p1, p2, color, radius, sag) {
    const mesh = createWireMesh(p1, p2, color, radius, sag);
    parent.add(mesh);
    wireMeshes.push(mesh);
    return mesh;
}

function reg(obj, label, action) {
    obj.userData.label = label;
    if (action) {
        obj.userData.action = action;
    }
    targets.push(obj);
}

function addBindingPost(parent, x, y, z, color, id, action) {
    const g = new THREE.Group();
    g.position.set(x, y, z);

    addCyl(g, 0.17, 0.17, 0.10, 0, 0, 0, mat(color, 0.25, 0.70), 6);
    addCyl(g, 0.07, 0.07, 0.22, 0, 0.16, 0, mat(COLORS.silver, 0.15, 0.90), 16);
    addCyl(g, 0.14, 0.14, 0.09, 0, 0.29, 0, mat(color, 0.20, 0.75), 24);
    addCyl(g, 0.05, 0.05, 0.07, 0, 0.34, 0, mat(COLORS.black, 0.5, 0.1), 16);

    parent.add(g);

    if (id) {
        reg(g, "Terminal " + id, action || undefined);
    }
    return g;
}

function createTable() {
    const t = new THREE.Group();
    addBox(t, 34, 1.30, 18, 0, TABLE_Y - 1.28, 0, mat(COLORS.tableWood, 0.62, 0.04));
    addBox(t, 34.5, 0.20, 18.5, 0, TABLE_Y - 0.61, 0, mat(COLORS.tableTop, 0.50, 0.07));
    apparatus.add(t);
}

function addTermNode(parent, x, z, id) {
    const g = new THREE.Group();
    g.position.set(x, TABLE_Y, z);

    addCyl(g, 0.22, 0.22, 0.12, 0, 0.06, 0, mat(COLORS.black, 0.30, 0.40), 24);
    addCyl(g, 0.10, 0.10, 0.20, 0, 0.22, 0, mat(COLORS.silver, 0.15, 0.85), 20);

    parent.add(g);

    reg(g, "Node " + id, () => handleTermClick(id, g));
    return g;
}

function getColorBands(ohms) {
    const CM = {
        0: 0x111111, 1: 0x7c3f00, 2: 0xd92b2b, 3: 0xe67e22, 4: 0xf1c40f,
        5: 0x27ae60, 6: 0x2980b9, 7: 0x8e44ad, 8: 0x7f8c8d, 9: 0xecf0f1
    };
    const GOLD = 0xd4af37;

    if (ohms <= 0) return [CM[0], CM[0], CM[0], GOLD];

    let d1, d2, mult;
    if (ohms < 10) {
        d1 = 0;
        d2 = Math.floor(ohms);
        mult = 0;
    } else {
        const s = Math.round(ohms).toString();
        d1 = parseInt(s[0]);
        d2 = parseInt(s[1] || "0");
        mult = s.length - 2;
    }

    return [CM[d1] ?? CM[1], CM[d2] ?? CM[0], CM[mult] ?? CM[0], GOLD];
}

function addResistor(parent, a, b, name, value) {
    const g = new THREE.Group();
    const start = new V3(a.x, a.y, a.z);
    const end = new V3(b.x, b.y, b.z);
    const dir = end.clone().sub(start);
    const len = dir.length();
    const unit = dir.clone().normalize();
    const cen = start.clone().add(end).multiplyScalar(0.5);
    const quat = new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), unit);

    const bL = Math.min(1.5, len * 0.46);
    const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.21, 0.21, bL, 24),
        mat(COLORS.cream, 0.42, 0.04)
    );
    body.position.copy(cen);
    body.quaternion.copy(quat);
    g.add(body);

    [-bL / 2, bL / 2].forEach(off => {
        const cap = new THREE.Mesh(
            new THREE.SphereGeometry(0.22, 18, 12),
            mat(COLORS.cream, 0.42, 0.04)
        );
        cap.position.copy(cen.clone().add(unit.clone().multiplyScalar(off)));
        cap.scale.set(1, 0.5, 1);
        g.add(cap);
    });

    const bands = getColorBands(value);
    const bMeshes = [];

    for (let i = 0; i < 4; i++) {
        const bm = new THREE.Mesh(
            new THREE.CylinderGeometry(0.225, 0.225, 0.075, 24),
            mat(bands[i], 0.28, 0.08)
        );
        bm.position.copy(cen.clone().add(unit.clone().multiplyScalar(-bL * 0.30 + i * bL * 0.20)));
        bm.quaternion.copy(quat);
        g.add(bm);
        bMeshes.push(bm);
    }

    g.userData.bandMeshes = bMeshes;
    const lo = bL / 2 + 0.04;

    addWire(g, start, cen.clone().add(unit.clone().multiplyScalar(-lo)), COLORS.silver, 0.038, 0.04);
    addWire(g, cen.clone().add(unit.clone().multiplyScalar(lo)), end, COLORS.silver, 0.038, 0.04);

    parent.add(g);
    reg(g, `${name} Resistor`);
    return g;
}

function addCoil(parent, a, b, name, value) {
    const g = new THREE.Group();
    const start = new V3(a.x, a.y, a.z);
    const end = new V3(b.x, b.y, b.z);
    const dir = end.clone().sub(start);
    const len = dir.length();
    const unit = dir.clone().normalize();
    const cen = start.clone().add(end).multiplyScalar(0.5);
    const quat = new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), unit);

    const cL = len * 0.50;
    const R = 0.38;

    [-cL / 2, cL / 2].forEach(off => {
        const fl = new THREE.Mesh(
            new THREE.CylinderGeometry(R + 0.08, R + 0.08, 0.07, 32),
            mat(COLORS.blackMatte, 0.30, 0.25)
        );
        fl.position.copy(cen.clone().add(unit.clone().multiplyScalar(off)));
        fl.quaternion.copy(quat);
        g.add(fl);
    });

    const pts = [];
    for (let i = 0; i <= 520; i++) {
        const t = i / 520;
        const ax = -cL / 2 + t * cL;
        const ang = t * Math.PI * 2 * 24;
        const lc = new V3(Math.cos(ang) * R, ax, Math.sin(ang) * R);
        lc.applyQuaternion(quat);
        pts.push(cen.clone().add(lc));
    }

    const cm = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 460, 0.047, 10, false),
        mat(COLORS.copper, 0.16, 0.88)
    );
    cm.castShadow = false;
    g.add(cm);

    addWire(g, start, cen.clone().add(unit.clone().multiplyScalar(-cL / 2)), COLORS.copperShiny, 0.042, 0.08);
    addWire(g, cen.clone().add(unit.clone().multiplyScalar(cL / 2)), end, COLORS.copperShiny, 0.042, 0.08);

    parent.add(g);
    reg(g, `${name} Coil`);
    return g;
}

function createResistanceBox(x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    const woodH = 0.95;
    const woodY = TABLE_Y + woodH / 2 + 0.01;
    const woodTop = TABLE_Y + woodH + 0.01;
    const plateH = 0.22;
    const plateY = woodTop + plateH / 2;

    addBox(g, 6.40, 0.12, 3.70, 0, TABLE_Y + 0.06, 0, mat(COLORS.oakDark, 0.50, 0.04));
    addBox(g, 6.10, woodH - 0.10, 3.45, 0, woodY + 0.05, 0, mat(COLORS.oakLight, 0.45, 0.04));

    [-3.05, 3.05].forEach(xo => {
        addBox(g, 0.06, woodH - 0.10, 3.45, xo, woodY + 0.05, 0, mat(COLORS.oakDark, 0.55, 0.04));
    });

    addBox(g, 6.00, plateH, 3.35, 0, plateY, 0, mat(COLORS.blackMatte, 0.25, 0.35));

    [[-2.75, -1.45], [2.75, -1.45], [-2.75, 1.45], [2.75, 1.45]].forEach(([sx, sz]) => {
        addCyl(g, 0.08, 0.08, 0.04, sx, plateY + plateH / 2 + 0.02, sz, mat(COLORS.silverDark, 0.2, 0.8), 16);
    });

    const topTex = makeTex(2048, 1024, (ctx, W, H) => {
        ctx.fillStyle = "#0c0e10";
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 6;
        ctx.strokeRect(24, 24, W - 48, H - 48);
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 56px Arial, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("RESISTANCE BOX", W / 2, 78);
        ctx.font = "bold 44px Arial, sans-serif";
        ctx.fillText("CONSTANTAN COILS", W / 2, H - 42);

        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(W / 2 - 280, H - 32);
        ctx.lineTo(W / 2 + 280, H - 32);
        ctx.stroke();

        ctx.font = "bold 42px Arial, sans-serif";
        ctx.textAlign = "center";
        const letters = ["O", "U", "T", "P", "U", "T"];
        letters.forEach((ch, idx) => {
            ctx.fillText(ch, 70, 310 + idx * 52);
        });

        ctx.font = "bold 52px Arial, sans-serif";
        ctx.textAlign = "left";
        ctx.fillText("A", 140, 340);
        ctx.fillText("B", 140, 700);

        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(180, 335); ctx.lineTo(310, 335); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(180, 695); ctx.lineTo(310, 695); ctx.stroke();

        function drawResistor(x1, x2, y) {
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 4;
            ctx.beginPath();
            const segs = 6, amp = 20, dx = (x2 - x1) / segs;
            ctx.moveTo(x1, y);
            for (let i = 1; i <= segs; i++) {
                ctx.lineTo(x1 + i * dx, y + (i % 2 === 0 ? -amp : amp));
            }
            ctx.lineTo(x2, y);
            ctx.stroke();
        }

        function drawArrowUp(x, yBot, yTop) {
            ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 4;
            ctx.beginPath(); ctx.moveTo(x, yBot); ctx.lineTo(x, yTop); ctx.lineTo(x - 14, yTop + 22);
            ctx.moveTo(x, yTop); ctx.lineTo(x + 14, yTop + 22); ctx.stroke();
        }

        function drawArrowDown(x, yTop, yBot) {
            ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 4;
            ctx.beginPath(); ctx.moveTo(x, yTop); ctx.lineTo(x, yBot); ctx.lineTo(x - 14, yBot - 22);
            ctx.moveTo(x, yBot); ctx.lineTo(x + 14, yBot - 22); ctx.stroke();
        }

        const gapTexX = [450, 750, 1050, 1350, 1650];
        const topVals = ["500", "200", "200", "100", "50"];
        ctx.font = "bold 54px Arial, sans-serif";
        ctx.textAlign = "center";

        gapTexX.forEach((gx, i) => {
            drawResistor(gx - 120, gx + 120, 210);
            drawArrowDown(gx, 210, 265);
            ctx.fillStyle = "#ffffff";
            ctx.fillText(topVals[i], gx, 175);
        });

        const botVals = ["100", "50", "20", "20", "10"];
        gapTexX.forEach((gx, i) => {
            drawResistor(gx - 120, gx + 120, 810);
            drawArrowUp(gx, 810, 755);
            ctx.fillStyle = "#ffffff";
            ctx.fillText(botVals[i], gx, 885);
        });

        ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(1820, 335); ctx.lineTo(1890, 335); ctx.lineTo(1890, 430); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(1890, 430);
        const ySegs = 6, yAmp = 20, yDy = (590 - 430) / ySegs;
        for (let i = 1; i <= ySegs; i++) {
            ctx.lineTo(1890 + (i % 2 === 0 ? -yAmp : yAmp), 430 + i * yDy);
        }
        ctx.lineTo(1890, 590); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(1890, 590); ctx.lineTo(1890, 695); ctx.lineTo(1820, 695); ctx.stroke();
        ctx.font = "bold 52px Arial, sans-serif";
        ctx.textAlign = "left";
        ctx.fillText("10", 1920, 525);
    }).texture;

    const topFace = new THREE.Mesh(
        new THREE.PlaneGeometry(5.88, 3.25),
        new THREE.MeshBasicMaterial({
            map: topTex,
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide
        })
    );
    topFace.rotation.x = -Math.PI / 2;
    topFace.position.set(0, plateY + plateH / 2 + 0.003, 0);
    g.add(topFace);

    const blockH = 0.24, blockD = 0.54, blockW = 0.48;
    const blockY = plateY + plateH / 2 + blockH / 2 + 0.005;
    const xBlockCenters = [-1.75, -1.05, -0.35, 0.35, 1.05, 1.75];
    const zRows = [-0.55, 0.55];
    const topRowValues = [500, 200, 200, 100, 50];
    const botRowValues = [100, 50, 20, 20, 10];

    plugMeshes = [];

    zRows.forEach((rz, rowIdx) => {
        const rowValues = rowIdx === 0 ? topRowValues : botRowValues;

        xBlockCenters.forEach(bx => {
            addBox(g, blockW, blockH, blockD, bx, blockY, rz, mat(COLORS.brass, 0.16, 0.90));
        });

        for (let gi = 0; gi < 5; gi++) {
            const gapX = (xBlockCenters[gi] + xBlockCenters[gi + 1]) / 2;
            const plugVal = rowValues[gi];

            addCyl(g, 0.075, 0.052, blockH + 0.02, gapX, blockY, rz, mat(0x281e05, 0.5, 0.3), 16);

            const pg = new THREE.Group();
            pg.position.set(gapX, blockY + blockH / 2, rz);

            const pin = new THREE.Mesh(
                new THREE.CylinderGeometry(0.072, 0.050, 0.26, 20),
                mat(COLORS.brass, 0.15, 0.90)
            );
            pin.position.y = -0.10;
            pg.add(pin);

            const collar = new THREE.Mesh(
                new THREE.CylinderGeometry(0.09, 0.09, 0.06, 20),
                mat(0x111315, 0.30, 0.20)
            );
            collar.position.y = 0.04;
            pg.add(collar);

            const head = new THREE.Mesh(
                new THREE.CylinderGeometry(0.14, 0.125, 0.24, 24),
                mat(COLORS.blackMatte, 0.26, 0.15)
            );
            head.scale.set(1.55, 1.0, 0.88);
            head.position.y = 0.18;
            pg.add(head);

            const dome = new THREE.Mesh(
                new THREE.SphereGeometry(0.14, 20, 14),
                mat(COLORS.blackMatte, 0.26, 0.15)
            );
            dome.scale.set(1.55, 0.45, 0.88);
            dome.position.y = 0.30;
            pg.add(dome);

            pg.rotation.y = rowIdx === 0 ? 0.15 : -0.15;
            pg.userData = {
                col: gi,
                row: rowIdx,
                value: plugVal,
                baseY: blockY + blockH / 2,
                liftedY: blockY + blockH / 2 + 0.34,
                isLifted: false
            };

            g.add(pg);
            plugMeshes.push(pg);
            reg(pg, `${plugVal} Ω Plug Key Knob`, () => togglePlug(pg));
        }
    });

    const rightX = xBlockCenters[5];
    const uBendZ = 0;
    const uBendD = zRows[1] - zRows[0];

    addBox(g, blockW, blockH, uBendD, rightX, blockY, uBendZ, mat(COLORS.brass, 0.16, 0.90));

    function addDualDiscPost(parent, px, pz, id, action) {
        const pg = new THREE.Group();
        pg.position.set(px, plateY + plateH / 2, pz);

        addCyl(pg, 0.075, 0.075, 0.46, 0, 0.23, 0, mat(COLORS.silver, 0.15, 0.90), 16);
        addCyl(pg, 0.22, 0.22, 0.08, 0, 0.12, 0, mat(COLORS.silver, 0.15, 0.90), 24);
        addCyl(pg, 0.22, 0.22, 0.08, 0, 0.28, 0, mat(COLORS.silver, 0.15, 0.90), 24);
        addSph(pg, 0.08, 0, 0.46, mat(COLORS.silver, 0.15, 0.90));

        parent.add(pg);
        if (id) reg(pg, "Terminal " + id, action);
        return pg;
    }

    const postX = -2.35;
    termBoxA = addDualDiscPost(g, postX, zRows[0], "BOX_A", () => handleTermClick("BOX_A", termBoxA));
    termBoxB = addDualDiscPost(g, postX, zRows[1], "BOX_B", () => handleTermClick("BOX_B", termBoxB));

    addBox(g, Math.abs(xBlockCenters[0] - postX) + 0.10, 0.08, 0.30, (postX + xBlockCenters[0]) / 2, blockY - blockH / 2 + 0.04, zRows[0], mat(COLORS.brass, 0.16, 0.90));
    addBox(g, Math.abs(xBlockCenters[0] - postX) + 0.10, 0.08, 0.30, (postX + xBlockCenters[0]) / 2, blockY - blockH / 2 + 0.04, zRows[1], mat(COLORS.brass, 0.16, 0.90));

    apparatus.add(g);
    resistanceBoxGroup = g;
    reg(g, "Constantan Resistance Box (1Ω – 500Ω)");
    return g;
}

function togglePlug(pg) {
    pg.userData.isLifted = !pg.userData.isLifted;
    pg.position.y = pg.userData.isLifted ? pg.userData.liftedY : pg.userData.baseY;

    let totalR = 0;
    plugMeshes.forEach(p => {
        if (p.userData.isLifted) totalR += p.userData.value;
    });

    state.r = Math.max(1, Math.min(500, totalR));
    state.nullDetected = false;
    updateAll();

    showPopup(
        pg.userData.isLifted
            ? `${pg.userData.value} Ω Plug PULLED OUT | Total R = ${state.r} Ω`
            : `${pg.userData.value} Ω Plug INSERTED | Total R = ${state.r} Ω`
    );
}

function setupExactResistanceControl() {
    const slider = document.getElementById("angleSlider");
    const value = document.getElementById("angleValue");
    if (!slider) return;

    slider.min = "1";
    slider.max = "500";
    slider.step = "1";

    slider.addEventListener("input", () => {
        const r = Math.round(Number(slider.value));
        state.r = Math.max(1, Math.min(500, r));
        state.nullDetected = false;
        if (value) value.textContent = state.r + " Ω";
        updateAll();
    });
}

function syncResistancePlugs() {
    let temp = state.r;
    const sorted = [...plugMeshes].sort((a, b) => b.userData.value - a.userData.value);

    sorted.forEach(p => {
        if (temp >= p.userData.value && !p.userData.isLifted) {
            p.userData.isLifted = true;
            p.position.y = p.userData.liftedY;
            temp -= p.userData.value;
        } else if (temp < p.userData.value && p.userData.isLifted) {
            p.userData.isLifted = false;
            p.position.y = p.userData.baseY;
        }
    });
}

function createACSource(x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    const bodyH = 1.55;
    const bodyCY = TABLE_Y + 0.01 + bodyH / 2;
    const bodyW = 4.60;
    const bodyD = 2.60;
    const panelZ = bodyD / 2 + 0.02;

    addBox(g, bodyW, bodyH, bodyD, 0, bodyCY, 0, mat(0x1f2428, 0.35, 0.30));
    addBox(g, bodyW, 0.08, bodyD, 0, TABLE_Y + 0.01 + bodyH + 0.04, 0, mat(0x16191c, 0.40, 0.25));
    addBox(g, bodyW - 0.20, bodyH - 0.10, 0.07, 0, bodyCY, panelZ, mat(COLORS.panelGrey, 0.42, 0.06));

    const panelTex = makeTex(1024, 512, (ctx, W, H) => {
        ctx.fillStyle = "#d8dade"; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = "#111111"; ctx.font = "bold 30px Arial"; ctx.textAlign = "left";
        ctx.fillText("IEC", 22, 44); ctx.font = "14px Arial"; ctx.fillText("INDUSTRIAL EQUIPMENT CO.", 22, 62);
        ctx.font = "bold 34px Arial"; ctx.textAlign = "center"; ctx.fillText("D.C.", 310, 110);
        ctx.font = "20px Arial"; ctx.fillText("+ LOAD  −", 310, 145); ctx.fillText("10 AMP. MAX.", 310, 172);
        ctx.fillStyle = "#555555"; ctx.font = "15px Arial"; ctx.fillText("OVERLOAD PROTECTED", 310, 198);
        ctx.fillStyle = "#111111"; ctx.font = "bold 34px Arial"; ctx.fillText("A.C.", 310, 308);
        ctx.font = "24px Arial"; ctx.fillText("~ ~", 310, 348); ctx.font = "bold 34px Arial"; ctx.fillText("VOLTS", 820, 85);
        ctx.font = "20px Arial";
        ["2", "4", "6", "8", "10", "12"].forEach((n, i) => {
            const angle = -Math.PI * 0.82 + i * (Math.PI * 1.64 / 5);
            ctx.fillText(n, 820 + Math.cos(angle) * 110, 305 + Math.sin(angle) * 110);
        });
        ctx.font = "bold 22px Arial"; ctx.textAlign = "left"; ctx.fillText("ON", 34, 338); ctx.fillText("OFF", 30, 385);
        ctx.font = "16px Arial"; ctx.textAlign = "center"; ctx.fillStyle = "#888888";
        ctx.fillText("INPUT: 220/240V AC 50/60Hz", W / 2, H - 18);
    }).texture;

    const pf = new THREE.Mesh(
        new THREE.PlaneGeometry(bodyW - 0.30, bodyH - 0.16),
        new THREE.MeshBasicMaterial({ map: panelTex, transparent: true, depthWrite: false })
    );
    pf.position.set(0, bodyCY, panelZ + 0.06);
    g.add(pf);

    acPowerSwitch = addBox(g, 0.28, 0.54, 0.12, -1.82, bodyCY - 0.32, panelZ + 0.05, mat(COLORS.red, 0.22, 0.45));
    reg(acPowerSwitch, "Power Supply ON/OFF Rocker Switch", togglePower);

    const dcR = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.18, 20), mat(COLORS.redBright, 0.22, 0.60));
    dcR.rotation.x = Math.PI / 2; dcR.position.set(-0.25, bodyCY + 0.38, panelZ + 0.04); g.add(dcR);

    const dcB = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.18, 20), mat(COLORS.black, 0.22, 0.60));
    dcB.rotation.x = Math.PI / 2; dcB.position.set(0.25, bodyCY + 0.38, panelZ + 0.04); g.add(dcB);

    termAcOut1 = new THREE.Group();
    termAcOut1.position.set(-0.28, bodyCY - 0.10, panelZ + 0.04);
    const s1 = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.18, 20), mat(COLORS.yellow, 0.22, 0.70));
    s1.rotation.x = Math.PI / 2; termAcOut1.add(s1); g.add(termAcOut1);
    reg(termAcOut1, "AC Output Terminal 1 (~)", () => handleTermClick("AC_1", termAcOut1));

    termAcOut2 = new THREE.Group();
    termAcOut2.position.set(0.28, bodyCY - 0.10, panelZ + 0.04);
    const s2 = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.18, 20), mat(COLORS.yellow, 0.22, 0.70));
    s2.rotation.x = Math.PI / 2; termAcOut2.add(s2); g.add(termAcOut2);
    reg(termAcOut2, "AC Output Terminal 2 (~)", () => handleTermClick("AC_2", termAcOut2));

    const kBase = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.07, 36), mat(0x333333, 0.35, 0.30));
    kBase.rotation.x = Math.PI / 2; kBase.position.set(1.60, bodyCY + 0.06, panelZ + 0.04); g.add(kBase);

    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.14, 32), mat(COLORS.blackMatte, 0.25, 0.40));
    knob.rotation.x = Math.PI / 2; knob.position.set(1.60, bodyCY + 0.06, panelZ + 0.12); g.add(knob);

    addBox(g, 0.04, 0.30, 0.02, 1.60, bodyCY + 0.24, panelZ + 0.20, mat(0xdddddd, 0.3, 0.5));
    reg(knob, "Voltage Selector Knob (2V – 12V)");

    acLamp = addSph(g, 0.10, -1.82, bodyCY + 0.38, panelZ + 0.10, mat(COLORS.displayOff, 0.2, 0.1));
    addBox(g, 0.82, 0.28, 0.06, 0, bodyCY + 0.64, panelZ + 0.03, mat(COLORS.black, 0.2, 0.4));

    acDisplay = panelPlane(g, 0.75, 0.24, 0, bodyCY + 0.64, panelZ + 0.09, (ctx, W, H) => {
        ctx.fillStyle = "#0d0d0d"; ctx.fillRect(0, 0, W, H);
        ctx.font = `bold ${Math.round(H * 0.56)}px monospace`;
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillStyle = "#444444"; ctx.fillText("0.0V", W / 2, H / 2);
    });

    g.rotation.y = Math.PI / 9;
    apparatus.add(g);
    acSourceGroup = g;
    reg(g, "IEC Low Voltage Power Supply (AC/DC)");
    return g;
}

function refreshACDisplay() {
    if (!acDisplay || !acDisplay.material) return;
    const on = state.powerOn;
    const newTex = makeTex(256, 80, (ctx, W, H) => {
        ctx.fillStyle = on ? "#061409" : "#0d0d0d";
        ctx.fillRect(0, 0, W, H);
        ctx.font = `bold ${Math.round(H * 0.56)}px monospace`;
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillStyle = on ? "#32d66c" : "#444444";
        ctx.fillText(on ? "12.0V" : "0.0V", W / 2, H / 2);
    }).texture;

    if (acDisplay.material.map) acDisplay.material.map.dispose();
    acDisplay.material.map = newTex;
    acDisplay.material.needsUpdate = true;
}

function createNullDetector(x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    const bodyH = 1.45;
    const bodyCY = TABLE_Y + 0.01 + bodyH / 2;
    const bodyW = 4.20;
    const bodyD = 2.40;
    const panelZ = bodyD / 2 + 0.02;

    addBox(g, bodyW, bodyH, bodyD, 0, bodyCY, 0, mat(COLORS.blueCase, 0.32, 0.22));
    addBox(g, bodyW, 0.07, bodyD, 0, TABLE_Y + 0.01 + bodyH + 0.035, 0, mat(COLORS.blueDark, 0.40, 0.20));
    addBox(g, bodyW, bodyH, 0.07, 0, bodyCY, bodyD / 2 - 0.06, mat(COLORS.blueDark, 0.35, 0.18));

    const panelW = bodyW - 0.30;
    const panelH = bodyH - 0.16;
    addBox(g, panelW, panelH, 0.07, 0, bodyCY, panelZ, mat(COLORS.offWhite, 0.45, 0.05));

    const panelTex = makeTex(1024, 512, (ctx, W, H) => {
        ctx.fillStyle = "#f0f0f2"; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = "#1a4b9e"; ctx.fillRect(0, 0, W, 60);
        ctx.fillStyle = "#ffffff"; ctx.font = "bold italic 36px Georgia, serif"; ctx.textAlign = "left";
        ctx.fillText("Ω OMEGA", 12, 44);
        ctx.fillStyle = "#111111"; ctx.font = "bold 27px Arial"; ctx.textAlign = "center";
        ctx.fillText("DIGITAL ELECTRONIC D.C.", W / 2, 95);
        ctx.fillText("NULL DETECTOR", W / 2, 128);
        ctx.font = "20px Arial"; ctx.fillText("TYPE DND-023", W / 2, 158);
        ctx.textAlign = "left"; ctx.font = "bold 20px Arial";
        ctx.fillText("POWER", 26, 218); ctx.fillText("FUSE", 26, 242); ctx.fillText("100mA", 26, 266);
        ctx.fillText("OFF", 28, 326); ctx.fillText("ON", 28, 358);
        ctx.font = "15px Arial"; ctx.fillStyle = "#555555"; ctx.fillText("230V AC 50Hz", 18, 460);
        ctx.fillStyle = "#111111"; ctx.font = "bold 21px Arial"; ctx.textAlign = "right";
        ctx.fillText("SENSITIVITY", W - 22, 218);
        ctx.font = "19px Arial"; ctx.fillText("LOW    HIGH", W - 22, 358);
        ctx.textAlign = "center"; ctx.font = "bold 22px Arial";
        ctx.fillStyle = "#800000"; ctx.fillText("+", W * 0.37, H - 28);
        ctx.fillStyle = "#111111"; ctx.fillText("−", W * 0.63, H - 28);
        ctx.strokeStyle = "#cccccc"; ctx.lineWidth = 3; ctx.strokeRect(3, 3, W - 6, H - 6);
    }).texture;

    const pf = new THREE.Mesh(
        new THREE.PlaneGeometry(panelW - 0.10, panelH - 0.08),
        new THREE.MeshBasicMaterial({ map: panelTex, transparent: true, depthWrite: false })
    );
    pf.position.set(0, bodyCY, panelZ + 0.06);
    g.add(pf);

    const dX = 0.78, dY = bodyCY + 0.30, dZ = panelZ + 0.05;
    addBox(g, 1.90, 0.46, 0.08, dX, dY, dZ, mat(COLORS.black, 0.18, 0.45));
    detectorDisplay = addBox(g, 1.72, 0.34, 0.04, dX, dY, dZ + 0.06, mat(COLORS.displayOff, 0.18, 0.05));

    detectorValueText = panelPlane(g, 1.68, 0.30, dX, dY, dZ + 0.12, (ctx, W, H) => {
        ctx.fillStyle = "#080202"; ctx.fillRect(0, 0, W, H);
        ctx.font = `bold ${Math.round(H * 0.62)}px monospace`;
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillStyle = "#ff2222"; ctx.fillText("OFF", W / 2, H / 2);
    });

    const fX = -1.35, fY = bodyCY + 0.20, fZ = panelZ + 0.07;
    const fuseCap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.14, 24), mat(COLORS.red, 0.22, 0.45));
    fuseCap.rotation.x = Math.PI / 2; fuseCap.position.set(fX, fY, fZ + 0.04); g.add(fuseCap);

    const fuseRing = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.03, 12, 32), mat(COLORS.silver, 0.15, 0.80));
    fuseRing.position.set(fX, fY, fZ + 0.02); g.add(fuseRing);

    addBox(g, 0.22, 0.38, 0.12, fX, bodyCY - 0.18, panelZ + 0.04, mat(0x444444, 0.30, 0.20));

    const tLever = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.24, 14), mat(COLORS.silver, 0.15, 0.85));
    tLever.rotation.z = Math.PI / 4;
    tLever.position.set(fX, bodyCY - 0.04, panelZ + 0.12);
    g.add(tLever);
    reg(tLever, "Null Detector ON/OFF Toggle", togglePower);

    const sX = 1.28, sY = bodyCY - 0.06;
    addBox(g, 0.65, 0.10, 0.12, sX, sY, panelZ + 0.04, mat(0x555555, 0.35, 0.20));

    const sKnob = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.22, 0.14), mat(COLORS.silver, 0.18, 0.70));
    sKnob.position.set(sX - 0.18, sY, panelZ + 0.10);
    g.add(sKnob);

    reg(sKnob, "Sensitivity Switch (LOW / HIGH)", () => {
        state.sensitivityHigh = !state.sensitivityHigh;
        sKnob.position.x = state.sensitivityHigh ? sX + 0.18 : sX - 0.18;
        updateDetector();
        showPopup("Null Detector Sensitivity: " + (state.sensitivityHigh ? "HIGH" : "LOW"));
    });

    detectorLamp = addSph(g, 0.09, dX - 1.10, dY, dZ + 0.10, mat(COLORS.displayOff, 0.2, 0.1));

    const bpY = TABLE_Y + 0.30;
    const bpZ = panelZ + 0.14;

    termDetPos = addBindingPost(g, -0.50, bpY, bpZ, COLORS.redMaroon, "DET_POS", () => handleTermClick("DET_POS", termDetPos));
    termDetNeg = addBindingPost(g, 0.50, bpY, bpZ, COLORS.black, "DET_NEG", () => handleTermClick("DET_NEG", termDetNeg));

    apparatus.add(g);
    detectorGroup = g;
    reg(g, "Omega DND-023 Digital DC Null Detector");
    return g;
}

function updateDetector() {
    if (!detectorDisplay) return;

    const target = balanceTarget();
    const error = Math.abs(state.r - target);

    state.nullDetected = state.powerOn && state.wiringComplete && error <= 8;

    detectorDisplay.material.color.setHex(
        state.powerOn
            ? (state.nullDetected ? COLORS.displayOn : 0x3a0808)
            : COLORS.displayOff
    );

    if (detectorLamp) {
        detectorLamp.material.color.setHex(
            state.nullDetected ? COLORS.green : (state.powerOn ? COLORS.redBright : 0x1c0505)
        );
    }

    if (detectorValueText) {
        const txt = !state.powerOn
            ? "OFF"
            : (state.nullDetected
                ? "0.000"
                : (error * 0.012 * (state.sensitivityHigh ? 2.0 : 1.0)).toFixed(3));

        const txtCol = state.nullDetected ? "#32ff70" : "#ff3333";
        const bgCol = state.powerOn ? (state.nullDetected ? "#061409" : "#160404") : "#080202";

        const newTex = makeTex(512, 100, (ctx, W, H) => {
            ctx.fillStyle = bgCol; ctx.fillRect(0, 0, W, H);
            ctx.font = `bold ${Math.round(H * 0.62)}px monospace`;
            ctx.textAlign = "center"; ctx.textBaseline = "middle";
            ctx.fillStyle = txtCol; ctx.fillText(txt, W / 2, H / 2);
        }).texture;

        if (detectorValueText.material.map) detectorValueText.material.map.dispose();
        detectorValueText.material.map = newTex;
        detectorValueText.material.needsUpdate = true;
    }

    const cm = document.getElementById("cmReading");
    const inch = document.getElementById("inchReading");

    if (cm) {
        cm.textContent = state.powerOn
            ? (state.nullDetected ? "Null detector : NULL (Balanced)" : "Null detector : ACTIVE")
            : "Null detector : OFF";
    }

    if (inch) {
        inch.textContent = state.mode === "aiding" ? "Mode : Aiding Coupling" : "Mode : Opposing Coupling";
    }

    renderMagnifierCanvas();
}

function renderMagnifierCanvas() {
    const mc = document.getElementById("magnifierCanvas");
    if (!mc) return;

    const ctx = mc.getContext("2d");
    const W = mc.width;
    const H = mc.height;

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "#0f1318"; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#94a3b8"; ctx.font = "bold 11px Arial"; ctx.textAlign = "left";
    ctx.fillText("OMEGA DND-023 NULL DETECTOR", 8, 18);

    const target = balanceTarget();
    const error = Math.abs(state.r - target);
    const txt = !state.powerOn
        ? "OFF"
        : (state.nullDetected ? "0.000 V" : (error * 0.012).toFixed(3) + " V");

    ctx.fillStyle = state.powerOn ? (state.nullDetected ? "#061409" : "#1c0404") : "#100808";
    ctx.fillRect(12, 26, 216, 54);

    ctx.fillStyle = state.powerOn ? (state.nullDetected ? "#32ff70" : "#ff4444") : "#cc2222";
    ctx.font = "bold 26px monospace"; ctx.textAlign = "center";
    ctx.fillText(txt, 120, 62);

    ctx.font = "11px Arial"; ctx.fillStyle = "#64748b";
    ctx.fillText("Target R ≈ " + target + " Ω  |  R = " + state.r + " Ω", 120, 100);
}

function createBridge() {
    const y = TABLE_Y + 0.12;
    const A = { x: 0.0, y, z: -3.2 };
    const C = { x: -4.2, y, z: 0.2 };
    const D = { x: 4.2, y, z: 0.2 };
    const B = { x: 0.0, y, z: 3.6 };

    termNodeA = addTermNode(apparatus, A.x, A.z, "NODE_A");
    termNodeB = addTermNode(apparatus, B.x, B.z, "NODE_B");
    termNodeC = addTermNode(apparatus, C.x, C.z, "NODE_C");
    termNodeD = addTermNode(apparatus, D.x, D.z, "NODE_D");

    r1Group = addResistor(apparatus, C, A, "R1", state.r1);
    l1Group = addCoil(apparatus, A, D, "L1", state.L1);
    l2Group = addCoil(apparatus, C, B, "L2", state.L2);
    r2Group = addResistor(apparatus, B, D, "R2", state.r2);

    createNullDetector(0, -6.5);
    createACSource(-8.8, 0.5);
    createResistanceBox(8.8, 0.5);

    state.connections = [];
    state.wiringComplete = false;
}

function clearExternalWires() {
    externalWireMeshes.forEach(mesh => {
        if (mesh.parent) mesh.parent.remove(mesh);
        if (mesh.geometry) mesh.geometry.dispose();
        if (mesh.material) mesh.material.dispose();
    });
    externalWireMeshes = [];
}

function getTerminalConnectionPoint(id) {
    const objMap = {
        AC_1: termAcOut1, AC_2: termAcOut2,
        DET_POS: termDetPos, DET_NEG: termDetNeg,
        BOX_A: termBoxA, BOX_B: termBoxB,
        NODE_A: termNodeA, NODE_B: termNodeB, NODE_C: termNodeC, NODE_D: termNodeD
    };

    const obj = objMap[id];
    if (!obj) return null;

    const p = getWorldPos(obj);
    if (id === "DET_POS" || id === "DET_NEG") {
        p.y += 0.34;
    } else if (id === "BOX_A" || id === "BOX_B") {
        p.y += 0.46;
    } else if (id.startsWith("NODE_")) {
        p.y += 0.30;
    }
    return p;
}

function createFrontRoutedWire(p1, p2, color) {
    const start = p1.clone();
    const end = p2.clone();

    const isBoxWire = Math.abs(start.x - 8.8) < 3.8 || Math.abs(end.x - 8.8) < 3.8;
    const isDetectorWire = Math.abs(start.x - 4.8) < 2.2 || Math.abs(end.x - 4.8) < 2.2;

    const frontZ = isBoxWire ? 3.15 : (isDetectorWire ? 2.65 : Math.max(start.z, end.z) + 0.85);
    const highY = isBoxWire ? TABLE_Y + 1.62 : TABLE_Y + 0.62;

    const startLiftY = isBoxWire ? Math.max(start.y + 0.12, highY) : highY;
    const endLiftY = isBoxWire ? Math.max(end.y + 0.12, highY) : highY;

    const points = [
        start,
        new V3(start.x, startLiftY, start.z),
        new V3(start.x, highY, frontZ),
        new V3(end.x, highY, frontZ),
        new V3(end.x, endLiftY, end.z),
        end
    ];

    const curve = new THREE.CatmullRomCurve3(points, false, "centripetal", 0.12);
    const geometry = new THREE.TubeGeometry(curve, 64, 0.055, 12, false);
    const material = mat(color, 0.28, 0.32);

    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.userData.isExternalWire = true;
    mesh.userData.wirePoints = points;
    mesh.userData.flowCurve = curve;

    return mesh;
}

function getConnectionWireColor(fromId, toId) {
    const ids = [fromId, toId];
    if (ids.includes("AC_1") || ids.includes("AC_2")) return COLORS.wireYellow;
    if (ids.includes("DET_POS")) return COLORS.wireRed;
    if (ids.includes("DET_NEG")) return COLORS.wireBlack;
    if (ids.includes("BOX_A") || ids.includes("BOX_B")) return COLORS.wireGreen;
    return COLORS.wireYellow;
}

function areValidTerminals(a, b) {
    const pairs = [
        ["AC_1", "NODE_A"], ["AC_2", "NODE_B"],
        ["DET_POS", "NODE_C"], ["DET_NEG", "NODE_D"],
        ["BOX_A", "NODE_B"], ["BOX_B", "NODE_D"]
    ];
    return pairs.some(pair => (pair[0] === a && pair[1] === b) || (pair[0] === b && pair[1] === a));
}

function connectionExists(a, b) {
    return state.connections.some(c => (c.from === a && c.to === b) || (c.from === b && c.to === a));
}

function createUserWire(fromId, toId) {
    if (!areValidTerminals(fromId, toId)) {
        showPopup("That terminal cannot be connected to the selected terminal.");
        return false;
    }

    if (connectionExists(fromId, toId)) {
        showPopup("These terminals are already connected.");
        return false;
    }

    const p1 = getTerminalConnectionPoint(fromId);
    const p2 = getTerminalConnectionPoint(toId);
    if (!p1 || !p2) return false;

    const wire = createFrontRoutedWire(p1, p2, getConnectionWireColor(fromId, toId));
    apparatus.add(wire);
    externalWireMeshes.push(wire);

    state.connections.push({ from: fromId, to: toId });
    state.wiringComplete = areAllConnectionsComplete();

    updateCurrentFlowArrows();
    return true;
}

function areAllConnectionsComplete() {
    const required = [
        ["AC_1", "NODE_A"], ["AC_2", "NODE_B"],
        ["DET_POS", "NODE_C"], ["DET_NEG", "NODE_D"],
        ["BOX_A", "NODE_B"], ["BOX_B", "NODE_D"]
    ];
    return required.every(pair => connectionExists(pair[0], pair[1]));
}

function getValidTargets(selectedId) {
    const map = {
        AC_1: ["NODE_A"], AC_2: ["NODE_B"],
        DET_POS: ["NODE_C"], DET_NEG: ["NODE_D"],
        BOX_A: ["NODE_B"], BOX_B: ["NODE_D"],
        NODE_A: ["AC_1"],
        NODE_B: ["AC_2", "BOX_A"],
        NODE_C: ["DET_POS"],
        NODE_D: ["DET_NEG", "BOX_B"]
    };
    return map[selectedId] || [];
}

function clearConnectionHighlight() {
    connectionHighlight.forEach(mesh => {
        if (mesh.parent) mesh.parent.remove(mesh);
        if (mesh.geometry) mesh.geometry.dispose();
        if (mesh.material) mesh.material.dispose();
    });
    connectionHighlight = [];
}

function highlightConnectionTarget(selectedId) {
    clearConnectionHighlight();
    getValidTargets(selectedId).forEach(targetId => {
        if (connectionExists(selectedId, targetId)) return;
        const p = getTerminalConnectionPoint(targetId);
        if (!p) return;

        const ring = new THREE.Mesh(
            new THREE.TorusGeometry(0.22, 0.045, 10, 28),
            new THREE.MeshBasicMaterial({
                color: 0x39ff88,
                transparent: true,
                opacity: 0.95,
                depthWrite: false
            })
        );
        ring.position.copy(p);
        ring.rotation.x = Math.PI / 2;
        ring.renderOrder = 999;
        apparatus.add(ring);
        connectionHighlight.push(ring);
    });
}

function handleTermClick(id, group) {
    if (!state.selectedTerminal) {
        state.selectedTerminal = { id, group };
        highlightConnectionTarget(id);
        showPopup(`Terminal "${id}" selected — highlighted terminal(s) show the valid connection.`);
        return;
    }

    const first = state.selectedTerminal.id;
    if (first === id) {
        state.selectedTerminal = null;
        clearConnectionHighlight();
        showPopup("Same terminal selected — wiring cancelled.");
        return;
    }

    const connected = createUserWire(first, id);
    state.selectedTerminal = null;
    clearConnectionHighlight();

    if (!connected) return;

    if (state.wiringComplete) {
        showPopup("All required circuit connections are complete.");
    } else {
        showPopup(`Connected ${first} → ${id}. Continue connecting the highlighted terminals.`);
        highlightMissingConnections();
    }
}

function highlightMissingConnections() {
    clearConnectionHighlight();
    const missing = [
        ["AC_1", "NODE_A"], ["AC_2", "NODE_B"],
        ["DET_POS", "NODE_C"], ["DET_NEG", "NODE_D"],
        ["BOX_A", "NODE_B"], ["BOX_B", "NODE_D"]
    ].filter(pair => !connectionExists(pair[0], pair[1]));

    missing.forEach(pair => {
        pair.forEach(id => {
            const p = getTerminalConnectionPoint(id);
            if (!p) return;

            const ring = new THREE.Mesh(
                new THREE.TorusGeometry(0.19, 0.035, 10, 24),
                new THREE.MeshBasicMaterial({
                    color: 0xffc107,
                    transparent: true,
                    opacity: 0.65,
                    depthWrite: false
                })
            );
            ring.position.copy(p);
            ring.rotation.x = Math.PI / 2;
            ring.renderOrder = 998;
            apparatus.add(ring);
            connectionHighlight.push(ring);
        });
    });
}

function clearCurrentFlow() {
    if (currentFlowGroup) {
        apparatus.remove(currentFlowGroup);
        currentFlowGroup.traverse(child => {
            if (child.geometry) child.geometry.dispose();
            if (child.material) child.material.dispose();
        });
        currentFlowGroup = null;
    }
    currentFlowParticles = [];
}

function createFlowParticle(parent, color, position) {
    const geometry = new THREE.SphereGeometry(0.075, 12, 12);
    const material = new THREE.MeshStandardMaterial({
        color: color,
        emissive: color,
        emissiveIntensity: 2.2,
        roughness: 0.2,
        metalness: 0.1
    });
    const particle = new THREE.Mesh(geometry, material);
    particle.position.copy(position);
    parent.add(particle);
    return particle;
}

function updateCurrentFlowArrows() {
    clearCurrentFlow();

    if (!state.powerOn || !state.wiringComplete) return;

    currentFlowGroup = new THREE.Group();
    apparatus.add(currentFlowGroup);

    const color = state.mode === "aiding" ? 0xffd43b : 0x38bdf8;

    externalWireMeshes.forEach((wire, index) => {
        if (!wire.userData.flowCurve) return;

        const curve = wire.userData.flowCurve;
        const connection = state.connections[index];
        if (!connection) return;

        const direction = getFlowDirection(connection);

        for (let i = 0; i < 6; i++) {
            const particle = createFlowParticle(currentFlowGroup, color, curve.getPointAt(i / 6));
            particle.userData.curve = curve;
            particle.userData.progress = i / 6;
            particle.userData.direction = direction;
            currentFlowParticles.push(particle);
        }
    });
}

function getFlowDirection(connection) {
    if (!connection) return 1;
    const from = connection.from || "";
    const to = connection.to || "";

    if (state.mode === "opposing") {
        if (from === "BOX_A" || to === "BOX_A") {
            return -1;
        }
    }
    return 1;
}

function animateCurrentFlow() {
    if (!state.powerOn || !state.wiringComplete || !currentFlowGroup) return;

    currentFlowParticles.forEach(particle => {
        const curve = particle.userData.curve;
        let progress = particle.userData.progress;
        const direction = particle.userData.direction;

        progress += 0.005 * direction;

        if (progress > 1) progress = 0;
        if (progress < 0) progress = 1;

        particle.userData.progress = progress;
        particle.position.copy(curve.getPointAt(progress));
    });
}

function clearAllExternalConnections() {
    clearExternalWires();
    clearConnectionHighlight();
    state.connections = [];
    state.wiringComplete = false;
    state.selectedTerminal = null;
    updateCurrentFlowArrows();
}

function updateL2Wires() {
    const y = TABLE_Y + 0.12;
    const C = { x: -4.2, y, z: 0.2 };
    const B = { x: 0.0, y, z: 3.6 };
    const t1 = { x: -3.15, y, z: 1.05 };
    const t2 = { x: -1.05, y, z: 2.75 };

    if (l2Wire1) apparatus.remove(l2Wire1);
    if (l2Wire2) apparatus.remove(l2Wire2);

    if (state.mode === "aiding") {
        l2Wire1 = createWireMesh(C, t1, COLORS.copperShiny, 0.042, 0.08);
        l2Wire2 = createWireMesh(t2, B, COLORS.copperShiny, 0.042, 0.08);
    } else {
        l2Wire1 = createWireMesh(C, t2, COLORS.copperShiny, 0.042, 0.15);
        l2Wire2 = createWireMesh(t1, B, COLORS.copperShiny, 0.042, 0.15);
    }

    apparatus.add(l2Wire1);
    apparatus.add(l2Wire2);
}

function calculateInductances() {
    state.M = state.couplingCoeff * Math.sqrt(state.L1 * state.L2);
    state.LPrime = state.L1 + state.L2 + 2 * state.M;
    state.LDoublePrime = state.L1 + state.L2 - 2 * state.M;
}

function balanceTarget() {
    return Math.round(
        state.r1 + state.r2 + (state.mode === "aiding" ? state.LPrime : state.LDoublePrime) * 500
    );
}

function updateComponentBands() {
    if (r1Group && r1Group.userData.bandMeshes) {
        const b = getColorBands(state.r1);
        r1Group.userData.bandMeshes.forEach((m, i) => m.material.color.setHex(b[i]));
    }
    if (r2Group && r2Group.userData.bandMeshes) {
        const b = getColorBands(state.r2);
        r2Group.userData.bandMeshes.forEach((m, i) => m.material.color.setHex(b[i]));
    }
}

function renderObsTable() {
    const body = document.getElementById("tableBody");
    if (!body) return;

    body.innerHTML = "";
    const rows = state.observations.filter(o => o.mode === state.mode);

    for (let i = 0; i < 3; i++) {
        const row = document.createElement("tr");
        const item = rows[i];

        if (item) {
            row.innerHTML = `
                <td>${i + 1}</td>
                <td>${item.r1}</td>
                <td>${item.r2}</td>
                <td>${item.r}</td>
                <td>${Number(item.L).toFixed(4)}</td>
            `;
        } else {
            row.innerHTML = `
                <td>${i + 1}</td>
                <td></td>
                <td></td>
                <td></td>
                <td></td>
            `;
        }
        body.appendChild(row);
    }
}

function updateResults() {
    const aid = state.observations.find(o => o.mode === "aiding");
    const opp = state.observations.find(o => o.mode === "opposing");

    const set = (id, v) => {
        const el = document.getElementById(id);
        if (el) el.textContent = v;
    };

    set("l1Value", state.L1.toFixed(4) + " H");
    set("l2Value", state.L2.toFixed(4) + " H");
    set("resultValue", aid ? aid.L.toFixed(4) + " H" : "────────── H");
    set("emValue", opp ? opp.L.toFixed(4) + " H" : "────────── H");

    if (aid && opp) {
        const M = (aid.L - opp.L) / 4;
        const k = M / Math.sqrt(state.L1 * state.L2);
        set("mutualValue", M.toFixed(4) + " H");
        set("couplingValue", k.toFixed(4));
    } else {
        set("mutualValue", "────────── H");
        set("couplingValue", "──────────");
    }
}

function updateUI() {
    const pw = document.getElementById("powerOnBtn");
    if (pw) {
        pw.textContent = state.powerOn ? "Power OFF" : "Power ON";
        pw.classList.toggle("active", state.powerOn);
    }

    document.getElementById("startBeamBtn")?.classList.toggle("active", state.mode === "aiding");
    document.getElementById("applyFieldBtn")?.classList.toggle("active", state.mode === "opposing");

    if (acLamp) {
        acLamp.material.color.setHex(state.powerOn ? COLORS.green : 0x1a2e1e);
    }

    refreshACDisplay();

    if (acPowerSwitch) {
        acPowerSwitch.rotation.z = state.powerOn ? -0.22 : 0;
    }

    const me = document.getElementById("meanVID2");
    if (me) {
        me.textContent = state.mode === "aiding"
            ? "OBSERVATION TABLE – AIDING COUPLING"
            : "OBSERVATION TABLE – OPPOSING COUPLING";
    }

    [
        ["voltageValue", state.r1], ["voltageSlider", state.r1],
        ["currentValue", state.r2], ["currentSlider", state.r2],
        ["angleValue", state.r], ["angleSlider", state.r]
    ].forEach(([id, val]) => {
        const el = document.getElementById(id);
        if (el) el.value = val;
    });

    renderObsTable();
    updateResults();
}

function updateAll() {
    updateComponentBands();
    syncResistancePlugs();
    calculateInductances();
    updateDetector();
    updateUI();
}

function togglePower() {
    if (!state.wiringComplete) {
        showPopup("Complete all required circuit connections before switching ON the AC supply.");
        return;
    }

    state.powerOn = !state.powerOn;
    state.nullDetected = false;

    updateAll();
    updateCurrentFlowArrows();

    showPopup(state.powerOn ? "AC Power Supply Switched ON." : "AC Power Supply Switched OFF.");
}

function setMode(mode) {
    if (!state.powerOn) {
        showPopup("Turn ON the Power Supply first.");
        return;
    }

    state.mode = mode;
    state.nullDetected = false;

    updateL2Wires();
    updateAll();
    updateCurrentFlowArrows();

    showPopup(
        mode === "aiding"
            ? "Aiding Coupling Selected."
            : "Opposing Coupling Selected (Terminals Reversed)."
    );
}

function detectNullAndRecord() {
    if (!state.powerOn) {
        showPopup("Turn ON the Power Supply first.");
        return;
    }

    if (!state.wiringComplete) {
        showPopup("Complete the circuit connections first.");
        return;
    }

    updateDetector();

    if (!state.nullDetected) {
        showPopup("Bridge not balanced! Adjust R near " + balanceTarget() + " Ω.");
        return;
    }

    const existing = state.observations.filter(o => o.mode === state.mode);
    if (existing.length >= 3) {
        showPopup("Max 3 observations for this mode.");
        return;
    }

    const theoreticalL = state.mode === "aiding" ? state.LPrime : state.LDoublePrime;
    const resistanceEffect = (state.r % 17) - 8;
    const measurementVariation = resistanceEffect * 0.0005;
    const measuredL = theoreticalL * (1 + measurementVariation);

    state.observations.push({
        mode: state.mode,
        r1: state.r1,
        r2: state.r2,
        r: state.r,
        L: measuredL,
        theoreticalL: theoreticalL,
        readingNumber: existing.length + 1
    });

    updateAll();
    showPopup(`Observation #${existing.length + 1} (${state.mode}) recorded.`);
}

function calculateMK() {
    const aid = state.observations.find(o => o.mode === "aiding");
    const opp = state.observations.find(o => o.mode === "opposing");

    if (!aid) {
        showPopup("Record Aiding coupling observations first.");
        return;
    }

    if (!opp) {
        showPopup("Record Opposing coupling observations first.");
        return;
    }

    const M = (aid.L - opp.L) / 4;
    const k = M / Math.sqrt(state.L1 * state.L2);

    updateResults();
    showPopup(`M = ${M.toFixed(4)} H  |  k = ${k.toFixed(4)}`);
}

function resetExperiment() {
    state.powerOn = false;
    state.mode = "aiding";
    state.r1 = 50;
    state.r2 = 50;
    state.r = 100;
    state.M = 0;
    state.LPrime = 0;
    state.LDoublePrime = 0;
    state.nullDetected = false;
    state.observations = [];

    plugMeshes.forEach(p => {
        p.userData.isLifted = false;
        p.position.y = p.userData.baseY;
    });

    clearAllExternalConnections();
    updateL2Wires();
    updateAll();

    showPopup("Experiment Reset. Connect the circuit terminals to begin.");
}

function bindInput(id, key, min, max, step) {
    const el = document.getElementById(id);
    if (!el) return;

    el.addEventListener("input", () => {
        let v = parseFloat(el.value);
        if (!isFinite(v)) return;

        v = Math.round(Math.max(min, Math.min(max, v)) / step) * step;
        state[key] = v;
        state.nullDetected = false;
        updateAll();
    });
}

function setupControls() {
    bindInput("voltageSlider", "r1", 10, 200, 10);
    bindInput("voltageValue", "r1", 10, 200, 10);
    bindInput("currentSlider", "r2", 10, 200, 10);
    bindInput("currentValue", "r2", 10, 200, 10);
    bindInput("angleSlider", "r", 0, 1000, 10);
    bindInput("angleValue", "r", 0, 1000, 10);

    document.getElementById("powerOnBtn")?.addEventListener("click", togglePower);
    document.getElementById("startBeamBtn")?.addEventListener("click", () => setMode("aiding"));
    document.getElementById("applyFieldBtn")?.addEventListener("click", () => setMode("opposing"));
    document.getElementById("measureBtn")?.addEventListener("click", detectNullAndRecord);
    document.getElementById("calculateBtn")?.addEventListener("click", calculateMK);
    document.getElementById("resetBtn")?.addEventListener("click", resetExperiment);

    document.getElementById("closeMagnifier")?.addEventListener("click", () => {
        const mag = document.getElementById("beamMagnifier");
        if (mag) mag.style.display = "none";
    });
}

function setupInteraction() {
    let tt = document.getElementById("componentTooltip");
    if (!tt) {
        tt = document.createElement("div");
        tt.id = "componentTooltip";
        document.body.appendChild(tt);
    }

    Object.assign(tt.style, {
        position: "fixed",
        display: "none",
        pointerEvents: "none",
        zIndex: "99999",
        padding: "7px 12px",
        background: "rgba(10,18,30,0.95)",
        color: "#f0f4ff",
        border: "1px solid #38bdf8",
        borderRadius: "5px",
        font: "600 13px 'Poppins',sans-serif",
        boxShadow: "0 8px 24px rgba(0,0,0,0.5)",
        whiteSpace: "nowrap"
    });

    raycaster = new THREE.Raycaster();
    mouse = new THREE.Vector2();

    renderer.domElement.addEventListener("pointermove", e => {
        const rect = renderer.domElement.getBoundingClientRect();
        mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

        raycaster.setFromCamera(mouse, camera);
        const hits = raycaster.intersectObjects(targets, true);

        if (hits.length) {
            let obj = hits[0].object;
            while (obj && !obj.userData.label) {
                obj = obj.parent;
            }

            if (obj && obj.userData.label) {
                tt.textContent = obj.userData.label;
                tt.style.display = "block";
                tt.style.left = e.clientX + 14 + "px";
                tt.style.top = e.clientY + 14 + "px";
                return;
            }
        }
        tt.style.display = "none";
    });

    renderer.domElement.addEventListener("click", e => {
        if (!raycaster) return;

        const rect = renderer.domElement.getBoundingClientRect();
        mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

        raycaster.setFromCamera(mouse, camera);
        const hits = raycaster.intersectObjects(targets, true);

        if (hits.length) {
            let obj = hits[0].object;
            while (obj && !obj.userData.action) {
                obj = obj.parent;
            }

            if (obj && obj.userData.action) {
                obj.userData.action();
            }
        }
    });
}

function setupMenu() {
    const menu = document.getElementById("menuBtn");
    const modal = document.getElementById("procedureModal");
    const close = document.getElementById("closeModal");

    if (!menu || !modal) return;

    menu.addEventListener("click", () => {
        modal.style.display = "flex";
        modal.classList.add("open");
    });

    close?.addEventListener("click", closeModal);
    modal.addEventListener("click", e => {
        if (e.target === modal) closeModal();
    });

    document.addEventListener("keydown", e => {
        if (e.key === "Escape") closeModal();
    });
}

function closeModal() {
    const modal = document.getElementById("procedureModal");
    if (modal) {
        modal.classList.remove("open");
        modal.style.display = "none";
    }
}

function showPopup(msg) {
    const p = document.getElementById("popup");
    if (!p) return;

    p.textContent = msg;
    p.style.display = "block";
    p.classList.add("show");

    clearTimeout(showPopup._t);
    showPopup._t = setTimeout(() => {
        p.classList.remove("show");
        p.style.display = "none";
    }, 2800);
}

function createScene() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(COLORS.background);
    scene.fog = new THREE.Fog(COLORS.background, 28, 62);

    const canvas = document.getElementById("simscreen");
    if (!canvas) return;

    const W = canvas.clientWidth || (canvas.parentElement && canvas.parentElement.clientWidth) || 800;
    const H = canvas.clientHeight || (canvas.parentElement && canvas.parentElement.clientHeight) || 600;

    camera = new THREE.PerspectiveCamera(36, W / H, 0.1, 100);
    camera.position.set(0, 6.8, 17.5);

    renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: false
    });

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(W, H, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;

    if (typeof THREE.OrbitControls !== "undefined") {
        controls = new THREE.OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.dampingFactor = 0.06;
        controls.enablePan = false;
        controls.minDistance = 9;
        controls.maxDistance = 38;
        controls.target.set(0, -0.6, 0);
    }

    apparatus = new THREE.Group();
    scene.add(apparatus);

    scene.add(new THREE.AmbientLight(0xffffff, 0.76));

    const key = new THREE.DirectionalLight(0xffffff, 1.85);
    key.position.set(14, 20, 18);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    scene.add(key);

    const fill = new THREE.DirectionalLight(0xb8d0ff, 0.50);
    fill.position.set(-18, 12, 14);
    scene.add(fill);

    const back = new THREE.DirectionalLight(0xfff0e0, 0.32);
    back.position.set(0, 8, -16);
    scene.add(back);

    createTable();
    createBridge();
    setupInteraction();
    setupControls();
    setupMenu();
    setupExactResistanceControl();
    updateL2Wires();
    updateAll();

    window.addEventListener("resize", () => {
        if (!camera || !renderer) return;
        const c = renderer.domElement;
        const nW = c.clientWidth || 800;
        const nH = c.clientHeight || 600;
        camera.aspect = nW / nH;
        camera.updateProjectionMatrix();
        renderer.setSize(nW, nH, false);
    });

    (function animate() {
        requestAnimationFrame(animate);
        if (controls) controls.update();
        animateCurrentFlow();
        renderer.render(scene, camera);
    })();
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", createScene);
} else {
    createScene();
}