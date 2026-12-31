"use strict";
(function () {
    const EPSILON_0 = 8.8541878128e-12;
    const PLATE_AREA_CM2 = 100;
    const PLATE_GAP_MM = 1.00;
    const PLATE_AREA_M2 = PLATE_AREA_CM2 * 1e-4;
    const PLATE_GAP_M = PLATE_GAP_MM * 1e-3;
    const BASE_AIR_CAPACITANCE = EPSILON_0 * PLATE_AREA_M2 / PLATE_GAP_M * 1e12;
    const MAX_TRIALS = 5;
    const MIN_DIELECTRIC_THICKNESS_MM = 0.01;
    const DEFAULT_DIELECTRIC_THICKNESS_MM = PLATE_GAP_MM;
    let measuredThicknessMM = DEFAULT_DIELECTRIC_THICKNESS_MM;
    let scene, camera, renderer, controls, container, canvas, raycaster, pointer;
    let apparatusGroup, dielectricMesh, screwGaugeGroup, meterGroup, tooltip;
    let meterDisplayCtx, meterTexture;
    let experimentStarted = false;
    let thicknessMeasured = false;
    let dielectricInserted = false;
    let isInserting = false;
    let animProgress = 0;
    let initialized = false;
    let currentMaterial = "";
    let currentK = 0;
    let airCapacitance = 0;
    let dielectricCapacitance = 0;
    let recordedTrials = [];
    const MATERIALS = {
        Plastic: { k: 3.0, color: 0xf8fafc, opacity: 0.35, transmission: 0.8, roughness: 0.12 },
        Glass: { k: 5.0, color: 0xcbd5e1, opacity: 0.65, transmission: 0.55, roughness: 0.16 },
        Paper: { k: 3.5, color: 0xffffff, opacity: 1, transmission: 0, roughness: 0.85 }
    };
    const $ = id => document.getElementById(id);
    const materialSelect = $("dielectricMaterialSelect");
    const cAirBox = $("RValue");
    const cPrimeBox = $("XValue");
    const thicknessBox = $("dielectricThicknessValue");
    const kBox = $("KValue");
    const separationBox = $("plateSeparationValue");
    const areaBox = $("plateAreaValue");
    const digitalMeterText = $("digitalCapacitance");
    const screwGaugeOverlay = $("screwGaugeOverlay");
    const micrometerReadingText = $("micrometerReadingText");
    const startBtn = $("setupBtn");
    const measureThicknessBtn = $("reverseBtn");
    const insertBtn = $("insertXBtn");
    const calculateBtn = $("dielectricCalculateBtn");
    const resetBtn = $("resetBtn");
    const tableBody = $("dielectricTableBody");
    const meanD = $("meanD");
    const meanCPrime = $("meanCPrime");
    const meanThickness = $("meanThickness");
    const tableMeanFigure = $("tableMeanFigure");
    const popup = $("popup");
    window.initExperiment = function () {
        if (initialized) return;
        container = $("simulationCanvasContainer");
        canvas = $("simscreen");
        if (!container || !canvas || !window.THREE) {
            console.error("Simulation canvas or Three.js is missing.");
            return;
        }
        initialized = true;
        createTooltip();
        createGaugeModal();
        initThreeScene();
        buildExtras();
        bindDomEvents();
        setInitialState();
        animate();
    };
    function initThreeScene() {
        scene = new THREE.Scene();
        scene.background = new THREE.Color(0x9ca3af);
        camera = new THREE.PerspectiveCamera(38, Math.max(container.clientWidth, 1) / Math.max(container.clientHeight, 1), 0.1, 100);
        camera.position.set(2, 6.5, 11);
        renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(container.clientWidth, container.clientHeight, false);
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        controls = new THREE.OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.dampingFactor = 0.06;
        controls.minDistance = 6;
        controls.maxDistance = 22;
        controls.maxPolarAngle = Math.PI / 2.05;
        controls.target.set(0.2, 1.2, 0);
        raycaster = new THREE.Raycaster();
        pointer = new THREE.Vector2();
        scene.add(new THREE.AmbientLight(0xffffff, 0.8));
        const keyLight = new THREE.DirectionalLight(0xffffff, 1);
        keyLight.position.set(6, 14, 8);
        keyLight.castShadow = true;
        keyLight.shadow.mapSize.set(1024, 1024);
        scene.add(keyLight);
        const fillLight = new THREE.DirectionalLight(0xdbeafe, 0.4);
        fillLight.position.set(-8, 5, -5);
        scene.add(fillLight);
        buildLaboratoryEnvironment();
        buildCapacitorApparatus();
        buildDielectricSheet();
        buildVirtualScrewGauge();
        buildCapacitanceMeter();
        buildConnectingWires();
        bindHoverLabels();
        window.addEventListener("resize", onWindowResize);
    }
    function addLabel(object, label) {
        object.userData.label = label;
        return object;
    }
    function buildLaboratoryEnvironment() {
        const table = new THREE.Mesh(new THREE.BoxGeometry(18, 0.4, 11), new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.7, metalness: 0.1 }));
        table.position.y = -0.2;
        table.receiveShadow = true;
        addLabel(table, "Laboratory Table");
        scene.add(table);
        const trim = new THREE.Mesh(new THREE.BoxGeometry(18, 0.2, 0.1), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 }));
        trim.position.set(0, -0.1, 5.55);
        scene.add(trim);
    }
    function buildCapacitorApparatus() {
        apparatusGroup = new THREE.Group();
        apparatusGroup.name = "Parallel Plate Capacitor";
        const base = new THREE.Mesh(new THREE.BoxGeometry(5.9, 0.25, 4.2), new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.3, roughness: 0.5 }));
        base.position.set(-0.9, 0.125, 0);
        base.castShadow = true;
        base.receiveShadow = true;
        addLabel(base, "Mounting Base");
        apparatusGroup.add(base);
        const standMaterial = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.25, metalness: 0.1 });
        const standGeometry = spool(1.0, 0.2, 0.11);
        const standPositions = [[-3.2, -1.35], [-3.2, 1.35], [0.2, -1.35], [0.2, 1.35]];
        standPositions.forEach(([x, z], index) => {
            const stand = new THREE.Mesh(standGeometry, standMaterial);
            stand.position.set(x, 0.75, z);
            stand.castShadow = true;
            addLabel(stand, "Insulating Support Stand " + (index + 1));
            apparatusGroup.add(stand);
        });
        const plateMaterial = new THREE.MeshStandardMaterial({ color: 0xd8e1e8, metalness: 0.85, roughness: 0.18 });
        const fixedPlate = new THREE.Mesh(new THREE.BoxGeometry(4, 0.1, 3.2), plateMaterial);
        fixedPlate.position.set(-1.5, 1.3, 0);
        fixedPlate.castShadow = true;
        fixedPlate.receiveShadow = true;
        addLabel(fixedPlate, "Fixed Capacitor Plate");
        apparatusGroup.add(fixedPlate);
        const upperPlate = new THREE.Mesh(new THREE.BoxGeometry(4, 0.1, 3.2), plateMaterial.clone());
        upperPlate.position.set(-1.5, 1.65, 0);
        upperPlate.castShadow = true;
        upperPlate.receiveShadow = true;
        addLabel(upperPlate, "Movable Capacitor Plate");
        apparatusGroup.add(upperPlate);
        parts.upper = upperPlate;
        const knobGeometry = spool(0.42, 0.22, 0.11);
        const knobMaterial = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3 });
        [-2.7, -0.3].forEach(x => {
            const knob = new THREE.Mesh(knobGeometry, knobMaterial);
            knob.position.set(x, 1.91, -0.9);
            addLabel(knob, "Insulating Plate Handle");
            apparatusGroup.add(knob);
        });
        const terminalGeometry = new THREE.CylinderGeometry(0.08, 0.08, 0.3, 16);
        const fixedTerminal = new THREE.Mesh(terminalGeometry, new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6, roughness: 0.4 }));
        fixedTerminal.position.set(-3.62, 1.3, -1.3);   // side edge, not on top
        fixedTerminal.rotation.z = Math.PI / 2;
        addLabel(fixedTerminal, "Negative Capacitor Terminal");
        apparatusGroup.add(fixedTerminal);
        const upperTerminal = new THREE.Mesh(terminalGeometry, new THREE.MeshStandardMaterial({ color: 0xef4444, metalness: 0.4, roughness: 0.3 }));
        upperTerminal.position.set(-3.2, 1.85, 1.3);
        addLabel(upperTerminal, "Positive Capacitor Terminal");
        apparatusGroup.add(upperTerminal);
        parts.terminal = upperTerminal;
        scene.add(apparatusGroup);
    }
