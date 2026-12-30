"use strict";

const experimentState = {
    powerOn: false,
    beamOn: false,
    fieldApplied: false,
    voltage: 0,
    current: 0,
    angle: 0,
    magneticField: 0,
    beamDiameter: 0,
    em: 0,
    coilTurns: 132,
    coilRadius: 0.108,
    observations: [],
    voltageSet: false,
    startBeamLocked: false,
    experimentCompleted: false,
    powerOffLocked: false
};

const MU0 = 4 * Math.PI * 1e-7;
const REFERENCE_EM = 1.75882e11;
const COIL_RADIUS = 5.4;
const COIL_SEPARATION = 5.4;
const WIRE_RADIUS = 0.028;
const TUBE_RADIUS = 2.65;
const BASE_WIDTH = 18;
const BASE_HEIGHT = 3.6;
const BASE_DEPTH = 8.5;
const CENTER_Y = 4.0;
const DIAMETER_DECIMAL_PLACES = 4;

const COLORS = {
    background: 0xd9dee2, table: 0x202428, tableEdge: 0x454b50, copper: 0xb94d12,
    copperBright: 0xe2762a, copperDark: 0x55200c, coilFrame: 0x252321, acrylic: 0xbfd8df,
    glass: 0x24282c, metal: 0xc8cbd0, metalDark: 0x202326, black: 0x111315, baseDark: 0x1d2022,
    panelCream: 0xe5e0d0, green: 0x42ff61, greenDark: 0x123d1c, powerRed: 0xff2020,
    powerRedDark: 0x3b0505, beam: 0xffef9a, beamGlow: 0xffbd35, filament: 0xffd65a, filamentBright: 0xffffc2
};

let scene, camera, renderer, controls, apparatus, raycaster, mouse;
let powerSwitchMesh, currentKnobMesh, voltageKnobMesh;
let indicatorLight, indicatorMaterial;
let beamMesh, beamHaloMesh, beamCurve, beamCoreMaterial, beamHaloMaterial, tubePointLight;
let electronTubeGroup, electronGunGroup, lampBulb, lampPointLight;
let ammeterCanvas, ammeterTexture, voltmeterCanvas, voltmeterTexture, scaleGroup;

let activeKnob = null, activePointerId = null, previousPointerX = 0, previousPointerY = 0;
let tooltipElement = null;
const hoverTargets = [];

function formatScientificHTML(val, precision = 5) {
    if (val === 0 || !isFinite(val)) return "0";
    const expStr = val.toExponential(precision);
    const parts = expStr.split("e");
    const mantissa = parts[0];
    const exponent = parseInt(parts[1], 10);
    return `${mantissa} &times; 10<sup>${exponent}</sup>`;
}

function init() {
    const canvas = document.getElementById("simscreen");
    if (!canvas) { console.error("Canvas with id 'simscreen' was not found."); return; }

    const width = canvas.clientWidth || canvas.parentElement?.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || canvas.parentElement?.clientHeight || 600;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(COLORS.background);

    camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 200);
    camera.position.set(0, 3.8, 30);
    camera.lookAt(0, 3.2, 0);

    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    if (typeof THREE.OrbitControls !== "undefined") {
        controls = new THREE.OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.dampingFactor = 0.06;
        controls.minDistance = 8;
        controls.maxDistance = 55;
        controls.target.set(0, 3.2, 0);
        controls.enablePan = true;
        controls.screenSpacePanning = true;
        controls.panSpeed = 0.8;
        controls.zoomSpeed = 1.0;
        controls.maxPolarAngle = Math.PI * 0.92;
        controls.minPolarAngle = Math.PI * 0.08;
    }

    raycaster = new THREE.Raycaster();
    mouse = new THREE.Vector2();

    createTooltip(); createLighting(); createTableAndEnvironment();
    apparatus = new THREE.Group();
    scene.add(apparatus);

    createBaseAndControlPanel(); createCoilPair(); createAcrylicSupports(); createCentralGlassCRTTube();
    setupInteraction(); setupDOMControls(); setupMenu(); updateExperiment(); fitCamera();

    window.addEventListener("resize", onWindowResize);
    animate();
}

function createLighting() {
    const ambient = new THREE.AmbientLight(0xffffff, 0.65);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.7);
    keyLight.position.set(8, 15, 20);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 60;
    scene.add(keyLight);

    const frontLight = new THREE.DirectionalLight(0xe8f0f5, 0.75);
    frontLight.position.set(-8, 8, 22);
    scene.add(frontLight);

    const topLight = new THREE.DirectionalLight(0xffffff, 0.5);
    topLight.position.set(0, 20, 4);
    scene.add(topLight);

    const warmLight = new THREE.PointLight(0xffa24a, 0.55, 28);
    warmLight.position.set(0, 5, 2);
    scene.add(warmLight);
}

function createTableAndEnvironment() {
    const table = new THREE.Mesh(
        new THREE.BoxGeometry(34, 1.2, 19),
        new THREE.MeshStandardMaterial({ color: COLORS.table, roughness: 0.34, metalness: 0.16 })
    );
    table.position.set(0, -5.75, 0);
    table.receiveShadow = true; table.castShadow = true;
    scene.add(table);

    const edge = new THREE.Mesh(
        new THREE.BoxGeometry(34.3, 0.18, 19.3),
        new THREE.MeshStandardMaterial({ color: COLORS.tableEdge, roughness: 0.28, metalness: 0.48 })
    );
    edge.position.set(0, -5.15, 0);
    scene.add(edge);
}

function createMaterials() {
    indicatorMaterial = new THREE.MeshStandardMaterial({
        color: COLORS.greenDark, roughness: 0.25, metalness: 0.1, emissive: 0x000000
    });

    return {
        copper: new THREE.MeshStandardMaterial({ color: COLORS.copperBright, metalness: 0.88, roughness: 0.2 }),
        copperDark: new THREE.MeshStandardMaterial({ color: COLORS.copperDark, metalness: 0.82, roughness: 0.27 }),
        coilFrame: new THREE.MeshStandardMaterial({ color: COLORS.coilFrame, roughness: 0.52, metalness: 0.32 }),
        acrylic: new THREE.MeshPhysicalMaterial({ color: COLORS.acrylic, transparent: true, opacity: 0.23, transmission: 0.5, roughness: 0.1, metalness: 0, ior: 1.49, side: THREE.DoubleSide, depthWrite: false }),
        glass: new THREE.MeshPhysicalMaterial({ color: COLORS.glass, transparent: true, opacity: 0.62, transmission: 0.18, roughness: 0.12, metalness: 0.02, ior: 1.52, reflectivity: 0.65, thickness: 0.12, side: THREE.DoubleSide, depthWrite: false }),
        metal: new THREE.MeshStandardMaterial({ color: COLORS.metal, metalness: 0.9, roughness: 0.18 }),
        metalDark: new THREE.MeshStandardMaterial({ color: COLORS.metalDark, metalness: 0.6, roughness: 0.3 }),
        black: new THREE.MeshStandardMaterial({ color: COLORS.black, roughness: 0.42, metalness: 0.22 }),
        base: new THREE.MeshStandardMaterial({ color: COLORS.baseDark, roughness: 0.48, metalness: 0.2 }),
        panel: new THREE.MeshStandardMaterial({ color: COLORS.panelCream, roughness: 0.62, metalness: 0.04 })
    };
}

function createCoilWinding(mats) {
    const group = new THREE.Group();
    const flangeShape = new THREE.Shape();
    flangeShape.absarc(0, 0, COIL_RADIUS + 0.55, 0, Math.PI * 2, false);
    const hole = new THREE.Path();
    hole.absarc(0, 0, COIL_RADIUS - 0.52, 0, Math.PI * 2, true);
    flangeShape.holes.push(hole);

    const flangeGeo = new THREE.ExtrudeGeometry(flangeShape, { depth: 0.10, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 2, curveSegments: 64 });
    const flangeFront = new THREE.Mesh(flangeGeo, mats.coilFrame);
    flangeFront.position.z = -0.48; flangeFront.castShadow = true;
    group.add(flangeFront);

    const flangeBack = flangeFront.clone();
    flangeBack.position.z = 0.38;
    group.add(flangeBack);

    const winding = new THREE.InstancedMesh(new THREE.TorusGeometry(1, WIRE_RADIUS, 8, 96), mats.copper, 132);
    const dummy = new THREE.Object3D();
    let count = 0;

    for (let r = 0; r < 12; r++) {
        for (let a = 0; a < 11; a++) {
            dummy.position.set(0, 0, -0.375 + a * 0.075);
            const radius = COIL_RADIUS - 0.41 + r * 0.075;
            dummy.scale.set(radius, radius, 1);
            dummy.updateMatrix();
            winding.setMatrixAt(count++, dummy.matrix);
        }
    }
    winding.instanceMatrix.needsUpdate = true;
    winding.castShadow = true; winding.receiveShadow = true;
    group.add(winding);

    for (let i = 0; i < 10; i++) {
        const angle = (i / 10) * Math.PI * 2;
        const tie = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.68, 0.72), new THREE.MeshStandardMaterial({ color: 0x37322d, roughness: 0.5, metalness: 0.2 }));
        tie.position.set(Math.cos(angle) * (COIL_RADIUS - 0.03), Math.sin(angle) * (COIL_RADIUS - 0.03), 0);
        tie.rotation.z = angle + Math.PI / 2;
        group.add(tie);
    }
    return group;
}

function createCoilPair() {
    const mats = createMaterials();
    const backCoil = createCoilWinding(mats);
    backCoil.position.set(0, CENTER_Y, -COIL_SEPARATION / 2);
    apparatus.add(backCoil);
    registerHoverTarget(backCoil, "HELMHOLTZ COIL");

    const frontCoil = createCoilWinding(mats);
    frontCoil.position.set(0, CENTER_Y, COIL_SEPARATION / 2);
    apparatus.add(frontCoil);
    registerHoverTarget(frontCoil, "HELMHOLTZ COIL");
}

function createAcrylicSupports() {
    const mats = createMaterials();
    const group = new THREE.Group();

    [-COIL_RADIUS - 0.35, COIL_RADIUS + 0.35].forEach(x => {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.34, 7.3, 0.30), mats.acrylic);
        pillar.position.set(x, 2.65, 0);
        pillar.castShadow = true; pillar.receiveShadow = true;
        group.add(pillar);

        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.18, 1.0), mats.acrylic);
        foot.position.set(x, -0.92, 0);
        group.add(foot);

        const topBracket = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.24, 0.58), mats.metalDark);
        topBracket.position.set(x, 2.35, 0);
        group.add(topBracket);

        const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.36, 20), mats.metal);
        bolt.rotation.x = Math.PI / 2;
        bolt.position.set(x, CENTER_Y, 0);
        group.add(bolt);
    });

    apparatus.add(group);
    registerHoverTarget(group, "ACRYLIC SUPPORT STANDS");
}

function createCentralGlassCRTTube() {
    const mats = createMaterials();
    electronTubeGroup = new THREE.Group();
    electronTubeGroup.position.set(0, CENTER_Y, 0);

    const bulb = new THREE.Mesh(new THREE.SphereGeometry(TUBE_RADIUS, 64, 48), mats.glass);
    bulb.renderOrder = 5;
    electronTubeGroup.add(bulb);

    const neckGeo = new THREE.CylinderGeometry(0.82, 0.82, 3.1, 40);
    const leftNeck = new THREE.Mesh(neckGeo, mats.glass);
    leftNeck.rotation.z = Math.PI / 2; leftNeck.position.x = -TUBE_RADIUS - 1.35;
    leftNeck.renderOrder = 5;
    electronTubeGroup.add(leftNeck);

    const rightNeck = leftNeck.clone();
    rightNeck.position.x = TUBE_RADIUS + 1.35;
    electronTubeGroup.add(rightNeck);

    const endGeo = new THREE.CylinderGeometry(0.96, 0.96, 0.55, 32);
    const leftEnd = new THREE.Mesh(endGeo, mats.metal);
    leftEnd.rotation.z = Math.PI / 2; leftEnd.position.x = -TUBE_RADIUS - 3.05;
    electronTubeGroup.add(leftEnd);

    const rightEnd = leftEnd.clone();
    rightEnd.position.x = TUBE_RADIUS + 3.05;
    electronTubeGroup.add(rightEnd);

    const socket = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.02, 0.9, 32), mats.metalDark);
    socket.rotation.z = Math.PI / 2; socket.position.x = TUBE_RADIUS + 3.55;
    electronTubeGroup.add(socket);

    createElectronGun(electronTubeGroup, mats);
    createElectronBeam(electronTubeGroup, mats);
    createMeasurementScale(electronTubeGroup);

    tubePointLight = new THREE.PointLight(COLORS.beamGlow, 0, 7);
    electronTubeGroup.add(tubePointLight);
    apparatus.add(electronTubeGroup);

    registerHoverTarget(electronTubeGroup, "GLASS TUBE WITH SCALE");
}