const parts = {};
    let holder, holderWire, gapMark, showDistance = false;

    function spool(h, flange, neck) {
        const half = h / 2, lip = h * 0.18;
        return new THREE.LatheGeometry([[0, -half], [flange, -half], [flange, -half + lip], [neck, -half + lip],
            [neck, half - lip], [flange, half - lip], [flange, half], [0, half]].map(p => new THREE.Vector2(p[0], p[1])), 28);
    }
    function mesh(parent, geometry, color, x, y, z, label) {
        const m = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.4 }));
        m.position.set(x, y, z);
        if (label) addLabel(m, label);
        parent.add(m);
        return m;
    }
    function textSprite(text, width) {
        const c = document.createElement("canvas"); c.width = 512; c.height = 96;
        const g = c.getContext("2d");
        g.fillStyle = "#fff"; g.fillRect(0, 0, 512, 96);
        g.fillStyle = "#111"; g.font = "bold 40px Arial"; g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText(text, 256, 50);
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }));
        sprite.scale.set(width, width * 96 / 512, 1);
        return sprite;
    }
    function setPlateMode(mode) {
        const vertical = mode === "vertical";
        holder.visible = holderWire.visible = vertical;
        parts.red.visible = parts.terminal.visible = !vertical;
    }
    function panel(css, html) {
        const box = document.createElement("div");
        box.style.cssText = "position:absolute;z-index:20;background:#087f78;color:#fff;padding:8px 12px;border-radius:6px;font-size:13px;display:flex;gap:14px;" + css;
        box.innerHTML = html;
        $("simulationCanvasContainer").appendChild(box);
        return box;
    }
    // ===== HORIZONTAL PLATE OPTION (START) =====
    // To remove the horizontal option later: set HORIZONTAL_OPTION to false.
    // (To delete the code too, remove this block and its call "buildModeSelector();".)
    const HORIZONTAL_OPTION = false;
    function buildModeSelector() {
        if (!HORIZONTAL_OPTION) return;
        panel("left:10px;bottom:10px;",
            '<label><input type="radio" name="plateMode" value="vertical" checked> Vertical plate</label>' +
            '<label><input type="radio" name="plateMode" value="horizontal"> Horizontal plate</label>')
            .addEventListener("change", e => setPlateMode(e.target.value));
    }
    // ===== HORIZONTAL PLATE OPTION (END) =====
    function buildExtras() {
        // side holder clamping the movable plate, with its own wire (vertical option)
        holder = new THREE.Group();
        [0.09, -0.09].forEach(y => mesh(holder, new THREE.BoxGeometry(0.9, 0.09, 0.16), 0xa8b0b8, 2.15, y, 0, "Plate Holder"));
        mesh(holder, new THREE.BoxGeometry(0.2, 0.62, 0.3), 0xa8b0b8, 2.65, 0, 0, "Plate Holder");
        mesh(holder, new THREE.CylinderGeometry(0.15, 0.15, 0.24, 24), 0x111111, 2.87, 0, 0, "Plate Holder").rotation.z = Math.PI / 2;
        parts.upper.add(holder);
        const path = new THREE.CatmullRomCurve3([[1.48, 1.65, 0], [2.1, 1.9, 0.6], [2.8, 1.75, 2.2], [3.8, 0.7, 2.3], [3.9, 0.675, 1.45]]
            .map(p => new THREE.Vector3(...p)));
        holderWire = mesh(scene, new THREE.TubeGeometry(path, 80, 0.04, 8, false), 0xd92d20, 0, 0, 0, "Positive Connecting Wire");
        // power supply for the meter only (not connected to the plates)
        // mesh(scene, new THREE.BoxGeometry(1.5, 1.1, 1.3), 0x1e3a5f, 6.9, 0.68, 0.4, "Power Supply (for the meter)");
        // const cord = new THREE.CatmullRomCurve3([[6.9, 0.35, 1.05], [6.5, 0.2, 1.8], [5.9, 0.3, 1.1], [5.65, 0.5, 0.5]]
        //     .map(p => new THREE.Vector3(...p)));
        // mesh(scene, new THREE.TubeGeometry(cord, 40, 0.05, 8, false), 0x111111, 0, 0, 0, "Power Supply Cable");
        // const name = textSprite("POWER SUPPLY", 1.6); name.position.set(6.9, 1.55, 0.4); scene.add(name);
        // constant separation d, hidden until asked for
        gapMark = new THREE.Group();
        mesh(gapMark, new THREE.CylinderGeometry(0.02, 0.02, 0.25, 8), 0xdc2626, -3.75, 1.475, 1.6);
        [[1.56, 0], [1.39, Math.PI]].forEach(([y, turn]) => { mesh(gapMark, new THREE.ConeGeometry(0.07, 0.09, 12), 0xdc2626, -3.75, y, 1.6).rotation.z = turn; });
        const text = textSprite("d = " + PLATE_GAP_MM.toFixed(2) + " mm (constant)", 2.4);
        text.position.set(-5.05, 1.475, 1.6); gapMark.add(text);
        gapMark.visible = false; scene.add(gapMark);

        buildModeSelector();
        const toggle = panel("right:22px;top:10px;cursor:pointer;", '<label ><input type="radio"> Show distance d</label>');
        const meter = $("digitalMeterDisplay");
        if (meter) toggle.style.top = (meter.offsetTop + meter.offsetHeight + 8) + "px";
        const radio = toggle.querySelector("input");
        radio.addEventListener("click", () => { showDistance = !showDistance; radio.checked = gapMark.visible = showDistance; });
        setPlateMode("vertical");   // default
    }

    function buildDielectricSheet() {
        const geometry = new THREE.BoxGeometry(3.95, 0.14, 3.15);
        const material = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: 0.3, transmission: 0, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false });
        dielectricMesh = new THREE.Mesh(geometry, material);
        dielectricMesh.castShadow = true;
        dielectricMesh.receiveShadow = true;
        addLabel(dielectricMesh, "Dielectric Material");
        setDielectricPosition(0);
        scene.add(dielectricMesh);
    }
    function setDielectricPosition(progress) {
        if (!dielectricMesh) return;
        const outsideX = -6.2;
        const outsideZ = 1.0;
        const insideX = -1.5;
        const insideZ = 0;
        const x = outsideX + progress * (insideX - outsideX);
        const z = outsideZ + progress * (insideZ - outsideZ);
        dielectricMesh.position.set(x, 1.475, z);
    }
    function updateMaterialProps() {
        if (!materialSelect) return false;
        const selected = materialSelect.value;
        const props = MATERIALS[selected];
        if (!props) {
            currentMaterial = "";
            currentK = 0;
            return false;
        }
        currentMaterial = selected;
        currentK = props.k;
        if (dielectricMesh) {
            dielectricMesh.material.color.setHex(props.color);
            dielectricMesh.material.opacity = props.opacity;
            dielectricMesh.material.transmission = props.transmission;
            dielectricMesh.material.roughness = props.roughness;
            dielectricMesh.material.needsUpdate = true;
        }
        return true;
    }
    function buildVirtualScrewGauge() {
        screwGaugeGroup = new THREE.Group();
        screwGaugeGroup.name = "Virtual Screw Gauge";
        screwGaugeGroup.position.set(-5.6, 0.2, 2.8);
        const base = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.2, 1.4), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 }));
        base.position.y = 0.1;
        screwGaugeGroup.add(base);
        const frame = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.14, 16, 32, Math.PI), new THREE.MeshStandardMaterial({ color: 0x089b93, metalness: 0.4, roughness: 0.3 }));
        frame.rotation.z = Math.PI / 2;
        frame.position.set(0, 0.9, 0);
        screwGaugeGroup.add(frame);
        const metalMaterial = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.9, roughness: 0.2 });
        const anvil = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.4, 16), metalMaterial);
        anvil.rotation.z = Math.PI / 2;
        anvil.position.set(-0.5, 0.9, 0);
        screwGaugeGroup.add(anvil);
        const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.7, 16), metalMaterial.clone());
        spindle.rotation.z = Math.PI / 2;
        spindle.position.set(0.15, 0.9, 0);
        screwGaugeGroup.add(spindle);
        const thimble = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.8, 24), new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.3 }));
        thimble.rotation.z = Math.PI / 2;
        thimble.position.set(0.7, 0.9, 0);
        screwGaugeGroup.add(thimble);
        const ratchet = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.35, 16), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 }));
        ratchet.rotation.z = Math.PI / 2;
        ratchet.position.set(1.2, 0.9, 0);
        screwGaugeGroup.add(ratchet);
        screwGaugeGroup.visible = false;
        scene.add(screwGaugeGroup);
    }
    function buildCapacitanceMeter() {
        meterGroup = new THREE.Group();
        meterGroup.name = "Capacitance Meter";
        meterGroup.position.set(4.5, 0.125, 0);
        const body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2, 2.8), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.15 }));
        body.position.y = 1;
        body.castShadow = true;
        body.receiveShadow = true;
        addLabel(body, "Capacitance Meter");
        meterGroup.add(body);
        const bezel = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.6, 0.1), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 }));
        bezel.position.set(0, 1.1, 1.41);
        addLabel(bezel, "Capacitance Meter Screen");
        meterGroup.add(bezel);
        const meterCanvas = document.createElement("canvas");
        meterCanvas.width = 512;
        meterCanvas.height = 256;
        meterDisplayCtx = meterCanvas.getContext("2d");
        meterTexture = new THREE.CanvasTexture(meterCanvas);
        const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.85), new THREE.MeshBasicMaterial({ map: meterTexture }));
        screen.position.set(0, 1.35, 1.47);
        addLabel(screen, "Digital Capacitance Reading");
        meterGroup.add(screen);
        const jackGeometry = new THREE.CylinderGeometry(0.1, 0.1, 0.25, 16);
        jackGeometry.rotateX(Math.PI / 2);
        const redJack = new THREE.Mesh(jackGeometry, new THREE.MeshStandardMaterial({ color: 0xef4444, metalness: 0.3 }));
        redJack.position.set(-0.6, 0.55, 1.45);
        addLabel(redJack, "Positive Meter Input");
        meterGroup.add(redJack);
        const blackJack = new THREE.Mesh(jackGeometry, new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.5 }));
        blackJack.position.set(0.6, 0.55, 1.45);
        addLabel(blackJack, "Negative Meter Input");
        meterGroup.add(blackJack);
        const powerLed = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 12), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
        powerLed.position.set(-0.85, 1.72, 1.5);
        addLabel(powerLed, "Power Indicator");
        meterGroup.add(powerLed);
        scene.add(meterGroup);
        updateMeterTexture(0);
    }
    function updateMeterTexture(value) {
        if (!meterDisplayCtx || !meterTexture) return;
        const ctx = meterDisplayCtx;
        ctx.clearRect(0, 0, 512, 256);
        ctx.fillStyle = "#0f172a";
        ctx.fillRect(0, 0, 512, 256);
        ctx.strokeStyle = "#1e293b";
        ctx.lineWidth = 8;
        ctx.strokeRect(8, 8, 496, 240);
        ctx.fillStyle = "#94a3b8";
        ctx.font = "bold 26px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("CAPACITANCE METER (pF)", 256, 45);
        ctx.fillStyle = experimentStarted ? "#46ff76" : "#64748b";
        ctx.font = "bold 96px monospace";
        ctx.fillText(Number(value || 0).toFixed(2), 256, 155);
        ctx.fillStyle = experimentStarted ? "#86efac" : "#475569";
        let stateText = "OFF";
        if (experimentStarted) {
            stateText = dielectricInserted ? "pF [" + currentMaterial.toUpperCase() + "]" : "pF [AIR]";
        }
        ctx.font = "bold 34px sans-serif";
        ctx.fillText(stateText, 256, 215);
        meterTexture.needsUpdate = true;
    }
    function buildConnectingWires() {
        const redMaterial = new THREE.MeshStandardMaterial({ color: 0xd92d20, roughness: 0.4 });
        const blackMaterial = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.5 });
        const blackPoints = [
            new THREE.Vector3(-3.77, 1.3, -1.3),
            new THREE.Vector3(-3.5, 0.8, -1.9),
            new THREE.Vector3(-3.0, 0.42, 2.7),
            new THREE.Vector3(0.5, 0.42, 3.0),
            new THREE.Vector3(3.0, 0.42, 2.8),
            new THREE.Vector3(4.5, 0.48, 2.2),
            new THREE.Vector3(5.1, 0.675, 1.45)
        ];
        const blackCurve = new THREE.CatmullRomCurve3(blackPoints);
        const blackWire = new THREE.Mesh(new THREE.TubeGeometry(blackCurve, 80, 0.04, 8, false), blackMaterial);
        addLabel(blackWire, "Negative Connecting Wire");
        scene.add(blackWire);
        const redPoints = [
            new THREE.Vector3(-3.2, 1.85, 1.3),
            new THREE.Vector3(-2.0, 2.45, 2.1),
            new THREE.Vector3(0.8, 2.3, 2.9),
            new THREE.Vector3(2.8, 1.75, 3.0),
            new THREE.Vector3(3.8, 0.7, 2.3),
            new THREE.Vector3(3.9, 0.675, 1.45)
        ];
        const redCurve = new THREE.CatmullRomCurve3(redPoints);
        const redWire = new THREE.Mesh(new THREE.TubeGeometry(redCurve, 80, 0.04, 8, false), redMaterial);
        addLabel(redWire, "Positive Connecting Wire");
        scene.add(redWire);
        parts.red = redWire;
    }
    function createTooltip() {
        tooltip = $("componentTooltip");
        if (!tooltip) {
            tooltip = document.createElement("div");
            tooltip.id = "componentTooltip";
            container.appendChild(tooltip);
        }
        Object.assign(tooltip.style, {
            position: "absolute",
            display: "none",
            zIndex: "20",
            pointerEvents: "none",
            background: "rgba(15, 23, 42, 0.95)",
            color: "#ffffff",
            padding: "7px 11px",
            borderRadius: "5px",
            fontSize: "13px",
            fontWeight: "600",
            whiteSpace: "nowrap",
            boxShadow: "0 4px 12px rgba(0,0,0,0.25)"
        });
    }
    function bindHoverLabels() {
        canvas.addEventListener("pointermove", event => {
            if (!renderer || !camera || !raycaster) return;
            const rect = canvas.getBoundingClientRect();
            pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
            pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
            raycaster.setFromCamera(pointer, camera);
            const objects = [];
            scene.traverse(object => {
                if (object.isMesh && object.visible && object.userData.label) {
                    objects.push(object);
                }
            });
            const hits = raycaster.intersectObjects(objects, false);
            if (!hits.length) {
                tooltip.style.display = "none";
                return;
            }
            tooltip.textContent = hits[0].object.userData.label;
            tooltip.style.display = "block";
            const containerRect = container.getBoundingClientRect();
            tooltip.style.left = Math.min(event.clientX - containerRect.left + 12, Math.max(0, container.clientWidth - 230)) + "px";
            tooltip.style.top = Math.max(0, event.clientY - containerRect.top - 32) + "px";
        });
        canvas.addEventListener("pointerleave", () => {
            if (tooltip) tooltip.style.display = "none";
        });
    }
    let gaugeTotalThicknessMM = MIN_DIELECTRIC_THICKNESS_MM;
    let isThimbleDragging = false;
    let dragStartX = 0;
    let dragStartThickness = 0.00;
    function createGaugeModal() {
        if ($("gaugeMeasurementModal")) return;
        const modal = document.createElement("div");
        modal.id = "gaugeMeasurementModal";
        modal.innerHTML = `
            <style>
                #gaugeMeasurementModal { position: fixed; inset: 0; z-index: 99999; display: none; align-items: center; justify-content: center; padding: 14px; background: rgba(8, 45, 47, 0.78); font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; color: #e7fffc; backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); }
                #gaugeMeasurementModal * { box-sizing: border-box; }
                #gaugeMeasurementModal .ms-dialog { width: min(960px, 98vw); max-height: 94vh; overflow-y: auto; border-radius: 14px; background: #f8fffe; color: #173b3b; border: 1px solid #089b93; box-shadow: 0 25px 60px rgba(0, 0, 0, 0.35), 0 0 20px rgba(8, 155, 147, 0.18); display: flex; flex-direction: column; }
                #gaugeMeasurementModal .ms-header { display: flex; align-items: center; justify-content: space-between; padding: 14px 20px; background: linear-gradient(120deg, #0aaea5 0%, #397f7b 100%); border-bottom: 1px solid #087f79; border-top-left-radius: 13px; border-top-right-radius: 13px; }
                #gaugeMeasurementModal .ms-header-title { margin: 0; font-size: 1.35rem; font-weight: 700; background: linear-gradient(120deg, #ffffff 0%, #e2fffb 100%); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
                #gaugeMeasurementModal .ms-sub { font-size: 0.82rem; color: #e1fffb; margin-top: 3px; }
                #gaugeMeasurementModal .ms-sub strong { color: #eafffc; }
                #gaugeMeasurementModal .ms-close { background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(255, 255, 255, 0.1); color: #527775; width: 32px; height: 32px; border-radius: 8px; font-size: 20px; line-height: 1; display: flex; align-items: center; justify-content: center; cursor: pointer; transition: all 0.18s; }
                #gaugeMeasurementModal .ms-close:hover { background: rgba(239, 68, 68, 0.2); border-color: #ef4444; color: #ffffff; }
                #gaugeMeasurementModal .ms-body { padding: 16px 20px; display: flex; flex-direction: column; gap: 14px; }
                #gaugeMeasurementModal .ms-canvas-card { position: relative; background: #eaf8f7; border: 1px solid #b8dfdc; border-radius: 12px; padding: 12px; overflow: hidden; box-shadow: inset 0 0 20px rgba(0, 0, 0, 0.4); }
                #gaugeMeasurementModal .ms-canvas-card svg { display: block; width: 100%; max-height: 290px; margin: 0 auto; filter: drop-shadow(0 6px 14px rgba(0,0,0,0.4)); }
                #gaugeMeasurementModal .ms-drag-hint { position: absolute; bottom: 10px; left: 14px; font-size: 0.72rem; color: #6b7a99; pointer-events: none; }
                #gaugeMeasurementModal .ms-drag-hint strong { color: #4f8ef7; }
                #gaugeMeasurementModal .ms-range-badge { position: absolute; top: 12px; left: 14px; font-size: 0.72rem; color: #397f7b; background: rgba(245, 200, 66, 0.08); border: 1px solid rgba(245, 200, 66, 0.25); border-radius: 6px; padding: 3px 8px; font-weight: 600; }
                #gaugeMeasurementModal .ms-step-controls { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: center; padding: 8px 12px; background: #e5f5f3; border: 1px solid #b8dfdc; border-radius: 10px; }
                #gaugeMeasurementModal .ms-slider { width: 60%; max-width: 100%; margin: 0 auto 6px; min-width: 180px; height: 6px; border-radius: 3px; background: #1f2535; outline: none; cursor: pointer; accent-color: #089b93; }
                #gaugeMeasurementModal .ms-btn-sm { padding: 5px 11px; font-size: 0.78rem; font-weight: 600; border-radius: 6px; border: 1px solid #9bcac6; background: #d9efed; color: #174746; cursor: pointer; transition: all 0.15s; }
                #gaugeMeasurementModal .ms-btn-sm:hover { background: #28324a; border-color: #089b93; color: #ffffff; }
                #gaugeMeasurementModal .ms-info-row { display: grid; grid-template-columns: 160px auto 1fr; gap: 12px; align-items: stretch; }
                #gaugeMeasurementModal .ms-readout { display: flex; flex-direction: column; align-items: center; justify-content: center; background: #f0fffd; border: 2px solid #089b93; border-radius: 12px; padding: 12px 10px; box-shadow: inset 0 0 24px rgba(0, 255, 65, 0.05), 0 0 16px rgba(0, 255, 65, 0.08); }
                #gaugeMeasurementModal .ms-readout-lbl { font-size: 0.65rem; color: #397f7b; text-transform: uppercase; letter-spacing: 0.12em; margin-bottom: 4px; font-weight: 700; }
                #gaugeMeasurementModal .ms-readout-val { font-family: 'Courier New', monospace; font-size: 2.1rem; font-weight: 700; color: #087f79; text-shadow: none; line-height: 1; }
                #gaugeMeasurementModal .ms-readout-unit { font-size: 0.72rem; color: #397f7b; margin-top: 5px; letter-spacing: 0.06em; font-weight: 600; }
                #gaugeMeasurementModal .ms-reading-cells { display: flex; gap: 8px; align-items: stretch; }
                #gaugeMeasurementModal .ms-rcell { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; background: #f3fbfa; border: 1px solid #c4e1de; border-radius: 10px; padding: 10px 8px; min-width: 82px; text-align: center; position: relative; overflow: hidden; }
                #gaugeMeasurementModal .ms-rcell::before { content: ''; position: absolute; top: 0; left: 0; right: 0; height: 3px; border-radius: 10px 10px 0 0; }
                #gaugeMeasurementModal .ms-rcell-msr::before { background: #089b93; }
                #gaugeMeasurementModal .ms-rcell-csr::before { background: #81c784; }
                #gaugeMeasurementModal .ms-rcell-lc::before  { background: #62bdb6; }
                #gaugeMeasurementModal .ms-rcell-msr .ms-rcell-abbr { color: #eafffc; }
                #gaugeMeasurementModal .ms-rcell-csr .ms-rcell-abbr { color: #397f7b; }
                #gaugeMeasurementModal .ms-rcell-lc .ms-rcell-abbr  { color: #397f7b; }
                #gaugeMeasurementModal .ms-rcell-abbr { font-size: 0.68rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; }
                #gaugeMeasurementModal .ms-rcell-val { font-family: 'Courier New', monospace; font-size: 1.5rem; font-weight: 700; color: #174746; line-height: 1.1; margin: 4px 0 2px; }
                #gaugeMeasurementModal .ms-rcell-unit { font-size: 0.62rem; color: #6b7a99; }
                #gaugeMeasurementModal .ms-rcell-name { font-size: 0.58rem; color: #6b7a99; margin-top: 4px; letter-spacing: 0.03em; line-height: 1.1; }
                #gaugeMeasurementModal .ms-formula-box { background: #f3fbfa; border: 1px solid #c4e1de; border-radius: 12px; padding: 12px 14px; display: flex; flex-direction: column; justify-content: center; gap: 4px; font-size: 0.8rem; }
                #gaugeMeasurementModal .ms-formula-title { font-size: 0.72rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #4f8ef7; margin-bottom: 2px; }
                #gaugeMeasurementModal .ms-formula-legend { font-size: 0.62rem; color: #6b7a99; line-height: 1.6; border-bottom: 1px solid #2a3050; padding-bottom: 4px; margin-bottom: 4px; }
                #gaugeMeasurementModal .ms-leg-msr { color: #087f79; font-weight: 700; }
                #gaugeMeasurementModal .ms-leg-csr { color: #397f7b; font-weight: 700; }
                #gaugeMeasurementModal .ms-leg-lc  { color: #397f7b; font-weight: 700; }
                #gaugeMeasurementModal .ms-formula-step { font-family: 'Courier New', monospace; color: #527775; font-size: 0.85rem; }
                #gaugeMeasurementModal .ms-formula-result { font-family: 'Courier New', monospace; color: #087f79; font-size: 1.05rem; font-weight: 700; margin-top: 2px; }
                #gaugeMeasurementModal .ms-footer { display: flex; align-items: center; flex-wrap: wrap; gap: 12px; padding: 14px 20px; background: #e5f5f3; border-top: 1px solid #b8dfdc; border-bottom-left-radius: 13px; border-bottom-right-radius: 13px; }
                #gaugeMeasurementModal .ms-footer-label { font-size: 0.85rem; font-weight: 600; color: #174746; }
                #gaugeMeasurementModal .ms-footer-input { width: 105px; padding: 8px 10px; border: 1.5px solid #8fc5c0; border-radius: 8px; font-size: 1.1rem; font-weight: 700; font-family: 'Courier New', monospace; color: #00ff55; background: #ffffff; outline: none; }
                #gaugeMeasurementModal .ms-spacer { flex: 1; }
                #gaugeMeasurementModal .ms-btn { padding: 9px 20px; border-radius: 8px; font-size: 0.88rem; font-weight: 600; cursor: pointer; transition: all 0.18s; border: 1px solid transparent; }
                #gaugeMeasurementModal .ms-btn-record { background: linear-gradient(120deg, #0aaea5 0%, #397f7b 100%); color: #ffffff; box-shadow: 0 0 16px rgba(8, 155, 147, 0.25); }
                #gaugeMeasurementModal .ms-btn-record:hover { background: linear-gradient(120deg, #089b93 0%, #276e69 100%); box-shadow: 0 0 20px rgba(8, 155, 147, 0.35); transform: translateY(-1px); }
                #gaugeMeasurementModal .ms-btn-close { background: #1f2535; border-color: #2a3050; color: #527775; }
                #gaugeMeasurementModal .ms-btn-close:hover { background: #c4e8e4; color: #174746; }
                /* Refined, compact layout for the screw-gauge workspace */
                #gaugeMeasurementModal { padding: 20px; }
                #gaugeMeasurementModal .ms-dialog { width: min(1120px, 96vw); max-height: 92vh; border-radius: 18px; border-color: #b7dedb; box-shadow: 0 24px 70px rgba(13, 54, 58, .28); }
                #gaugeMeasurementModal .ms-header { padding: 16px 24px; gap: 18px; }
                #gaugeMeasurementModal .ms-header-title { font-size: clamp(1.08rem, 1.8vw, 1.38rem); letter-spacing: -.02em; }
                #gaugeMeasurementModal .ms-sub { color: #eafffc; font-size: .78rem; line-height: 1.5; }
                #gaugeMeasurementModal .ms-close { flex: 0 0 38px; width: 38px; height: 38px; color: #fff; background: rgba(255,255,255,.14); border-color: rgba(255,255,255,.28); }
                #gaugeMeasurementModal .ms-close:hover { background: #fff; border-color: #fff; color: #087f79; }
                #gaugeMeasurementModal .ms-body { padding: 18px 22px; gap: 12px; }
                #gaugeMeasurementModal .ms-canvas-card { min-height: 270px; padding: 12px 18px 22px; background: linear-gradient(145deg,#f3fbfa,#e7f5f3); border-color: #c7e3e0; box-shadow: inset 0 1px 5px rgba(22,91,88,.06); }
                #gaugeMeasurementModal .ms-canvas-card svg { width: min(100%, 820px); max-height: 270px; filter: drop-shadow(0 5px 9px rgba(20,42,61,.18)); }
                #gaugeMeasurementModal .ms-drag-hint { bottom: 10px; left: 18px; color: #557573; font-size: .74rem; }
                #gaugeMeasurementModal .ms-drag-hint strong { color: #087f79; }
                #gaugeMeasurementModal .ms-range-badge { top: 12px; left: 16px; color: #236b67; background: #e7f7f4; border-color: #c6e7e2; border-radius: 999px; padding: 5px 11px; }
                #gaugeMeasurementModal .ms-step-controls { justify-content: center; gap: 9px; padding: 10px 14px; background: #f0f8f7; border-color: #d1e8e5; border-radius: 12px; }
                #gaugeMeasurementModal .ms-slider { accent-color: #0b9f96; background: #c4d9d7; }
                #gaugeMeasurementModal .ms-btn-sm { min-height: 34px; padding: 6px 12px; background: #fff; border-color: #c4dfdc; color: #245b58; border-radius: 8px; }
                #gaugeMeasurementModal .ms-btn-sm:hover { background: #e1f4f1; border-color: #0b9f96; color: #075e59; }
                #gaugeMeasurementModal .ms-info-row { grid-template-columns: minmax(150px,.85fr) minmax(250px,1.45fr) minmax(260px,2fr); gap: 10px; }
                #gaugeMeasurementModal .ms-readout { background: linear-gradient(145deg,#f1fffc,#e6f8f5); border: 1.5px solid #72c7bd; padding: 14px 12px; box-shadow: none; }
                #gaugeMeasurementModal .ms-readout-lbl { color: #397f7b; font-size: .68rem; }
                #gaugeMeasurementModal .ms-readout-val { color: #087f79; font-size: clamp(1.65rem,2.5vw,2.05rem); }
                #gaugeMeasurementModal .ms-reading-cells { gap: 8px; }
                #gaugeMeasurementModal .ms-rcell { min-width: 0; padding: 12px 9px; background: #fff; border-color: #d5e8e5; }
                #gaugeMeasurementModal .ms-rcell-msr .ms-rcell-abbr, #gaugeMeasurementModal .ms-rcell-csr .ms-rcell-abbr, #gaugeMeasurementModal .ms-rcell-lc .ms-rcell-abbr { color: #397f7b; }
                #gaugeMeasurementModal .ms-rcell-val { color: #194e4b; font-size: clamp(1.2rem,1.8vw,1.45rem); }
                #gaugeMeasurementModal .ms-rcell-unit, #gaugeMeasurementModal .ms-rcell-name { color: #637e7c; }
                #gaugeMeasurementModal .ms-formula-box { background: #f7fbfb; border-color: #d5e8e5; padding: 13px 15px; }
                #gaugeMeasurementModal .ms-formula-title { color: #087f79; }
                #gaugeMeasurementModal .ms-formula-legend { color: #5e7775; border-bottom-color: #d5e8e5; }
                #gaugeMeasurementModal .ms-formula-step { color: #466765; }
                #gaugeMeasurementModal .ms-formula-result { color: #087f79; }
                #gaugeMeasurementModal .ms-footer { padding: 14px 22px; gap: 10px 12px; background: #f0f8f7; border-top-color: #d1e8e5; }
                #gaugeMeasurementModal .ms-footer-label { color: #245b58; }
                #gaugeMeasurementModal .ms-footer-input { width: 118px; color: #087f79; background: #fff; border-color: #9bcfc9; font-size: 1rem; }
                #gaugeMeasurementModal .ms-footer-input:focus { border-color: #079b91; box-shadow: 0 0 0 3px rgba(7,155,145,.12); }
                #gaugeMeasurementModal .ms-btn { min-height: 42px; padding: 10px 18px; border-radius: 9px; }
                #gaugeMeasurementModal .ms-btn-record { background: linear-gradient(120deg,#0aaea5,#23877f); }
                #gaugeMeasurementModal .ms-btn-close { background: #fff; border-color: #c7ddda; color: #315e5b; }
                #gaugeMeasurementModal .ms-btn-close:hover { background: #e4f3f1; color: #174746; border-color: #9bcfc9; }
                @media (max-width: 900px) {
                    #gaugeMeasurementModal .ms-info-row { grid-template-columns: 1fr; }
                    #gaugeMeasurementModal .ms-readout { min-height: 112px; }
                    #gaugeMeasurementModal .ms-reading-cells { flex-direction: row; }
                    #gaugeMeasurementModal .ms-canvas-card { min-height: 230px; }
                }
                @media (max-width: 560px) {
                    #gaugeMeasurementModal { padding: 8px; }
                    #gaugeMeasurementModal .ms-dialog { width: 100%; max-height: 96vh; border-radius: 12px; }
                    #gaugeMeasurementModal .ms-header { padding: 12px 14px; }
                    #gaugeMeasurementModal .ms-body { padding: 12px; }
                    #gaugeMeasurementModal .ms-canvas-card { min-height: 190px; padding: 10px 6px 24px; }
                    #gaugeMeasurementModal .ms-canvas-card svg { max-height: 190px; }
                    #gaugeMeasurementModal .ms-step-controls { justify-content: center; }
                    #gaugeMeasurementModal .ms-slider { flex-basis: 100%; }
                    #gaugeMeasurementModal .ms-footer { padding: 12px; }
                    #gaugeMeasurementModal .ms-spacer { display: none; }
                    #gaugeMeasurementModal .ms-btn { flex: 1; }
                }
            </style>
            <div class="ms-dialog" role="dialog" aria-modal="true" aria-labelledby="msDialogTitle">
                <header class="ms-header">
                    <div>
                        <h2 class="ms-header-title" id="msDialogTitle">Micrometer Screw Gauge Simulator</h2>
                        <div class="ms-sub">Outside Micrometer &bull; Range: <strong>0.01 &ndash; 1.00 mm</strong> &bull; LC: <strong>0.01 mm</strong> &bull; Sample: <strong id="gaugeMaterialName">Plastic</strong></div>
                    </div>
                    <button id="closeGaugeModal" class="ms-close" type="button" aria-label="Close">&times;</button>
                </header>
                <div class="ms-body">
                    <div class="ms-canvas-card">
                        <span class="ms-range-badge">0 &ndash; 15 mm &bull; 0.5 mm &times; 50</span>
                        <svg id="msGaugeSvg" viewBox="0 0 760 300" role="img" aria-label="Micrometer Screw Gauge">
                            <defs>
                                <linearGradient id="msSteel" x1="0%" y1="0%" x2="0%" y2="100%">
                                    <stop offset="0%" stop-color="#ffffff"/>
                                    <stop offset="25%" stop-color="#d4dbe6"/>
                                    <stop offset="55%" stop-color="#8a99ad"/>
                                    <stop offset="85%" stop-color="#b8c4d4"/>
                                    <stop offset="100%" stop-color="#556477"/>
                                </linearGradient>
                                <linearGradient id="msFrame" x1="0%" y1="0%" x2="100%" y2="100%">
                                    <stop offset="0%" stop-color="#2a3b53"/>
                                    <stop offset="30%" stop-color="#1a2536"/>
                                    <stop offset="70%" stop-color="#0f1724"/>
                                    <stop offset="100%" stop-color="#090e17"/>
                                </linearGradient>
                                <linearGradient id="msThimble" x1="0%" y1="0%" x2="0%" y2="100%">
                                    <stop offset="0%" stop-color="#f8fafc"/>
                                    <stop offset="35%" stop-color="#cbd5e1"/>
                                    <stop offset="65%" stop-color="#94a3b8"/>
                                    <stop offset="100%" stop-color="#475569"/>
                                </linearGradient>
                                <pattern id="msKnurlPattern" width="6" height="6" patternUnits="userSpaceOnUse">
                                    <path d="M0 0 L6 6 M6 0 L0 6" stroke="#334155" stroke-width="1.1"/>
                                </pattern>
                            </defs>
                            <path d="M 125 70 C 48 70, 42 135, 42 180 C 42 260, 110 282, 195 282 C 270 282, 332 245, 332 175 L 332 120 L 282 120 L 282 175 C 282 225, 230 245, 192 245 C 132 245, 92 225, 92 175 C 92 135, 92 110, 125 110 Z" fill="url(#msFrame)" stroke="#1e2d42" stroke-width="3.5"/>
                            <path d="M 125 76 C 55 76, 50 135, 50 178 C 50 252, 115 274, 192 274 C 260 274, 322 240, 322 175" fill="none" stroke="#4f8ef7" stroke-width="2.5" opacity="0.35"/>
                            <rect x="135" y="215" width="110" height="26" rx="4" fill="#0b111a" stroke="#2a3b53" stroke-width="1"/>
                            <text x="190" y="228" fill="#4fc3f7" font-size="10" font-weight="700" text-anchor="middle" font-family="'Segoe UI', sans-serif">0 &ndash; 15 mm</text>
                            <text x="190" y="238" fill="#6b7a99" font-size="7.5" text-anchor="middle" font-family="'Segoe UI', sans-serif">0.01 mm</text>
                            <rect x="92" y="99" width="30" height="32" rx="2" fill="url(#msSteel)" stroke="#475569" stroke-width="1.5"/>
                            <rect x="122" y="101" width="5" height="28" rx="1" fill="#cbd5e1" stroke="#334155" stroke-width="1"/>
                            <g id="msDielectricSheet">
                                <rect id="msSheetRect" x="127" y="90" width="0" height="50" rx="3" fill="#38bdf8" fill-opacity="0.9" stroke="#0284c7" stroke-width="1.8"/>
                                <text id="msSheetLabel" x="127" y="84" fill="#38bdf8" font-size="9.5" font-weight="700" text-anchor="middle">Sheet</text>
                            </g>
                            <g id="msMovableSpindle">
                                <rect id="msSpindleRect" x="127" y="101" width="158" height="28" rx="2" fill="url(#msSteel)" stroke="#475569" stroke-width="1.5"/>
                                <line id="msSpindleTip" x1="127" y1="101" x2="127" y2="129" stroke="#1e293b" stroke-width="2"/>
                            </g>
                            <rect x="282" y="92" width="145" height="46" rx="2" fill="url(#msSteel)" stroke="#475569" stroke-width="1.8"/>
                            <line x1="282" y1="115" x2="427" y2="115" stroke="#0f172a" stroke-width="1.8"/>
                            <g id="msMainScaleGroup"></g>
                            <g id="msThimbleAssembly" cursor="ew-resize">
                                <polygon points="415,86 435,91 435,139 415,144" fill="url(#msThimble)" stroke="#334155" stroke-width="1.5"/>
                                <g id="msCircularScaleGroup"></g>
                                <rect x="435" y="90" width="130" height="50" rx="2" fill="#1e293b" stroke="#334155" stroke-width="1.5"/>
                                <rect x="438" y="92" width="124" height="46" rx="2" fill="url(#msKnurlPattern)" opacity="0.95"/>
                                <line x1="480" y1="90" x2="480" y2="140" stroke="#0f172a" stroke-width="2"/>
                                <line x1="525" y1="90" x2="525" y2="140" stroke="#0f172a" stroke-width="2"/>
                                <rect x="565" y="103" width="15" height="24" rx="1" fill="url(#msSteel)" stroke="#334155" stroke-width="1.5"/>
                                <rect x="580" y="97" width="50" height="36" rx="4" fill="#111827" stroke="#1e293b" stroke-width="1.8"/>
                                <rect x="582" y="99" width="46" height="32" rx="3" fill="url(#msKnurlPattern)" opacity="0.95"/>
                                <circle cx="623" cy="115" r="3.5" fill="#64748b"/>
                            </g>
                        </svg>
                        <div class="ms-drag-hint">&larr; Drag <strong>thimble</strong> to adjust &rarr; &nbsp;|&nbsp; Allowed: 0.01–1.00 mm (d = 1.00 mm)</div>
                    </div>
                    <div class="ms-step-controls">
                        <input type="range" id="msInteractiveSlider" class="ms-slider" min="0.01" max="1.00" step="0.01" value="1.00">
                        <button type="button" class="ms-btn-sm" id="msStepDown10">-0.10 mm</button>
                        <button type="button" class="ms-btn-sm" id="msStepDown1">-0.01 mm</button>
                        <button type="button" class="ms-btn-sm" id="msStepUp1">+0.01 mm</button>
                        <button type="button" class="ms-btn-sm" id="msStepUp10">+0.10 mm</button>
                        <button type="button" class="ms-btn-sm" id="msResetZero" style="color:#4fc3f7;">1.00 mm</button>
                    </div>
                    <div class="ms-info-row">
                        <div class="ms-readout">
                            <div class="ms-readout-lbl">Measurement</div>
                            <div class="ms-readout-val" id="msReadoutDisplay">1.00</div>
                            <div class="ms-readout-unit">mm</div>
                        </div>
                        <div class="ms-reading-cells">
                            <div class="ms-rcell ms-rcell-msr">
                                <div class="ms-rcell-abbr">MSR</div>
                                <div class="ms-rcell-val" id="msrValDisplay">1.00</div>
                                <div class="ms-rcell-unit">mm</div>
                                <div class="ms-rcell-name">Main Scale Reading</div>
                            </div>
                            <div class="ms-rcell ms-rcell-csr">
                                <div class="ms-rcell-abbr">CSR</div>
                                <div class="ms-rcell-val" id="csrValDisplay">0</div>
                                <div class="ms-rcell-unit">div</div>
                                <div class="ms-rcell-name">Circular Scale Reading</div>
                            </div>
                            <div class="ms-rcell ms-rcell-lc">
                                <div class="ms-rcell-abbr">LC</div>
                                <div class="ms-rcell-val">0.01</div>
                                <div class="ms-rcell-unit">mm</div>
                                <div class="ms-rcell-name">Least Count</div>
                            </div>
                        </div>
                        <div class="ms-formula-box">
                            <div class="ms-formula-title">TR = MSR + (CSR &times; LC)</div>
                            <div class="ms-formula-legend"><span class="ms-leg-msr">MSR</span>: Main Scale &nbsp;&bull;&nbsp; <span class="ms-leg-csr">CSR</span>: Circular Scale &nbsp;&bull;&nbsp; <span class="ms-leg-lc">LC</span>: 0.01 mm</div>
                            <div class="ms-formula-step" id="msFormulaStep">= <span id="fMSR">1.00</span> + (<span id="fCSR">0</span> &times; 0.01)</div>
                            <div class="ms-formula-result" id="msFormulaResult">= 1.00 mm</div>
                        </div>
                    </div>
                </div>
                <footer class="ms-footer">
                    <span class="ms-footer-label">Recorded Thickness:</span>
                    <input type="number" id="gaugeMeasuredThickness" class="ms-footer-input" min="0.01" max="1.00" step="0.01" value="1.00">
                    <span style="font-size:0.85rem;font-weight:600;color:#6b7a99;">mm</span>
                    <span class="ms-spacer"></span>
                    <button type="button" id="confirmGaugeMeasurement" class="ms-btn ms-btn-record">&check; Record Thickness</button>
                    <button type="button" id="cancelGaugeMeasurement" class="ms-btn ms-btn-close">Close</button>
                </footer>
            </div>
        `;
        document.body.appendChild(modal);
        bindGaugeModalEvents(modal);
        renderGaugeScales();
        updateGaugeGraphics(gaugeTotalThicknessMM);
    }
    function bindGaugeModalEvents(modal) {
        const getEl = id => modal.querySelector("#" + id);
        getEl("closeGaugeModal").addEventListener("click", closeGaugeModal);
        getEl("cancelGaugeMeasurement").addEventListener("click", closeGaugeModal);
        modal.addEventListener("click", event => { if (event.target === modal) closeGaugeModal(); });
        modal._escapeHandler = event => { if (event.key === "Escape" && modal.style.display === "flex") { closeGaugeModal(); } };
        document.addEventListener("keydown", modal._escapeHandler);
        const slider = getEl("msInteractiveSlider");
        slider.addEventListener("input", () => { const val = parseFloat(slider.value); setGaugeThickness(val); });
        getEl("msStepDown10").addEventListener("click", () => setGaugeThickness(gaugeTotalThicknessMM - 0.10));
        getEl("msStepDown1").addEventListener("click", () => setGaugeThickness(gaugeTotalThicknessMM - 0.01));
        getEl("msStepUp1").addEventListener("click", () => setGaugeThickness(gaugeTotalThicknessMM + 0.01));
        getEl("msStepUp10").addEventListener("click", () => setGaugeThickness(gaugeTotalThicknessMM + 0.10));
        getEl("msResetZero").addEventListener("click", () => setGaugeThickness(MIN_DIELECTRIC_THICKNESS_MM));
        getEl("gaugeMeasuredThickness").addEventListener("change", () => {
            const val = parseFloat(getEl("gaugeMeasuredThickness").value);
            if (!isNaN(val) && val >= MIN_DIELECTRIC_THICKNESS_MM && val <= PLATE_GAP_MM) { setGaugeThickness(val); }
            else { showPopup("Dielectric sheet thickness must be between 0.01 mm and " + PLATE_GAP_MM.toFixed(2) + " mm."); setGaugeThickness(Math.max(MIN_DIELECTRIC_THICKNESS_MM, Math.min(PLATE_GAP_MM, isNaN(val) ? DEFAULT_DIELECTRIC_THICKNESS_MM : val))); }
        });
        getEl("confirmGaugeMeasurement").addEventListener("click", recordGaugeThickness);
        const thimbleAssembly = modal.querySelector("#msThimbleAssembly");
        thimbleAssembly.addEventListener("mousedown", onThimbleMouseDown);
        window.addEventListener("mousemove", onThimbleMouseMove);
        window.addEventListener("mouseup", onThimbleMouseUp);
        thimbleAssembly.addEventListener("touchstart", onThimbleTouchStart, { passive: false });
        window.addEventListener("touchmove", onThimbleTouchMove, { passive: false });
        window.addEventListener("touchend", onThimbleTouchEnd);
    }
    function onThimbleMouseDown(e) {
        isThimbleDragging = true;
        dragStartX = e.clientX;
        dragStartThickness = gaugeTotalThicknessMM;
        e.preventDefault();
    }
    function onThimbleMouseMove(e) {
        if (!isThimbleDragging) return;
        const dx = e.clientX - dragStartX;
        const deltaThickness = dx * 0.01;
        setGaugeThickness(dragStartThickness + deltaThickness);
    }
    function onThimbleMouseUp() { 
        isThimbleDragging = false; 
    }
    function onThimbleTouchStart(e) {
        if (e.touches.length === 1) {
            isThimbleDragging = true;
            dragStartX = e.touches[0].clientX;
            dragStartThickness = gaugeTotalThicknessMM;
            e.preventDefault();
        }
    }
    function onThimbleTouchMove(e) {
        if (!isThimbleDragging || e.touches.length !== 1) return;
        const dx = e.touches[0].clientX - dragStartX;
        const deltaThickness = dx * 0.01;
        setGaugeThickness(dragStartThickness + deltaThickness);
        e.preventDefault();
    }
    function onThimbleTouchEnd() { 
        isThimbleDragging = false; 
    }
    function setGaugeThickness(val) {
        let clamped = Math.round(val * 100) / 100;
        if (clamped < MIN_DIELECTRIC_THICKNESS_MM) clamped = MIN_DIELECTRIC_THICKNESS_MM;
        if (clamped > PLATE_GAP_MM) clamped = PLATE_GAP_MM;
        gaugeTotalThicknessMM = clamped;
        const modal = $("gaugeMeasurementModal");
        if (!modal) return;
        const slider = modal.querySelector("#msInteractiveSlider");
        if (slider) slider.value = gaugeTotalThicknessMM.toFixed(2);
        const msr = Math.floor(gaugeTotalThicknessMM * 2) / 2;
        const csr = Math.round((gaugeTotalThicknessMM - msr) * 100);
        const readoutDisplay = modal.querySelector("#msReadoutDisplay");
        const msrValDisplay = modal.querySelector("#msrValDisplay");
        const csrValDisplay = modal.querySelector("#csrValDisplay");
        const fMSR = modal.querySelector("#fMSR");
        const fCSR = modal.querySelector("#fCSR");
        const fResult = modal.querySelector("#msFormulaResult");
        const footerInput = modal.querySelector("#gaugeMeasuredThickness");
        if (readoutDisplay) readoutDisplay.textContent = gaugeTotalThicknessMM.toFixed(2);
        if (msrValDisplay) msrValDisplay.textContent = msr.toFixed(2);
        if (csrValDisplay) csrValDisplay.textContent = csr;
        if (fMSR) fMSR.textContent = msr.toFixed(2);
        if (fCSR) fCSR.textContent = csr;
        if (fResult) fResult.textContent = "= " + gaugeTotalThicknessMM.toFixed(2) + " mm";
        if (footerInput) footerInput.value = gaugeTotalThicknessMM.toFixed(2);
        updateGaugeGraphics(gaugeTotalThicknessMM);
    }
    function renderGaugeScales() {
        const modal = $("gaugeMeasurementModal");
        if (!modal) return;
        const mainGroup = modal.querySelector("#msMainScaleGroup");
        if (!mainGroup) return;
        mainGroup.innerHTML = "";
        const startX = 296;
        const stepPx = 7.0;
        for (let i = 0; i <= 15; i++) {
            const x = startX + i * stepPx;
            const tick = document.createElementNS("http://www.w3.org/2000/svg", "line");
            tick.setAttribute("x1", x);
            tick.setAttribute("y1", "115");
            tick.setAttribute("x2", x);
            tick.setAttribute("y2", i % 5 === 0 ? "101" : "106");
            tick.setAttribute("stroke", "#0f172a");
            tick.setAttribute("stroke-width", i % 5 === 0 ? "1.5" : "1.1");
            mainGroup.appendChild(tick);
            if (i % 5 === 0) {
                const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
                text.setAttribute("x", x);
                text.setAttribute("y", "98");
                text.setAttribute("font-size", "8.5");
                text.setAttribute("font-weight", "700");
                text.setAttribute("text-anchor", "middle");
                text.setAttribute("fill", "#0f172a");
                text.setAttribute("font-family", "'Segoe UI', monospace");
                text.textContent = i;
                mainGroup.appendChild(text);
            }
            if (i < 15) {
                const halfX = x + stepPx / 2;
                const halfTick = document.createElementNS("http://www.w3.org/2000/svg", "line");
                halfTick.setAttribute("x1", halfX);
                halfTick.setAttribute("y1", "115");
                halfTick.setAttribute("x2", halfX);
                halfTick.setAttribute("y2", "123");
                halfTick.setAttribute("stroke", "#0f172a");
                halfTick.setAttribute("stroke-width", "1.1");
                mainGroup.appendChild(halfTick);
            }
        }
    }
    function updateGaugeGraphics(thicknessMM) {
        const modal = $("gaugeMeasurementModal");
        if (!modal) return;
        const maxSheetW = 45;
        const sheetWidth = (Math.min(thicknessMM, PLATE_GAP_MM) / PLATE_GAP_MM) * maxSheetW;
        const sheetRect = modal.querySelector("#msSheetRect");
        const sheetLabel = modal.querySelector("#msSheetLabel");
        if (sheetRect) {
            sheetRect.setAttribute("width", sheetWidth.toFixed(1));
            sheetRect.setAttribute("display", thicknessMM <= 0.001 ? "none" : "block");
            if (currentMaterial === "Glass") {
                sheetRect.setAttribute("fill", "#67e8f9");
                sheetRect.setAttribute("stroke", "#0891b2");
            } else if (currentMaterial === "Paper") {
                sheetRect.setAttribute("fill", "#fef08a");
                sheetRect.setAttribute("stroke", "#ca8a04");
            } else {
                sheetRect.setAttribute("fill", "#38bdf8");
                sheetRect.setAttribute("stroke", "#0284c7");
            }
        }
        if (sheetLabel) {
            sheetLabel.setAttribute("x", (127 + Math.max(sheetWidth / 2, 10)).toFixed(1));
            sheetLabel.setAttribute("display", thicknessMM <= 0.001 ? "none" : "block");
            sheetLabel.textContent = currentMaterial || "Sheet";
        }
        const spindleLeftX = 127 + sheetWidth;
        const spindleRect = modal.querySelector("#msSpindleRect");
        const spindleTip = modal.querySelector("#msSpindleTip");
        if (spindleRect) {
            spindleRect.setAttribute("x", spindleLeftX.toFixed(1));
            const spindleW = Math.max(10, 282 - spindleLeftX + 5);
            spindleRect.setAttribute("width", spindleW.toFixed(1));
        }
        if (spindleTip) {
            spindleTip.setAttribute("x1", spindleLeftX.toFixed(1));
            spindleTip.setAttribute("x2", spindleLeftX.toFixed(1));
        }
        const thimbleXOffset = (Math.min(thicknessMM, PLATE_GAP_MM) / PLATE_GAP_MM) * 7.0;
        const thimbleAssembly = modal.querySelector("#msThimbleAssembly");
        if (thimbleAssembly) {
            thimbleAssembly.setAttribute("transform", `translate(${(-119 + thimbleXOffset).toFixed(1)}, 0)`);
        }
        const circularGroup = modal.querySelector("#msCircularScaleGroup");
        if (circularGroup) {
            circularGroup.innerHTML = "";
            const csr = Math.round((thicknessMM - Math.floor(thicknessMM * 2) / 2) * 100);
            const centerY = 115;
            for (let offset = -5; offset <= 5; offset++) {
                const markDiv = (csr + offset + 50) % 50;
                const markY = centerY - offset * 4.3;
                if (markY >= 90 && markY <= 140) {
                    const isMajor = markDiv % 5 === 0;
                    const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
                    line.setAttribute("x1", "415");
                    line.setAttribute("y1", markY.toFixed(1));
                    line.setAttribute("x2", isMajor ? "430" : "424");
                    line.setAttribute("y2", markY.toFixed(1));
                    line.setAttribute("stroke", isMajor ? "#0f172a" : "#334155");
                    line.setAttribute("stroke-width", isMajor ? "1.6" : "1.1");
                    circularGroup.appendChild(line);
                    if (isMajor) {
                        const txt = document.createElementNS("http://www.w3.org/2000/svg", "text");
                        txt.setAttribute("x", "432");
                        txt.setAttribute("y", (markY + 3.2).toFixed(1));
                        txt.setAttribute("font-size", "7.5");
                        txt.setAttribute("font-weight", "700");
                        txt.setAttribute("fill", "#0f172a");
                        txt.setAttribute("font-family", "'Segoe UI', monospace");
                        txt.textContent = markDiv;
                        circularGroup.appendChild(txt);
                    }
                }
            }
        }
    }
    function recordGaugeThickness() {
        if (!experimentStarted || !currentMaterial || !MATERIALS[currentMaterial]) {
            showPopup("Start the experiment and select a material first.");
            closeGaugeModal();
            return;
        }
        if (recordedTrials.length >= MAX_TRIALS) {
            showPopup("Maximum number of trials reached (" + MAX_TRIALS + ").");
            closeGaugeModal();
            return;
        }
        const modal = $("gaugeMeasurementModal");
        const input = modal.querySelector("#gaugeMeasuredThickness");
        const reading = parseFloat(input.value);
        if (isNaN(reading) || reading < MIN_DIELECTRIC_THICKNESS_MM || reading > PLATE_GAP_MM) {
            showPopup("Enter a thickness from 0.01 mm to 1.00 mm. It cannot exceed the fixed plate gap.");
            if (input) input.focus();
            return;
        }
        const roundedReading = Math.round(reading * 100) / 100;
        const duplicateThickness = recordedTrials.some(item =>
            item.material === currentMaterial &&
            Math.abs(Number(item.t) - roundedReading) < 0.005
        );
        if (duplicateThickness) {
            showPopup(currentMaterial + " with thickness " + roundedReading.toFixed(2) + " mm is already recorded. Please change the thickness and record a different value.");
            if (input) input.focus();
            return;
        }
        measuredThicknessMM = roundedReading;
        thicknessMeasured = true;
        if (thicknessBox) { thicknessBox.value = measuredThicknessMM.toFixed(2); }
        if (micrometerReadingText) { micrometerReadingText.textContent = measuredThicknessMM.toFixed(2) + " mm"; }
        if (screwGaugeOverlay) { screwGaugeOverlay.style.display = "none"; }
        measureThicknessBtn.disabled = true;
        insertBtn.disabled = false;
        calculateBtn.disabled = true;
        closeGaugeModal();
        showPopup(currentMaterial + " thickness recorded as " + measuredThicknessMM.toFixed(2) + " mm. You can now insert the sheet.");
    }
    function openGaugeModal() {
        if (!experimentStarted) {
            showPopup("Click Start Experiment first.");
            return;
        }
        if (!updateMaterialProps()) {
            showPopup("Please select a dielectric material first.");
            return;
        }
        if (recordedTrials.length >= MAX_TRIALS) {
            showPopup("Maximum number of trials (" + MAX_TRIALS + ") already completed.");
            return;
        }
        const modal = $("gaugeMeasurementModal");
        if (!modal) return;
        const nameLabel = modal.querySelector("#gaugeMaterialName");
        if (nameLabel) nameLabel.textContent = currentMaterial;
        setGaugeThickness(measuredThicknessMM || MIN_DIELECTRIC_THICKNESS_MM);
        modal.style.display = "flex";
    }
    function closeGaugeModal() {
        const modal = $("gaugeMeasurementModal");
        if (modal) { modal.style.display = "none"; }
    }
    function setVariablesEnabled(enabled) {
        const contents = document.querySelector(".variables .task-section--variables");
        if (!contents) return;
        contents.querySelectorAll("input, select, button, textarea").forEach(element => {
            if (element.id === "dielectricMaterialSelect") {
                element.disabled = false;
            } 
            else {
                element.disabled = !enabled;
            }
        });
        contents.style.opacity = "1";
        contents.style.pointerEvents = "auto";
    }
    function setInitialState() {
        experimentStarted = false;
        thicknessMeasured = false;
        dielectricInserted = false;
        isInserting = false;
        animProgress = 0;
        measuredThicknessMM = DEFAULT_DIELECTRIC_THICKNESS_MM;
        currentMaterial = "";
        currentK = 0;
        airCapacitance = 0;
        dielectricCapacitance = 0;
        recordedTrials = [];
        setVariablesEnabled(false);
        if (screwGaugeGroup) { screwGaugeGroup.visible = false; }
        if (screwGaugeOverlay) { screwGaugeOverlay.style.display = "none"; }
        if (materialSelect) {
            materialSelect.disabled = false;
            materialSelect.value = "";
        }
        if (areaBox) { areaBox.value = String(PLATE_AREA_CM2); }
        if (separationBox) { separationBox.value = PLATE_GAP_MM.toFixed(2); }
        if (cAirBox) cAirBox.value = "0.00";
        if (cPrimeBox) cPrimeBox.value = "0.00";
        if (thicknessBox) thicknessBox.value = "0.00";
        if (kBox) kBox.value = "0.00";
        if (digitalMeterText) { digitalMeterText.textContent = "0.00 pF"; }
        if (startBtn) startBtn.disabled = false;
        if (measureThicknessBtn) measureThicknessBtn.disabled = true;
        if (insertBtn) insertBtn.disabled = true;
        if (calculateBtn) calculateBtn.disabled = true;
        if (insertBtn) { insertBtn.textContent = "Insert Dielectric"; }
        if (dielectricMesh) {
            dielectricMesh.material.color.setHex(0xffffff);
            dielectricMesh.material.opacity = 0.35;
            dielectricMesh.material.transmission = 0.8;
            dielectricMesh.material.roughness = 0.2;
            dielectricMesh.material.needsUpdate = true;
        }
        setDielectricPosition(0);
        updateMeterTexture(0);
        updateTableAndSummary();
    }
    function bindDomEvents() {
        if (!materialSelect || !startBtn || !measureThicknessBtn || !insertBtn || !calculateBtn || !resetBtn) {
            console.error("One or more experiment controls are missing from the HTML.");
            return;
        }
        materialSelect.addEventListener("change", () => {
            const selected = materialSelect.value;
            if (!MATERIALS[selected]) {
                currentMaterial = "";
                currentK = 0;
                measureThicknessBtn.disabled = true;
                insertBtn.disabled = true;
                calculateBtn.disabled = true;
                return;
            }
            if (!experimentStarted) {
                updateMaterialProps();
                showPopup(selected + " selected. Click Start Experiment to begin.");
                return;
            }
            updateMaterialProps();
            thicknessMeasured = false;
            measuredThicknessMM = DEFAULT_DIELECTRIC_THICKNESS_MM;
            dielectricInserted = false;
            isInserting = false;
            animProgress = 0;
            dielectricCapacitance = 0;
            setDielectricPosition(0);
            if (thicknessBox) thicknessBox.value = "0.00";
            if (cPrimeBox) cPrimeBox.value = "0.00";
            if (kBox) kBox.value = "0.00";
            if (digitalMeterText) { digitalMeterText.textContent = airCapacitance.toFixed(2) + " pF"; }
            updateMeterTexture(airCapacitance);
            measureThicknessBtn.disabled = false;
            insertBtn.disabled = true;
            calculateBtn.disabled = true;
            showPopup(selected + " selected. Click Measure Thickness to continue.");
        });
        startBtn.addEventListener("click", () => {
            if (!updateMaterialProps()) {
                showPopup("Please select Plastic, Glass or Paper first.");
                return;
            }
            experimentStarted = true;
            thicknessMeasured = false;
            measuredThicknessMM = DEFAULT_DIELECTRIC_THICKNESS_MM;
            dielectricInserted = false;
            isInserting = false;
            animProgress = 0;
            airCapacitance = BASE_AIR_CAPACITANCE;
            dielectricCapacitance = 0;
            if (cAirBox) cAirBox.value = airCapacitance.toFixed(2);
            if (cPrimeBox) cPrimeBox.value = "0.00";
            if (thicknessBox) thicknessBox.value = "0.00";
            if (kBox) kBox.value = "0.00";
            if (digitalMeterText) { digitalMeterText.textContent = airCapacitance.toFixed(2) + " pF"; }
            updateMeterTexture(airCapacitance);
            setVariablesEnabled(true);
            materialSelect.disabled = false;
            startBtn.disabled = true;
            measureThicknessBtn.disabled = false;
            insertBtn.disabled = true;
            calculateBtn.disabled = true;
            showPopup("Plate separation d is kept constant at 1.00 mm. Measure the sheet thickness t; it must satisfy 0.01 mm ≤ t ≤ d. For t < d, the air gap is included in the capacitance calculation.");
        });
        measureThicknessBtn.addEventListener("click", () => {
            if (!experimentStarted) {
                showPopup("Click Start Experiment first.");
                return;
            }
            if (!updateMaterialProps()) {
                showPopup("Select a dielectric material first.");
                return;
            }
            if (thicknessMeasured) {
                showPopup("Thickness has already been recorded for this trial.");
                return;
            }
            openGaugeModal();
        });
        insertBtn.addEventListener("click", () => {
            if (!experimentStarted) {
                showPopup("Click Start Experiment first.");
                return;
            }
            if (!updateMaterialProps()) {
                showPopup("Select a dielectric material first.");
                return;
            }
            if (!thicknessMeasured) {
                showPopup("Measure the dielectric thickness first.");
                return;
            }
            if (isInserting || dielectricInserted) return;
            animProgress = 0;
            isInserting = true;
            insertBtn.disabled = true;
            calculateBtn.disabled = true;
            showPopup("Inserting the " + currentMaterial + " sheet between the plates.");
        });
        calculateBtn.addEventListener("click", () => {
            if (!dielectricInserted || !airCapacitance) {
                showPopup("Insert the dielectric sheet first.");
                return;
            }
            if (recordedTrials.length >= MAX_TRIALS) {
                showPopup("Maximum number of trials (" + MAX_TRIALS + ") recorded.");
                return;
            }
            if (!currentMaterial) {
                showPopup("Select a material before recording a reading.");
                return;
            }
            const ratio = dielectricCapacitance / airCapacitance;
            const t = measuredThicknessMM * 1e-3;
            const d = PLATE_GAP_M;
            const computedK = t >= d - 1e-9 ? ratio : t / ((d / ratio) - d + t);
            if (kBox) { kBox.value = computedK.toFixed(2); }
            recordedTrials.push({
                trial: recordedTrials.length + 1,
                material: currentMaterial,
                area: PLATE_AREA_CM2,
                c: airCapacitance.toFixed(2),
                cPrime: dielectricCapacitance.toFixed(2),
                t: measuredThicknessMM.toFixed(2),
                k: computedK.toFixed(2)
            });
            updateTableAndSummary();
            calculateBtn.disabled = true;
            insertBtn.disabled = true;
            if (recordedTrials.length < MAX_TRIALS) {
                materialSelect.disabled = false;
                measureThicknessBtn.disabled = false;
                thicknessMeasured = false;
                dielectricInserted = false;
                animProgress = 0;
                setDielectricPosition(0);
                if (thicknessBox) thicknessBox.value = "0.00";
                if (cPrimeBox) cPrimeBox.value = "0.00";
                if (kBox) kBox.value = "0.00";
                if (digitalMeterText) { digitalMeterText.textContent = airCapacitance.toFixed(2) + " pF"; }
                updateMeterTexture(airCapacitance);
                showPopup("Trial " + recordedTrials.length + " recorded (" + currentMaterial + ", t = " + measuredThicknessMM.toFixed(2) + " mm). Select a material and use a new thickness for Trial " + (recordedTrials.length + 1) + ".");
            } else {
                materialSelect.disabled = true;
                measureThicknessBtn.disabled = true;
                insertBtn.disabled = true;
                calculateBtn.disabled = true;
                showPopup("All " + MAX_TRIALS + " trials completed! Click Reset to restart.");
            }
        });
        resetBtn.addEventListener("click", () => {
            closeGaugeModal();
            setInitialState();
            showPopup("Simulation reset.");
        });
    }
    function updateTableAndSummary() {
        if (!tableBody) return;
        const rows = tableBody.querySelectorAll("tr");
        rows.forEach((row, index) => {
            const trialNumber = index + 1;
            const item = recordedTrials.find(reading => reading.trial === trialNumber);
            if (item) {
                row.innerHTML = `<td><strong>${item.trial}</strong></td><td>${item.material}</td><td>${item.area}</td><td>${item.c}</td><td>${item.cPrime}</td><td>${item.t}</td><td><strong>${item.k}</strong></td>`;
            } else {
                row.innerHTML = `<td>${trialNumber}</td><td></td><td></td><td></td><td></td><td></td><td></td>`;
            }
        });
        if (recordedTrials.length === 0) {
            if (meanD) meanD.textContent = "______ pF";
            if (meanCPrime) meanCPrime.textContent = "______ pF";
            if (meanThickness) meanThickness.textContent = "______ mm";
            if (tableMeanFigure) tableMeanFigure.textContent = "______";
            return;
        }
        const count = recordedTrials.length;
        const averageC = recordedTrials.reduce((sum, item) => sum + Number(item.c), 0) / count;
        const averageCPrime = recordedTrials.reduce((sum, item) => sum + Number(item.cPrime), 0) / count;
        const averageThickness = recordedTrials.reduce((sum, item) => sum + Number(item.t), 0) / count;
        const averageK = recordedTrials.reduce((sum, item) => sum + Number(item.k), 0) / count;
        if (meanD) meanD.textContent = averageC.toFixed(2) + " pF";
        if (meanCPrime) meanCPrime.textContent = averageCPrime.toFixed(2) + " pF";
        if (meanThickness) meanThickness.textContent = averageThickness.toFixed(2) + " mm";
        if (tableMeanFigure) tableMeanFigure.textContent = averageK.toFixed(2);
    }
    function showPopup(message) {
        if (!popup) return;
        popup.textContent = message;
        popup.classList.add("show");
        if (popup._timer) { clearTimeout(popup._timer); }
        popup._timer = setTimeout(() => { popup.classList.remove("show"); }, 3000);
    }
    function onWindowResize() {
        if (!container || !renderer || !camera) return;
        const width = Math.max(container.clientWidth, 1);
        const height = Math.max(container.clientHeight, 1);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        renderer.setSize(width, height, false);
    }
    function animate() {
        requestAnimationFrame(animate);
        if (isInserting) {
            animProgress += 0.02;
            if (animProgress >= 1) {
                animProgress = 1;
                isInserting = false;
                dielectricInserted = true;
                const t = Math.min(measuredThicknessMM, PLATE_GAP_MM) * 1e-3;
                const d = PLATE_GAP_M;
                const effectiveGap = (d - t) + (t / currentK);
                dielectricCapacitance = BASE_AIR_CAPACITANCE * (d / effectiveGap);
                if (cPrimeBox) { cPrimeBox.value = dielectricCapacitance.toFixed(2); }
                if (digitalMeterText) { digitalMeterText.textContent = dielectricCapacitance.toFixed(2) + " pF"; }
                updateMeterTexture(dielectricCapacitance);
                calculateBtn.disabled = false;
                insertBtn.disabled = true;
                showPopup(currentMaterial + " inserted. C′ = " + dielectricCapacitance.toFixed(2) + " pF. Click Calculate K.");
            }
            setDielectricPosition(animProgress);
        }
        if (controls) controls.update();
        if (renderer && scene && camera) { renderer.render(scene, camera); }
    }
})();