function createElectronGun(parent, mats) {
    electronGunGroup = new THREE.Group();
    electronGunGroup.position.x = -TUBE_RADIUS - 0.15;

    const holder = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.75, 24), mats.metalDark);
    holder.rotation.z = Math.PI / 2;
    electronGunGroup.add(holder);

    lampBulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 24, 24), new THREE.MeshStandardMaterial({ color: COLORS.filamentBright, emissive: COLORS.filament, emissiveIntensity: 0, roughness: 0.22, metalness: 0.05 }));
    lampBulb.position.set(0.48, 0, 0);
    electronGunGroup.add(lampBulb);

    lampPointLight = new THREE.PointLight(COLORS.filament, 0, 2.8);
    lampPointLight.position.copy(lampBulb.position);
    electronGunGroup.add(lampPointLight);

    const grid = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.035, 10, 32), mats.metal);
    grid.rotation.y = Math.PI / 2; grid.position.x = 0.85;
    electronGunGroup.add(grid);

    const anode = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.55, 32), mats.metal);
    anode.rotation.z = Math.PI / 2; anode.position.x = 1.35;
    electronGunGroup.add(anode);

    parent.add(electronGunGroup);
    registerHoverTarget(electronGunGroup, "ELECTRON GUN");
}

function createElectronBeam(parent, mats) {
    beamCoreMaterial = new THREE.MeshBasicMaterial({ color: COLORS.beam, transparent: true, opacity: 0 });
    beamHaloMaterial = new THREE.MeshBasicMaterial({ color: COLORS.beamGlow, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });

    beamCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-1.15, 0, 0), new THREE.Vector3(-0.5, 0, 0),
        new THREE.Vector3(0.5, 0, 0), new THREE.Vector3(1.5, 0, 0)
    ], false, "centripetal", 0.15);

    beamMesh = new THREE.Mesh(new THREE.TubeGeometry(beamCurve, 120, 0.045, 10, false), beamCoreMaterial);
    beamMesh.renderOrder = 12;
    parent.add(beamMesh);

    beamHaloMesh = new THREE.Mesh(new THREE.TubeGeometry(beamCurve, 120, 0.13, 10, false), beamHaloMaterial);
    beamHaloMesh.renderOrder = 11;
    parent.add(beamHaloMesh);

    registerHoverTarget(beamMesh, "ELECTRON BEAM / ELECTRON ORBIT");
}

function createBaseAndControlPanel() {
    const mats = createMaterials();
    const group = new THREE.Group();

    const platform = new THREE.Mesh(new THREE.BoxGeometry(BASE_WIDTH, 0.55, BASE_DEPTH), mats.base);
    platform.position.set(0, -1.25, 0); platform.castShadow = true; platform.receiveShadow = true;
    group.add(platform);

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(BASE_WIDTH - 0.35, BASE_HEIGHT, BASE_DEPTH - 0.4), mats.base);
    chassis.position.set(0, -3.35, 0); chassis.castShadow = true; chassis.receiveShadow = true;
    group.add(chassis);

    const panelY = -3.35, panelZ = BASE_DEPTH / 2 + 0.02;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(BASE_WIDTH - 1.0, BASE_HEIGHT * 0.72, 0.14), mats.panel);
    panel.position.set(0, panelY, panelZ);
    group.add(panel);

    createPowerSwitch(group, panelY, panelZ, mats);

    currentKnobMesh = createRotaryKnob(-3.6, panelY, panelZ + 0.14, "CURRENT_KNOB", mats);
    group.add(currentKnobMesh);
    registerHoverTarget(currentKnobMesh, "CURRENT ADJUST");

    voltageKnobMesh = createRotaryKnob(3.6, panelY, panelZ + 0.14, "VOLTAGE_KNOB", mats);
    group.add(voltageKnobMesh);
    registerHoverTarget(voltageKnobMesh, "VOLTAGE ADJUST");

    const ammeter = createDigitalDisplay("0.00 A");
    ammeterCanvas = ammeter.canvas; ammeterTexture = ammeter.texture;
    ammeter.mesh.position.set(-1.35, panelY + 0.22, panelZ + 0.16);
    group.add(ammeter.mesh);
    registerHoverTarget(ammeter.mesh, "AMMETER");

    const voltmeter = createDigitalDisplay("0.00 V");
    voltmeterCanvas = voltmeter.canvas; voltmeterTexture = voltmeter.texture;
    voltmeter.mesh.position.set(1.35, panelY + 0.22, panelZ + 0.16);
    group.add(voltmeter.mesh);
    registerHoverTarget(voltmeter.mesh, "VOLTMETER");

    createPanelLabel(group, "POWER", -6.55, panelY + 1.05, panelZ + 0.16);
    createPanelLabel(group, "CURRENT", -3.6, panelY + 1.05, panelZ + 0.16);
    createPanelLabel(group, "AMMETER", -1.35, panelY + 1.05, panelZ + 0.16);
    createPanelLabel(group, "VOLTMETER", 1.35, panelY + 1.05, panelZ + 0.16);
    createPanelLabel(group, "VOLTAGE", 3.6, panelY + 1.05, panelZ + 0.16);

    apparatus.add(group);
}

function createPowerSwitch(group, panelY, panelZ, mats) {
    const switchGroup = new THREE.Group();
    switchGroup.position.set(-6.5, panelY, panelZ + 0.18);
    switchGroup.name = "POWER_SWITCH_GROUP";

    const switchHousing = new THREE.Mesh(new THREE.BoxGeometry(0.72, 1.05, 0.18), mats.metalDark);
    switchGroup.add(switchHousing);

    powerSwitchMesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.55, 0.25), mats.metal);
    powerSwitchMesh.name = "POWER_SWITCH";
    powerSwitchMesh.userData.isPowerSwitch = true;
    powerSwitchMesh.position.set(0, -0.14, 0.16);
    switchGroup.add(powerSwitchMesh);

    indicatorLight = new THREE.Mesh(new THREE.SphereGeometry(0.14, 20, 20), indicatorMaterial);
    indicatorLight.position.set(0, 0.72, 0.16);
    switchGroup.add(indicatorLight);

    registerHoverTarget(switchGroup, "POWER SWITCH");
    group.add(switchGroup);
}

function createRotaryKnob(x, y, z, name, mats) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.name = name + "_GROUP";
    group.userData.knobType = name === "CURRENT_KNOB" ? "CURRENT" : "VOLTAGE";

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.46, 48), mats.metalDark);
    body.rotation.x = Math.PI / 2; body.name = name; body.userData.knobType = group.userData.knobType;
    group.add(body);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.49, 48), mats.metal);
    cap.rotation.x = Math.PI / 2; cap.position.z = 0.04; cap.name = name + "_CAP"; cap.userData.knobType = group.userData.knobType;
    group.add(cap);

    const pointer = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.30, 0.58), mats.metal);
    pointer.position.set(0, 0.22, 0.29); pointer.name = name + "_POINTER"; pointer.userData.knobType = group.userData.knobType;
    group.add(pointer);

    return group;
}

function createDigitalDisplay(initialText) {
    const canvas = document.createElement("canvas");
    canvas.width = 420; canvas.height = 180;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#130303"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = "#390606"; ctx.lineWidth = 8; ctx.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);
    ctx.fillStyle = "#ff2727"; ctx.font = "bold 64px monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(initialText, canvas.width / 2, canvas.height / 2);

    const texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearFilter;

    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.15, 0.92), new THREE.MeshStandardMaterial({ map: texture, roughness: 0.3 }));
    return { canvas, texture, mesh };
}

function updateDigitalDisplay(canvas, texture, text, active) {
    if (!canvas || !texture) return;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#130303"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = "#390606"; ctx.lineWidth = 8; ctx.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);
    ctx.fillStyle = active ? "#ff2727" : "#4d1717"; ctx.font = "bold 64px monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);
    texture.needsUpdate = true;
}

function createPanelLabel(group, text, x, y, z, width = 1.9, height = 0.36) {
    const canvas = document.createElement("canvas");
    canvas.width = 512; canvas.height = 128;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#171717"; ctx.font = "bold 40px Arial"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);

    const texture = new THREE.CanvasTexture(canvas);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture, transparent: true }));
    mesh.position.set(x, y, z);
    group.add(mesh);
}

function createMeasurementScale(parentTube) {
    scaleGroup = new THREE.Group();
    scaleGroup.name = "GLASS_TUBE_WITH_SCALE";

    const rodMaterial = new THREE.MeshPhysicalMaterial({
        color: COLORS.glass, transparent: true, opacity: 0.55, transmission: 0.75, roughness: 0.05, metalness: 0, ior: 1.5, depthWrite: false, side: THREE.DoubleSide
    });

    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 6.35, 28), rodMaterial);
    rod.rotation.z = Math.PI / 2; rod.position.set(0, 0, 0.18); rod.renderOrder = 25; rod.name = "GLASS_ROD_WITH_SCALE";
    scaleGroup.add(rod);

    const collarMaterial = new THREE.MeshStandardMaterial({ color: COLORS.metal, metalness: 0.8, roughness: 0.2 });
    [-3.08, 3.08].forEach(x => {
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.20, 24), collarMaterial);
        collar.rotation.z = Math.PI / 2; collar.position.set(x, 0, 0.18);
        scaleGroup.add(collar);
    });

    parentTube.add(scaleGroup);
    registerHoverTarget(scaleGroup, "GLASS TUBE WITH SCALE");
}

function setupInteraction() {
    const dom = renderer.domElement;
    dom.style.touchAction = "none";
    dom.addEventListener("pointerdown", onPointerDown);
    dom.addEventListener("pointermove", onPointerMove);
    dom.addEventListener("pointerup", onPointerUp);
    dom.addEventListener("pointercancel", onPointerUp);
    dom.addEventListener("lostpointercapture", onPointerUp);
    dom.addEventListener("pointerleave", event => { if (!activeKnob) hideTooltip(); });
}

function onPointerDown(event) {
    if (!renderer || !camera || !raycaster) return;
    const rect = renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
    raycaster.setFromCamera(mouse, camera);

    const hits = raycaster.intersectObjects(hoverTargets, true);
    if (!hits.length) return;

    let object = hits[0].object, knobType = null, powerSwitchFound = false;
    while (object) {
        if (object.userData && object.userData.knobType) knobType = object.userData.knobType;
        if (object.name === "POWER_SWITCH" || (object.userData && object.userData.isPowerSwitch)) powerSwitchFound = true;
        object = object.parent;
    }

    if (powerSwitchFound) { togglePower(); hideTooltip(); return; }

    if (knobType === "CURRENT") {
        if (!experimentState.powerOn) { showPopup("Switch ON the apparatus first."); return; }
        activeKnob = "CURRENT"; activePointerId = event.pointerId;
        previousPointerX = event.clientX; previousPointerY = event.clientY;
        if (controls) controls.enabled = false;
        try { renderer.domElement.setPointerCapture(event.pointerId); } catch (error) {}
        hideTooltip(); event.preventDefault(); return;
    }

    if (knobType === "VOLTAGE") {
        if (!experimentState.powerOn) { showPopup("Switch ON the apparatus first."); return; }
        if (experimentState.startBeamLocked) { showPopup("Voltage adjustment is locked after Start Beam."); return; }
        activeKnob = "VOLTAGE"; activePointerId = event.pointerId;
        previousPointerX = event.clientX; previousPointerY = event.clientY;
        if (controls) controls.enabled = false;
        try { renderer.domElement.setPointerCapture(event.pointerId); } catch (error) {}
        hideTooltip(); event.preventDefault(); return;
    }
}

function onPointerMove(event) {
    if (!renderer || !camera) return;

    if (activeKnob && (activePointerId === null || event.pointerId === activePointerId)) {
        const deltaY = previousPointerY - event.clientY, deltaX = event.clientX - previousPointerX;
        previousPointerY = event.clientY; previousPointerX = event.clientX;
        const movement = deltaY + deltaX * 0.35;

        if (activeKnob === "CURRENT") {
            experimentState.current = clamp(experimentState.current + movement * 0.018, 0, 3);
        }
        if (activeKnob === "VOLTAGE") {
            experimentState.voltage = clamp(experimentState.voltage + movement * 1.5, 0, 300);
            if (experimentState.voltage > 0 && experimentState.powerOn && !experimentState.startBeamLocked) {
                experimentState.voltageSet = true;
            }
        }
        updateExperiment(); event.preventDefault(); return;
    }

    const rect = renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
    raycaster.setFromCamera(mouse, camera);

    const hits = raycaster.intersectObjects(hoverTargets, true);
    if (hits.length) {
        const target = findHoverTarget(hits[0].object);
        if (target) { showTooltip(target.userData.label, event.clientX, event.clientY); return; }
    }
    hideTooltip();
}

function onPointerUp(event) {
    if (activePointerId !== null && event && event.pointerId !== undefined && event.pointerId !== activePointerId) return;
    activeKnob = null; activePointerId = null;
    if (controls) controls.enabled = true;
    if (event && renderer && renderer.domElement.releasePointerCapture) {
        try {
            if (renderer.domElement.hasPointerCapture && renderer.domElement.hasPointerCapture(event.pointerId)) {
                renderer.domElement.releasePointerCapture(event.pointerId);
            }
        } catch (error) {}
    }
}

function registerHoverTarget(object, label) {
    object.userData.label = label;
    hoverTargets.push(object);
}

function findHoverTarget(object) {
    let current = object;
    while (current) {
        if (current.userData && current.userData.label) return current;
        current = current.parent;
    }
    return null;
}

function createTooltip() {
    tooltipElement = document.getElementById("componentTooltip");
    if (!tooltipElement) {
        tooltipElement = document.createElement("div");
        tooltipElement.id = "componentTooltip";
        document.body.appendChild(tooltipElement);
    }
    Object.assign(tooltipElement.style, {
        position: "fixed", pointerEvents: "none", display: "none", zIndex: "99999",
        padding: "8px 12px", border: "1px solid rgba(255,255,255,.45)", borderRadius: "6px",
        background: "rgba(12,15,18,.94)", color: "#ffffff", fontFamily: "Arial, sans-serif",
        fontSize: "13px", fontWeight: "700", boxShadow: "0 5px 20px rgba(0,0,0,.4)", whiteSpace: "nowrap"
    });
}

function showTooltip(text, x, y) {
    if (!tooltipElement) return;
    tooltipElement.textContent = text;
    tooltipElement.style.display = "block";
    tooltipElement.style.left = x + 14 + "px";
    tooltipElement.style.top = y + 14 + "px";
}

function hideTooltip() {
    if (tooltipElement) tooltipElement.style.display = "none";
}

function setupDOMControls() {
    const bindInput = (id, key, min, max) => {
        const el = document.getElementById(id);
        if (!el) return;
        const handler = function () {
            const val = parseFloat(this.value);
            if (isNaN(val)) return;
            if (key === "voltage" && experimentState.powerOn && !experimentState.startBeamLocked) {
                experimentState.voltageSet = val > 0;
            }
            experimentState[key] = clamp(val, min, max);
            updateExperiment();
        };
        el.addEventListener("input", handler);
        el.addEventListener("change", handler);
    };

    bindInput("voltageSlider", "voltage", 0, 300);
    bindInput("voltageValue", "voltage", 0, 300);
    bindInput("currentSlider", "current", 0, 3);
    bindInput("currentValue", "current", 0, 3);
    bindInput("angleSlider", "angle", -45, 45);
    bindInput("angleValue", "angle", -45, 45);

    document.getElementById("powerOnBtn")?.addEventListener("click", togglePower);
    document.getElementById("startBeamBtn")?.addEventListener("click", startBeam);
    document.getElementById("applyFieldBtn")?.addEventListener("click", applyMagneticField);
    document.getElementById("measureBtn")?.addEventListener("click", measureBeamDiameter);
    document.getElementById("calculateBtn")?.addEventListener("click", calculateEM);
    document.getElementById("resetBtn")?.addEventListener("click", resetExperiment);
}

function startBeam() {
    if (!experimentState.powerOn) return showPopup("Switch ON the power before starting the electron beam.");
    if (experimentState.voltage <= 0) return showPopup("Set the voltage before starting the electron beam.");
    if (experimentState.startBeamLocked) return showPopup("Start Beam has already been completed for this experiment.");
    if (!experimentState.voltageSet) return showPopup("Set the accelerating voltage before clicking Start Beam.");

    experimentState.beamOn = true;
    experimentState.startBeamLocked = true;
    updateExperiment();
}

function applyMagneticField() {
    if (!experimentState.powerOn) return showPopup("Switch ON the apparatus first.");
    if (!experimentState.beamOn) return showPopup("Start the electron beam before applying the magnetic field.");
    if (experimentState.current <= 0) return showPopup("Increase the Helmholtz coil current first.");

    experimentState.fieldApplied = !experimentState.fieldApplied;
    updateExperiment();
}

function setupMenu() {
    const menuBtn = document.getElementById("menuBtn");
    const modal = document.getElementById("procedureModal");
    const closeModal = document.getElementById("closeModal");
    if (!menuBtn || !modal) return;

    menuBtn.addEventListener("click", event => {
        event.preventDefault(); event.stopPropagation();
        modal.style.display = "flex";
        requestAnimationFrame(() => modal.classList.add("active"));
    });

    closeModal?.addEventListener("click", event => { event.preventDefault(); event.stopPropagation(); closeProcedureModal(); });
    modal.addEventListener("click", event => { if (event.target === modal) closeProcedureModal(); });
    document.addEventListener("keydown", event => { if (event.key === "Escape") closeProcedureModal(); });
}

function closeProcedureModal() {
    const modal = document.getElementById("procedureModal");
    if (!modal) return;
    modal.classList.remove("active");
    setTimeout(() => { if (!modal.classList.contains("active")) modal.style.display = "none"; }, 180);
}

function togglePower() {
    if (experimentState.powerOn) {
        experimentState.powerOn = false; experimentState.beamOn = false;
        experimentState.fieldApplied = false; experimentState.voltage = 0;
        experimentState.current = 0; experimentState.voltageSet = false;
        experimentState.startBeamLocked = false; experimentState.powerOffLocked = false;
        updateExperiment();
        showPopup("Power OFF. The apparatus can be switched ON again at any time.");
        return;
    }

    experimentState.powerOn = true; experimentState.beamOn = false;
    experimentState.fieldApplied = false; experimentState.voltage = 0;
    experimentState.voltageSet = false; experimentState.startBeamLocked = false;
    experimentState.experimentCompleted = false; experimentState.powerOffLocked = false;
    updateExperiment();
    showPopup("Power ON. Set the accelerating voltage before starting the electron beam.");
}

function updateExperiment() {
    calculateMagneticField();
    updateBeamDiameter();
    syncPhysicalApparatus();
    syncUIElements();
    updateCalculationSection();
}

function calculateMagneticField() {
    if (!experimentState.powerOn || !experimentState.fieldApplied) {
        experimentState.magneticField = 0; return;
    }
    experimentState.magneticField = (8 * MU0 * experimentState.coilTurns * experimentState.current) / (Math.sqrt(125) * experimentState.coilRadius);
}

function calculateIdealBeamDiameter() {
    if (experimentState.magneticField <= 0) return 0;
    return Math.sqrt((4 * experimentState.voltage) / (REFERENCE_EM * Math.pow(experimentState.magneticField, 2)));
}

function updateBeamDiameter() {
    if (!experimentState.powerOn || !experimentState.beamOn || !experimentState.fieldApplied || experimentState.magneticField <= 0) {
        experimentState.beamDiameter = 0; return;
    }
    const ideal = calculateIdealBeamDiameter();
    if (!isFinite(ideal) || ideal <= 0) { experimentState.beamDiameter = 0; return; }
    const bounded = clamp(ideal, 0.012, 0.095);
    experimentState.beamDiameter = Number(bounded.toFixed(DIAMETER_DECIMAL_PLACES));
}

function syncPhysicalApparatus() {
    const powered = experimentState.powerOn;
    const beamActive = powered && experimentState.beamOn;
    const fieldActive = powered && experimentState.fieldApplied;

    if (powerSwitchMesh) powerSwitchMesh.position.y = powered ? 0.14 : -0.14;

    if (indicatorMaterial) {
        if (powered) {
            indicatorMaterial.color.setHex(COLORS.powerRed);
            indicatorMaterial.emissive.setHex(0xff0000);
            indicatorMaterial.emissiveIntensity = 2.8;
        } else {
            indicatorMaterial.color.setHex(COLORS.green);
            indicatorMaterial.emissive.setHex(0x000000);
            indicatorMaterial.emissiveIntensity = 0;
        }
    }

    if (lampBulb) {
        lampBulb.material.color.setHex(powered ? COLORS.filamentBright : 0x5c5647);
        lampBulb.material.emissive.setHex(powered ? COLORS.filament : 0x000000);
        lampBulb.material.emissiveIntensity = powered ? 2.2 : 0;
    }

    if (lampPointLight) lampPointLight.intensity = powered ? 0.75 : 0;
    if (currentKnobMesh) currentKnobMesh.rotation.z = -(experimentState.current / 3) * Math.PI * 1.5;
    if (voltageKnobMesh) voltageKnobMesh.rotation.z = -(experimentState.voltage / 300) * Math.PI * 1.5;

    updateDigitalDisplay(ammeterCanvas, ammeterTexture, (powered ? experimentState.current : 0).toFixed(2) + " A", powered);
    updateDigitalDisplay(voltmeterCanvas, voltmeterTexture, (powered ? experimentState.voltage : 0).toFixed(0) + " V", powered);

    if (beamMesh && beamHaloMesh) {
        beamMesh.material.opacity = beamActive ? 0.95 : 0;
        beamHaloMesh.material.opacity = beamActive ? (fieldActive ? 0.24 : 0.10) : 0;
        if (tubePointLight) tubePointLight.intensity = beamActive ? (fieldActive ? 0.65 : 0.35) : 0;
    }

    updateBeamGeometry(fieldActive, beamActive);
}

function updateBeamGeometry(fieldActive, beamActive) {
    if (!beamMesh || !beamHaloMesh) return;
    const startX = -2.55;
    const points = [];

    if (!fieldActive || !beamActive || experimentState.current <= 0) {
        points.push(new THREE.Vector3(startX, 0, 0), new THREE.Vector3(-1.8, 0, 0), new THREE.Vector3(-0.7, 0, 0), new THREE.Vector3(0.5, 0, 0), new THREE.Vector3(1.8, 0, 0));
    } else {
        const orbitRadius = clamp((experimentState.beamDiameter / 2) * 50, 0.58, 2.35);
        const entryX = -orbitRadius;
        const angle = (experimentState.angle * Math.PI) / 180;

        for (let i = 0; i <= 8; i++) {
            points.push(new THREE.Vector3(startX + (entryX - startX) * (i / 8), 0, 0));
        }
        for (let i = 0; i <= 150; i++) {
            const theta = Math.PI + (Math.PI * 2) * (i / 150);
            const y = orbitRadius * Math.sin(theta);
            points.push(new THREE.Vector3(orbitRadius * Math.cos(theta), y * Math.cos(angle), y * Math.sin(angle)));
        }
    }

    beamCurve = new THREE.CatmullRomCurve3(points, false, "centripetal", 0.12);
    beamMesh.geometry.dispose();
    beamMesh.geometry = new THREE.TubeGeometry(beamCurve, 160, 0.045, 10, false);
    beamHaloMesh.geometry.dispose();
    beamHaloMesh.geometry = new THREE.TubeGeometry(beamCurve, 160, 0.14, 10, false);
}

function syncUIElements() {
    const setVal = (id, value) => {
        const el = document.getElementById(id);
        if (el && document.activeElement !== el) el.value = value;
    };

    setVal("voltageSlider", experimentState.voltage);
    setVal("voltageValue", experimentState.voltage);
    setVal("currentSlider", experimentState.current);
    setVal("currentValue", experimentState.current.toFixed(1));
    setVal("angleSlider", experimentState.angle);
    setVal("angleValue", experimentState.angle);

    const setButton = (id, text, disabled, active) => {
        const btn = document.getElementById(id);
        if (!btn) return;
        btn.textContent = text;
        btn.disabled = !!disabled;
        btn.classList.toggle("active", !!active);
        btn.style.opacity = disabled ? "0.48" : "1";
        btn.style.cursor = disabled ? "not-allowed" : "pointer";
    };

    setButton("powerOnBtn", experimentState.powerOn ? "Power OFF" : "Power ON", false, experimentState.powerOn);
    setButton("startBeamBtn", experimentState.startBeamLocked ? "Beam Started" : "Start Beam", !experimentState.powerOn || experimentState.startBeamLocked || !experimentState.voltageSet, experimentState.beamOn);
    setButton("applyFieldBtn", experimentState.fieldApplied ? "Remove Magnetic Field" : "Apply Magnetic Field", !experimentState.powerOn || !experimentState.beamOn, experimentState.fieldApplied);

    ["voltageSlider", "voltageValue"].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.disabled = !experimentState.powerOn || experimentState.startBeamLocked;
    });
}

// function updateCalculationSection() {
//     renderObservationTable();
//     const mean = calculateMeanVID2();
//     const setHTML = (id, value) => {
//         const el = document.getElementById(id);
//         if (el) el.innerHTML = value;
//     };

//     if (mean > 0) {
//         const formattedMean = formatScientificHTML(mean, 5);
//         setHTML("meanVID2", formattedMean);
//         setHTML("resultValue", formattedMean);
//     } else {
//         setHTML("meanVID2", "");
//         setHTML("resultValue", "________________");
//     }

//     setHTML("emValue", experimentState.em > 0 ? formatScientificHTML(experimentState.em, 4) + " C/kg" : "________________ C/kg");
// }

function updateCalculationSection() {
    renderObservationTable();

    const mean = calculateMeanVID2();

    const resultValue = document.getElementById("resultValue");
    const emValue = document.getElementById("emValue");
    const meanVID2 = document.getElementById("meanVID2");

    if (mean > 0) {

        const formattedMean = formatScientificHTML(mean, 5);

        meanVID2.innerHTML = formattedMean;

        resultValue.className = "";
        resultValue.innerHTML = formattedMean;

    } else {

        meanVID2.innerHTML = "";

        resultValue.className = "calculation-line";
        resultValue.innerHTML = "";
    }

    if (experimentState.em > 0) {

        emValue.innerHTML =
            formatScientificHTML(experimentState.em, 4) +
            " C/kg";

    } else {

        emValue.innerHTML =
            '<span class="calculation-line"></span> C/kg';
    }
}

function addObservationRecord() {
    if (!experimentState.powerOn) return showPopup("Switch ON the apparatus first.");
    if (!experimentState.beamOn) return showPopup("Start the electron beam first.");
    if (!experimentState.fieldApplied) return showPopup("Apply the magnetic field first.");
    if (experimentState.current <= 0) return showPopup("Increase the Helmholtz coil current before recording.");

    const V = Number(experimentState.voltage);
    const I = Number(experimentState.current);
    const previous = experimentState.observations[experimentState.observations.length - 1];

    if (previous && Number(previous.voltage) === V && Number(previous.current) === I) {
        return showPopup("Change the accelerating voltage or coil current before taking the next observation.");
    }

    const idealDiameter = calculateIdealBeamDiameter();
    if (!isFinite(idealDiameter) || idealDiameter <= 0) {
        return showPopup("Beam diameter could not be calculated for the present settings.");
    }

    const readingNumber = experimentState.observations.length + 1;
    const measurementFactor = 1 + 0.006 * Math.sin(readingNumber * 1.731 + V * 0.017 + I * 2.413);
    const measuredDiameter = clamp(idealDiameter * measurementFactor, 0.012, 0.095);
    const d = Number(measuredDiameter.toFixed(DIAMETER_DECIMAL_PLACES));

    if (I <= 0 || d <= 0) return showPopup("Invalid beam diameter.");

    const ratio = V / (I * I * d * d);
    experimentState.observations.push({ voltage: V, current: I, diameter: d, ratio: ratio });

    renderObservationTable();
    updateCalculationSection();
    showPopup("Observation " + experimentState.observations.length + " recorded.");
    return true;
}

function renderObservationTable() {
    const tableBody = document.getElementById("tableBody");
    if (!tableBody) return;
    tableBody.innerHTML = "";

    experimentState.observations.forEach(record => {
        const row = document.createElement("tr");
        row.innerHTML = `
            <td>${Number(record.voltage).toFixed(0)}</td>
            <td>${Number(record.current).toFixed(2)}</td>
            <td>${Number(record.diameter).toFixed(4)}</td>
            <td>${formatScientificHTML(record.ratio, 5)}</td>
        `;
        tableBody.appendChild(row);
    });

    if (experimentState.observations.length === 0) {
        for (let i = 0; i < 4; i++) {
            const row = document.createElement("tr");
            row.innerHTML = "<td></td><td></td><td></td><td></td>";
            tableBody.appendChild(row);
        }
    }
}

function calculateMeanVID2() {
    if (!experimentState.observations.length) return 0;
    let sum = 0;
    experimentState.observations.forEach(record => { sum += Number(record.ratio); });
    return sum / experimentState.observations.length;
}

function measureBeamDiameter() {
    if (!experimentState.powerOn) return showPopup("Switch ON the apparatus first.");
    if (!experimentState.beamOn) return showPopup("Start the electron beam first.");
    if (!experimentState.fieldApplied) return showPopup("Apply the magnetic field first.");
    if (experimentState.current <= 0) return showPopup("Increase the Helmholtz coil current before measuring.");

    updateBeamDiameter();
    if (experimentState.beamDiameter <= 0) return showPopup("Beam diameter could not be measured.");
    addObservationRecord();
}

function calculateEM() {
    if (!experimentState.observations.length) return showPopup("Record at least one observation before calculating e/m.");
    const mean = calculateMeanVID2();
    if (mean <= 0) return showPopup("Unable to calculate the mean value.");

    const K = (8 * MU0 * experimentState.coilTurns) / (Math.sqrt(125) * experimentState.coilRadius);
    experimentState.em = (4 * mean) / (K * K);
    experimentState.experimentCompleted = true;

    updateCalculationSection();
    syncUIElements();
    showPopup("Calculation complete. e/m = " + experimentState.em.toExponential(4) + " C/kg.");
}

function resetExperiment() {
    Object.assign(experimentState, {
        powerOn: false, beamOn: false, fieldApplied: false, voltage: 0, current: 0,
        angle: 0, magneticField: 0, beamDiameter: 0, em: 0, observations: [],
        voltageSet: false, startBeamLocked: false, experimentCompleted: false, powerOffLocked: false
    });
    renderObservationTable();
    updateExperiment();
    showPopup("Experiment reset. You can start a new experiment.");
}

function showPopup(message) {
    const popup = document.getElementById("popup");
    if (!popup) return;
    popup.textContent = message;
    popup.classList.add("show");
    popup.style.display = "block";

    const canvas = document.getElementById("simscreen");
    if (canvas) {
        const rect = canvas.getBoundingClientRect();
        Object.assign(popup.style, {
            position: "fixed", left: (rect.left + rect.width / 2) + "px", top: (rect.top + rect.height / 2) + "px",
            transform: "translate(-50%, -50%)", zIndex: "100000", pointerEvents: "none",
            maxWidth: Math.max(280, rect.width * 0.72) + "px", textAlign: "center", boxSizing: "border-box"
        });
    }

    clearTimeout(showPopup.timer);
    showPopup.timer = setTimeout(() => {
        popup.classList.remove("show");
        popup.style.display = "none";
    }, 2500);
}

function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

function fitCamera() {
    if (!camera || !renderer) return;
    const canvas = renderer.domElement;
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || 600;

    camera.aspect = width / height;
    camera.fov = 34;
    camera.updateProjectionMatrix();

    const distance = Math.max(
        (16 / 2) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)),
        (20 / 2) / (Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * Math.max(camera.aspect, 0.45))
    ) * 1.18;

    camera.position.set(0, 3.5, distance);
    camera.lookAt(0, 3.2, 0);

    if (controls) {
        controls.target.set(0, 3.2, 0);
        controls.update();
    }
}

function onWindowResize() {
    const canvas = document.getElementById("simscreen");
    if (!canvas || !camera || !renderer) return;

    const width = canvas.clientWidth || canvas.parentElement?.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || canvas.parentElement?.clientHeight || 600;

    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
}

function installFinalResponsiveFixes() {
    const style = document.createElement("style");
    style.textContent = `
        html, body, .container { width: 100%; max-width: 100%; overflow-x: hidden !important; }
        .main { width: 100%; max-width: 100%; box-sizing: border-box; }
        .simulation, .right-panel { min-width: 0 !important; max-width: 100% !important; }
        .simulation-scroll { width: 100% !important; max-width: 100% !important; overflow: auto !important; scrollbar-width: thin !important; -ms-overflow-style: auto !important; }
        .simulation-scroll::-webkit-scrollbar { width: 10px !important; height: 10px !important; display: block !important; }
        .simulation-scroll::-webkit-scrollbar-track { background: rgba(0,0,0,.10) !important; border-radius: 8px !important; }
        .simulation-scroll::-webkit-scrollbar-thumb { background: rgba(40,45,50,.55) !important; border-radius: 8px !important; }
        .simulation-scroll::-webkit-scrollbar-thumb:hover { background: rgba(40,45,50,.80) !important; }
        .section-canvas { width: 100% !important; max-width: 100% !important; overflow: auto !important; box-sizing: border-box !important; }
        #simscreen { display: block !important; width: 100% !important; max-width: none !important; height: 100% !important; touch-action: none; }
        #componentTooltip { white-space: nowrap; pointer-events: none; z-index: 99999; }
        #popup { z-index: 100000 !important; }
         @media (max-width: 800px) {
            .main { grid-template-columns: 1fr !important; }
            .right-panel { width: 100% !important; }
            .top-right { grid-template-columns: 1fr !important; }
            .section-canvas, .simulation-scroll { height: 420px !important; }
        }
        @media (max-width: 430px) {
            .section-canvas, .simulation-scroll { height: 350px !important; }
            #simscreen { width: 100% !important; height: 100% !important; }
        }
        @media (max-width: 375px) {
            .section-canvas, .simulation-scroll { height: 320px !important; }
        }
    `;
    document.head.appendChild(style);
}

function animate() {
    requestAnimationFrame(animate);
    if (controls) controls.update();

    if (experimentState.powerOn && lampBulb && lampPointLight) {
        const time = performance.now();
        const pulse = 1 + Math.sin(time * 0.004) * 0.035;
        lampBulb.scale.set(pulse, pulse, pulse);
        lampPointLight.intensity = 0.72 + Math.sin(time * 0.004) * 0.04;
    }

    if (experimentState.powerOn && indicatorMaterial) {
        const time = performance.now();
        indicatorMaterial.emissiveIntensity = 2.35 + Math.sin(time * 0.006) * 0.45;
    }

    if (renderer) renderer.render(scene, camera);
}

installFinalResponsiveFixes();

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
} else {
    init();
}