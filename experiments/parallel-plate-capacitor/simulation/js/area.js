"use strict";
(function () {    
    const EPSILON_0 = 8.8541878128e-12;
    const PLATE_GAP_MM = 1.00;
    const PLATE_GAP_M = PLATE_GAP_MM / 1000;
    const MAX_READINGS = 5;
    let scene;
    let camera;
    let renderer;
    let controls;
    let container;
    let canvas;
    let fixedPlate;
    let movablePlate;
    let redWireMesh;
    let blackWireMesh;
    let meterDisplayCtx;
    let meterTexture;
    let interactiveObjects = [];
    let raycaster;
    let pointer;
    let dragPlane;
    let planeIntersect;
    let dragOffset;
    let isDragging = false;
    let experimentStarted = false;
    let currentArea = 20;
    let currentCapacitance = 0;
    let readings = [];
    let plottedPoints = [];
    let activeHoverPoint = null;
    let initialized = false;
    const PLATE_LENGTH = 3.6;
    const PLATE_WIDTH = 2.8;
    const FIXED_X = -2.2;
    const FIXED_Y = 1.30;
    const MOVABLE_Y = 1.65;
    const MIN_MOVABLE_X = FIXED_X;
    const MAX_MOVABLE_X = FIXED_X + PLATE_LENGTH * 0.9;
    const areaSlider = document.getElementById("rSlider");
    const areaInput = document.getElementById("rValueBox");
    const capacitanceBox = document.getElementById("XValueBox");
    const digitalMeterText =document.getElementById("digitalCapacitance");
    const startBtn = document.getElementById("setupBtn");
    const observeBtn = document.getElementById("observeBtn");
    const calculateBtn = document.getElementById("calculateBtn");
    const resetBtn = document.getElementById("resetBtn");
    const tableBody = document.getElementById("tableBody");
    const popup = document.getElementById("popup");
    const graphCanvas = document.getElementById("graphCanvas");
    const graphPlaceholder = document.getElementById("graphPlaceholder");
    const graphTooltip = document.getElementById("graphTooltip");
    const componentTooltip = document.getElementById("componentTooltip");
    window.initExperiment = function () {
        if (initialized) return;
        container = document.getElementById("simulationCanvasContainer");
        canvas = document.getElementById("simscreen");
        if (!canvas || !container || !window.THREE) return;
        initialized = true;
        setVariablesEnabled(false);
        if (capacitanceBox) {
            capacitanceBox.setAttribute("step", "any");
            capacitanceBox.setCustomValidity("");
            capacitanceBox.addEventListener("invalid", function (event) {
                event.preventDefault();
            });
        }
        if (startBtn) startBtn.disabled = false;
        if (observeBtn) observeBtn.disabled = true;
        if (calculateBtn) calculateBtn.disabled = true;
        raycaster = new THREE.Raycaster();
        pointer = new THREE.Vector2();
        dragPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1),0);
        planeIntersect = new THREE.Vector3();
        dragOffset = new THREE.Vector3();
        initThreeScene();
        bindDomEvents();
        updateSimulationArea(currentArea);
        updateTableUI();
        animate();
    };
    function setVariablesEnabled(enabled) {
        if (areaSlider) {
            areaSlider.disabled = !enabled;
        }
        if (areaInput) {
            areaInput.disabled = !enabled;
        }
        if (capacitanceBox) {
            capacitanceBox.disabled = true;
        }
        const variablesPanel = document.querySelector(".variables");
        if (variablesPanel) {
            variablesPanel.style.opacity = "1";
            variablesPanel.setAttribute("aria-disabled",String(!enabled));
        }
    }
    function initThreeScene() {
        scene = new THREE.Scene();
        scene.background = new THREE.Color(0xf0f3f6);
        camera = new THREE.PerspectiveCamera( 38, container.clientWidth / container.clientHeight, 0.1, 100);
        camera.position.set(2, 7, 11.5);
        renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true});
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(container.clientWidth,container.clientHeight,false);
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        controls = new THREE.OrbitControls(camera,renderer.domElement);
        controls.enableDamping = true;
        controls.dampingFactor = 0.06;
        controls.minDistance = 6;
        controls.maxDistance = 22;
        controls.maxPolarAngle = Math.PI / 2.05;
        controls.target.set(0.2, 1.3, 0);
        scene.add(new THREE.AmbientLight(0xffffff, 0.7));
        const directionalLight = new THREE.DirectionalLight( 0xffffff, 0.85);
        directionalLight.position.set(6, 14, 8);
        directionalLight.castShadow = true;
        directionalLight.shadow.mapSize.width = 1024;
        directionalLight.shadow.mapSize.height = 1024;
        scene.add(directionalLight);
        const fillLight = new THREE.DirectionalLight(0xb0d4e3,0.35);
        fillLight.position.set(-8, 5, -5);
        scene.add(fillLight);
        buildLaboratoryEnvironment();
        buildCapacitorApparatus();
        buildCapacitanceMeter();
        buildConnectingWires();
        window.addEventListener("resize", onWindowResize);
        setupPointerDragInteraction();
    }
    function tagInteractive(object, label) {
        object.userData = object.userData || {};
        object.userData.label = label;
        interactiveObjects.push(object);
    }
    function buildLaboratoryEnvironment() {
        const table = new THREE.Mesh(
            new THREE.BoxGeometry(18, 0.4, 11),
            new THREE.MeshStandardMaterial({color: 0x334155,roughness: 0.7,metalness: 0.1})
        );
        table.position.y = -0.2;
        table.receiveShadow = true;
        scene.add(table);
        const trim = new THREE.Mesh(
            new THREE.BoxGeometry(18, 0.2, 0.1),
            new THREE.MeshStandardMaterial({color: 0x0f172a,roughness: 0.5})
        );
        trim.position.set(0, -0.1, 5.55);
        scene.add(trim);
    }
    function buildCapacitorApparatus() {
        const apparatus = new THREE.Group();
        apparatus.name = "Parallel Plate Capacitor Apparatus";
        const BASE_WIDTH = 7.8;
        const BASE_HEIGHT = 0.25;
        const BASE_DEPTH = 4.0;
        const BASE_X = -1.4;
        const BASE_TOP_Y = BASE_HEIGHT;
        const PLATE_THICKNESS = 0.1;
        const FIXED_PLATE_BOTTOM = FIXED_Y - PLATE_THICKNESS / 2;
        const RAIL_LENGTH = 6.4;
        const RAIL_HEIGHT = 0.12;
        const RAIL_WIDTH = 0.14;
        const RAIL_CENTER_X = -0.7;
        const RAIL_Z_POSITIONS = [-1.55, 1.55];
        const RAIL_CENTER_Y = BASE_TOP_Y + 1.40 + RAIL_HEIGHT / 2;
        const RAIL_BOTTOM_Y = RAIL_CENTER_Y - RAIL_HEIGHT / 2;
        const SUPPORT_HEIGHT = RAIL_BOTTOM_Y - BASE_TOP_Y;
        const SUPPORT_CENTER_Y = BASE_TOP_Y + SUPPORT_HEIGHT / 2;
        const baseMaterial = new THREE.MeshStandardMaterial({color: 0x475569,metalness: 0.3,roughness: 0.5});
        const railMaterial = new THREE.MeshStandardMaterial({color: 0x94a3b8,metalness: 0.7,roughness: 0.3});
        const supportMaterial = new THREE.MeshStandardMaterial({color: 0x334155,metalness: 0.5,roughness: 0.35});
        const plateMaterial = new THREE.MeshStandardMaterial({color: 0xd8e1e8,metalness: 0.85,roughness: 0.18});
        const standMaterial = new THREE.MeshStandardMaterial({color: 0xf59e0b,roughness: 0.25,metalness: 0.1});
        const base = new THREE.Mesh(new THREE.BoxGeometry(BASE_WIDTH,BASE_HEIGHT,BASE_DEPTH),baseMaterial);
        base.position.set(BASE_X,BASE_HEIGHT / 2,0);
        base.castShadow = true;
        base.receiveShadow = true;
        tagInteractive(base, "Apparatus Mounting Base Plate");
        apparatus.add(base);
        const standHeight = FIXED_PLATE_BOTTOM - BASE_TOP_Y;
        const standCenterY = (BASE_TOP_Y + FIXED_PLATE_BOTTOM) / 2;
        const standGeometry = new THREE.CylinderGeometry(0.14,0.16,standHeight,24);
        const standPositions = [
            [-3.6, -1.2],
            [-3.6, 1.2],
            [-0.8, -1.2],
            [-0.8, 1.2]
        ];
        standPositions.forEach(function (position) {
            const stand = new THREE.Mesh(standGeometry, standMaterial);
            stand.position.set( position[0], standCenterY, position[1]);
            stand.castShadow = true;
            stand.receiveShadow = true;
            tagInteractive(stand, "Insulating Support Stand");
            apparatus.add(stand);
        });
        const supportGeometry = new THREE.BoxGeometry( 0.18, SUPPORT_HEIGHT, 0.18);
        const railSupportPositions = [
            [-3.8, -1.55],
            [-3.8, 1.55],
            [2.4, -1.55],
            [2.4, 1.55]
        ];
        railSupportPositions.forEach(function (position) {
            const support = new THREE.Mesh(supportGeometry,supportMaterial);
            support.position.set(
                position[0],
                SUPPORT_CENTER_Y,
                position[1]
            );
            support.castShadow = true;
            support.receiveShadow = true;
            tagInteractive(support, "Sliding Guide Rail Support");
            apparatus.add(support);
        });
        const railGeometry = new THREE.BoxGeometry(
            RAIL_LENGTH,
            RAIL_HEIGHT,
            RAIL_WIDTH
        );
        RAIL_Z_POSITIONS.forEach(function (zPosition, index) {
            const rail = new THREE.Mesh(
                railGeometry,
                railMaterial
            );
            rail.position.set(
                RAIL_CENTER_X,
                RAIL_CENTER_Y,
                zPosition
            );
            rail.castShadow = true;
            rail.receiveShadow = true;
            tagInteractive(rail,index === 0 ? "Sliding Guide Rail - Rear" : "Sliding Guide Rail - Front");
            apparatus.add(rail);
        });
        fixedPlate = new THREE.Mesh(
            new THREE.BoxGeometry(
                PLATE_LENGTH,
                PLATE_THICKNESS,
                PLATE_WIDTH
            ),
            plateMaterial
        );
        fixedPlate.position.set(
            FIXED_X,
            FIXED_Y,
            0
        );
        fixedPlate.castShadow = true;
        fixedPlate.receiveShadow = true;
        tagInteractive(fixedPlate, "Fixed Capacitor Plate");
        apparatus.add(fixedPlate);
        const fixedTerminal = new THREE.Mesh(
            new THREE.CylinderGeometry(
                0.08,
                0.08,
                0.3,
                16
            ),
            new THREE.MeshStandardMaterial({
                color: 0x1e293b,
                metalness: 0.7,
                roughness: 0.3
            })
        );
        fixedTerminal.position.set( FIXED_X + 1.6, FIXED_Y + 0.15, 1);
        tagInteractive(fixedTerminal, "Fixed Plate Binding Post");
        apparatus.add(fixedTerminal);
        movablePlate = new THREE.Group();
        const movablePlateMesh = new THREE.Mesh(
            new THREE.BoxGeometry(
                PLATE_LENGTH,
                PLATE_THICKNESS,
                PLATE_WIDTH
            ),
            plateMaterial.clone()
        );
        movablePlateMesh.castShadow = true;
        movablePlateMesh.receiveShadow = true;
        tagInteractive(movablePlateMesh,"Movable Capacitor Plate - Drag to Adjust Area");
        movablePlate.add(movablePlateMesh);
        const knobGeometry = new THREE.CylinderGeometry(
            0.18,
            0.22,
            0.42,
            20
        );
        const knobMaterial = new THREE.MeshStandardMaterial({
            color: 0xf59e0b,
            roughness: 0.3,
            metalness: 0.1
        });
        [-1, 1].forEach(function (x) {
            const knob = new THREE.Mesh(knobGeometry,knobMaterial);
            knob.position.set(x, 0.26, 0);
            tagInteractive(knob, "Insulated Adjustment Knob");
            movablePlate.add(knob);
        });
        const movableTerminal = new THREE.Mesh(
            new THREE.CylinderGeometry(
                0.08,
                0.08,
                0.3,
                16
            ),
            new THREE.MeshStandardMaterial({
                color: 0xef4444,
                metalness: 0.5,
                roughness: 0.3
            })
        );
        movableTerminal.position.set(1.6, 0.2, 1);
        tagInteractive(movableTerminal,"Movable Plate Binding Post");
        movablePlate.add(movableTerminal);
        const collarGeometry = new THREE.BoxGeometry(
            0.38,
            0.18,
            0.22
        );
        const collarMaterial = new THREE.MeshStandardMaterial({
            color: 0x334155,
            metalness: 0.45,
            roughness: 0.35
        });
        RAIL_Z_POSITIONS.forEach(function (zPosition) {
            const collar = new THREE.Mesh(collarGeometry, collarMaterial);
            collar.position.set(0,0,zPosition);
            tagInteractive(collar, "Sliding Guide Collar");
            movablePlate.add(collar);
        });
        movablePlate.position.set( areaToMovableX(currentArea), MOVABLE_Y, 0);
        apparatus.add(movablePlate);
        scene.add(apparatus);
    }
    function buildCapacitanceMeter() {
        const meterGroup = new THREE.Group();
        meterGroup.position.set(4.8, 0.125, 0);
        const body = new THREE.Mesh(
            new THREE.BoxGeometry(2.4, 2, 2.6),
            new THREE.MeshStandardMaterial({
                color: 0xe2e8f0,
                roughness: 0.35,
                metalness: 0.15
            })
        );
        body.position.y = 1;
        body.castShadow = true;
        body.receiveShadow = true;
        tagInteractive( body,"Digital Capacitance Meter");
        meterGroup.add(body);
        const bezel = new THREE.Mesh(
            new THREE.BoxGeometry(2.2, 1.6, 0.1),
            new THREE.MeshStandardMaterial({
                color: 0x1e293b,
                roughness: 0.4
            })
        );
        bezel.position.set(0, 1.1, 1.31);
        tagInteractive(bezel, "Meter Front Panel");
        meterGroup.add(bezel);
        const meterCanvas = document.createElement("canvas");
        meterCanvas.width = 512;
        meterCanvas.height = 256;
        meterDisplayCtx = meterCanvas.getContext("2d");
        meterTexture = new THREE.CanvasTexture(meterCanvas);
        const screen = new THREE.Mesh(
            new THREE.PlaneGeometry(1.8, 0.85),
            new THREE.MeshBasicMaterial({ map: meterTexture})
        );
        screen.position.set(0, 1.35, 1.37);
        tagInteractive( screen, "Capacitance Display");
        meterGroup.add(screen);
        updateMeterTexture(0);
        const jackGeometry = new THREE.CylinderGeometry(
            0.1,
            0.1,
            0.25,
            16
        );
        jackGeometry.rotateX(Math.PI / 2);
        const redJack = new THREE.Mesh(
            jackGeometry,
            new THREE.MeshStandardMaterial({
                color: 0xef4444,
                metalness: 0.3
            })
        );
        redJack.position.set(-0.55, 0.55, 1.35);
        tagInteractive(redJack, "Positive Meter Input");
        meterGroup.add(redJack);
        const blackJack = new THREE.Mesh(
            jackGeometry,
            new THREE.MeshStandardMaterial({
                color: 0x0f172a,
                metalness: 0.5
            })
        );
        blackJack.position.set(0.55, 0.55, 1.35);
        tagInteractive(blackJack, "Negative Meter Input");
        meterGroup.add(blackJack);
        const plugGeometry = new THREE.CylinderGeometry(
            0.08,
            0.08,
            0.22,
            16
        );
        plugGeometry.rotateX(Math.PI / 2);
        const redPlug = new THREE.Mesh(
            plugGeometry,
            new THREE.MeshStandardMaterial({
                color: 0xb91c1c,
                roughness: 0.3
            })
        );
        redPlug.position.set(-0.55, 0.55, 1.52);
        meterGroup.add(redPlug);
        const blackPlug = new THREE.Mesh(
            plugGeometry,
            new THREE.MeshStandardMaterial({
                color: 0x111827,
                roughness: 0.3
            })
        );
        blackPlug.position.set(0.55, 0.55, 1.52);
        meterGroup.add(blackPlug);
        const switchBase = new THREE.Mesh(
            new THREE.BoxGeometry(0.2, 0.3, 0.1),
            new THREE.MeshStandardMaterial({ color: 0x64748b})
        );
        switchBase.position.set(-0.8, 1.65, 1.34);
        meterGroup.add(switchBase);
        const powerLed = new THREE.Mesh(
            new THREE.SphereGeometry(0.06, 12, 12),
            new THREE.MeshBasicMaterial({color: 0x22c55e})
        );
        powerLed.position.set(-0.8, 1.72, 1.4);
        tagInteractive(powerLed, "Power Indicator");
        meterGroup.add(powerLed);
        scene.add(meterGroup);
    }
    function updateMeterTexture(value) {
        if (!meterDisplayCtx || !meterTexture) return;
        const ctx = meterDisplayCtx;
        ctx.fillStyle = "#0f172a";
        ctx.fillRect(0, 0, 512, 256);
        ctx.strokeStyle = "#1e293b";
        ctx.lineWidth = 8;
        ctx.strokeRect(8, 8, 496, 240);
        ctx.fillStyle = "#94a3b8";
        ctx.font = "bold 26px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText( "CAPACITANCE METER", 256, 45);
        ctx.fillStyle = experimentStarted ? "#46ff76" : "#475569";
        ctx.font = "bold 96px monospace";
        ctx.fillText(Number(value).toFixed(2), 256, 155);
        ctx.fillStyle = experimentStarted ? "#86efac" : "#64748b";
        ctx.font = "bold 34px sans-serif";
        ctx.fillText( experimentStarted ? "pF" : "OFF", 256, 215 );
        meterTexture.needsUpdate = true;
    }
    function buildConnectingWires() {
        const redMaterial = new THREE.MeshStandardMaterial({
            color: 0xd92d20,
            roughness: 0.4
        });
        const blackMaterial = new THREE.MeshStandardMaterial({
            color: 0x111827,
            roughness: 0.5
        });
        redWireMesh = new THREE.Mesh(
            new THREE.TubeGeometry(
                getRedWireCurve(),
                64,
                0.035,
                8,
                false
            ),
            redMaterial
        );
        tagInteractive(redWireMesh,"Positive Connecting Lead");
        scene.add(redWireMesh);
        blackWireMesh = new THREE.Mesh(
            new THREE.TubeGeometry(
                getBlackWireCurve(),
                64,
                0.035,
                8,
                false
            ),
            blackMaterial
        );
        tagInteractive(blackWireMesh,"Negative Connecting Lead");
        scene.add(blackWireMesh);
    }
    function getRedWireCurve() {
        const plateX = movablePlate ? movablePlate.position.x : areaToMovableX(currentArea);
        const points = [
            new THREE.Vector3(
                plateX + 1.6,
                MOVABLE_Y + 0.2,
                1
            ),
            new THREE.Vector3(
                plateX + 1.85,
                MOVABLE_Y + 0.3,
                1.35
            ),
            new THREE.Vector3(
                Math.max(plateX + 1.9, 2.8),
                1.15,
                2.0
            ),
            new THREE.Vector3(3.65, 0.85, 2.1),
            new THREE.Vector3(4.25, 0.62, 1.82),
            new THREE.Vector3(4.25, 0.675, 1.52)
        ];
        return new THREE.CatmullRomCurve3(points);
    }
    function getBlackWireCurve() {
        const points = [
            new THREE.Vector3(
                FIXED_X + 1.6,
                FIXED_Y + 0.15,
                1
            ),
            new THREE.Vector3(
                FIXED_X + 1.85,
                0.95,
                1.35
            ),
            new THREE.Vector3(1.5, 0.42, 1.75),
            new THREE.Vector3(3.8, 0.42, 1.75),
            new THREE.Vector3(5.05, 0.55, 1.75),
            new THREE.Vector3(5.35, 0.675, 1.52)
        ];
        return new THREE.CatmullRomCurve3(points);
    }
    function updateWireCurves() {
        if (redWireMesh) {
            redWireMesh.geometry.dispose();
            redWireMesh.geometry = new THREE.TubeGeometry(
                getRedWireCurve(),
                64,
                0.035,
                8,
                false
            );
        }
        if (blackWireMesh) {
            blackWireMesh.geometry.dispose();
            blackWireMesh.geometry = new THREE.TubeGeometry(
                getBlackWireCurve(),
                64,
                0.035,
                8,
                false
            );
        }
    }
    function computeCapacitance(areaCm2) {
        const areaM2 = areaCm2 * 1e-4;
        return (EPSILON_0 * areaM2 / PLATE_GAP_M) * 1e12;
    }
    function areaToMovableX(area) {
        const fraction = (100 - area) / 90;
        return MIN_MOVABLE_X + fraction * (MAX_MOVABLE_X - MIN_MOVABLE_X);
    }
    function movableXToArea(x) {
        const clampedX = Math.max( MIN_MOVABLE_X,Math.min(MAX_MOVABLE_X, x));
        const fraction = (clampedX - MIN_MOVABLE_X) / (MAX_MOVABLE_X - MIN_MOVABLE_X);
        return Math.max(10,Math.min(100,Math.round((100 - fraction * 90) / 10) * 10));
    }
    function updateSimulationArea(newArea) {
        currentArea = Math.max( 10,Math.min(100, Number(newArea)));
        if (areaSlider) {
            areaSlider.value = currentArea;
        }
        if (areaInput) {
            areaInput.value = currentArea;
        }
        if (movablePlate) {
            movablePlate.position.x =areaToMovableX(currentArea);
        }
        currentCapacitance =computeCapacitance(currentArea);
        if (capacitanceBox) {
            capacitanceBox.setAttribute("step", "any");
            capacitanceBox.setCustomValidity("");
            capacitanceBox.value = currentCapacitance.toFixed(2);
        }
        if (digitalMeterText) {
            digitalMeterText.textContent = currentCapacitance.toFixed(2) + " pF";
        }
        updateMeterTexture(currentCapacitance);
        updateWireCurves();
    }
    function setupPointerDragInteraction() {
        canvas.addEventListener("pointerdown",onPointerDown);
        canvas.addEventListener("pointermove",onPointerMove);
        window.addEventListener("pointerup",onPointerUp);
    }
    function onPointerDown(event) {
        if (!experimentStarted || !movablePlate) return;
        const rect = canvas.getBoundingClientRect();
        pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(movablePlate.children,true);
        if (hits.length === 0) return;
        isDragging = true;
        controls.enabled = false;
        raycaster.ray.intersectPlane(dragPlane,planeIntersect);
        dragOffset.copy(movablePlate.position).sub(planeIntersect);
        if (componentTooltip) {
            componentTooltip.style.display = "none";
        }
        if (canvas.setPointerCapture) {
            canvas.setPointerCapture(event.pointerId);
        }
    }
    function onPointerMove(event) {
        const rect = canvas.getBoundingClientRect();
        pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        if (isDragging) {
            if (raycaster.ray.intersectPlane(dragPlane,planeIntersect)) {
                const desiredX = planeIntersect.x + dragOffset.x;
                updateSimulationArea(movableXToArea(desiredX));
            }
            if (componentTooltip) {
                componentTooltip.style.display = "none";
            }
            return;
        }
        if (!componentTooltip) return;
        const hits = raycaster.intersectObjects( interactiveObjects, true);
        if (hits.length > 0) {
            let object = hits[0].object;
            while (object && !object.userData.label && object.parent) {
                object = object.parent;
            }
            if (object && object.userData.label) {
                componentTooltip.textContent = object.userData.label;
                componentTooltip.style.display = "block";
                componentTooltip.style.left =`${event.clientX - rect.left}px`;
                componentTooltip.style.top = `${event.clientY - rect.top}px`;
                return;
            }
        }
        componentTooltip.style.display = "none";
    }
    function onPointerUp() {
        if (!isDragging) return;
        isDragging = false;
        if (controls) {
            controls.enabled = true;
        }
    }
    function bindDomEvents() {
        if (areaSlider) {
            areaSlider.addEventListener("input",function () {
                if (!experimentStarted) return;
                updateSimulationArea(Number(this.value));
            });
        }
        if (areaInput) {
            areaInput.addEventListener("change",function () {
                if (!experimentStarted) return;
                let value = Number(this.value);
                if (!Number.isFinite(value)) {
                    value = currentArea;
                }
                value = Math.round(value / 10) * 10;
                updateSimulationArea(value);
            });
        }
        if (startBtn) {
            startBtn.addEventListener("click",function () {if (experimentStarted) return;
                experimentStarted = true;
                setVariablesEnabled(true);
                startBtn.disabled = true;
                if (observeBtn) {
                    observeBtn.disabled = false;
                }
                updateSimulationArea(currentArea);
                showPopup("Experiment started. Adjust the overlapping area and record readings.");
            });
        }
        if (observeBtn) {
            observeBtn.addEventListener("click",function () {
                if (!experimentStarted) return;
                if (readings.length >= MAX_READINGS) {
                    showPopup("All five readings have been recorded.");
                    return;
                }
                const duplicate = readings.some(function (reading) {
                    return reading.area === currentArea;
                });
                if (duplicate) {
                    showPopup("This area has already been recorded. Select another area.");
                    return;
                }
                readings.push({
                    trial: readings.length + 1,
                    area: currentArea,
                    d: PLATE_GAP_MM.toFixed(2),
                    capacitance:currentCapacitance.toFixed(2)
                });
                readings.sort((a, b) => a.area - b.area);
                readings.forEach((reading, index) => {
                    reading.trial = index + 1;
                });
                updateTableUI();
                if ( readings.length >= 3 && calculateBtn) {
                    calculateBtn.disabled = false;
                }
                showPopup(`Reading recorded: A = ${currentArea} cm², C = ${currentCapacitance.toFixed(2)} pF`);
            });
        }
        if (calculateBtn) {
            calculateBtn.addEventListener("click",function () {
                if ( !experimentStarted || readings.length < 3) {
                    showPopup("Record at least three readings before plotting the graph.");
                    return;
                }
                plotCvsAGraph();
                showPopup("C vs A graph is plotted. Scroll down in the Result & Calculations section to view the C vs A graph.");
            });
        }
        if (resetBtn) {
            resetBtn.addEventListener("click",function () {
                experimentStarted = false;
                isDragging = false;
                if (controls) {
                    controls.enabled = true;
                }
                readings = [];
                plottedPoints = [];
                activeHoverPoint = null;
                currentArea = 20;
                setVariablesEnabled(false);
                if (startBtn) {
                    startBtn.disabled = false;
                }
                if (observeBtn) {
                    observeBtn.disabled = true;
                }
                if (calculateBtn) {
                    calculateBtn.disabled = true;
                }
                updateSimulationArea(currentArea);
                updateTableUI();
                if (graphCanvas) {
                    graphCanvas.style.display = "none";
                }
                if (graphPlaceholder) {
                    graphPlaceholder.style.display = "block";
                }
                if (graphTooltip) {
                    graphTooltip.style.display = "none";
                }
                showPopup("Experiment reset. Click Start Experiment to begin again.");
            });
        }
        setupGraphHover();
    }
    function updateTableUI() {
        if (!tableBody) return;
        const rows = tableBody.querySelectorAll("tr");
        rows.forEach(function (row, index) {
            const trialNumber = index + 1;
            const reading = readings.find(item => item.trial === trialNumber);
            if (reading) {
                row.innerHTML = `
                    <td>${reading.trial}</td>
                    <td>${reading.area}</td>
                    <td>${reading.d}</td>
                    <td>${reading.capacitance}</td>
                `;
            } 
            else {
                row.innerHTML = `
                    <td>${trialNumber}</td>
                    <td></td>
                    <td>1.00</td>
                    <td></td>
                `;
            }
        });
    }
    function plotCvsAGraph() {
        if (!graphCanvas) return;
        if (graphPlaceholder) {
            graphPlaceholder.style.display = "none";
        }
        graphCanvas.style.display = "block";
        drawGraph();
    }
    function drawGraph() {
        if (!graphCanvas) return;
        const ctx = graphCanvas.getContext("2d");
        const width = graphCanvas.width;
        const height = graphCanvas.height;
        const padL = 60;
        const padR = 25;
        const padT = 30;
        const padB = 45;
        const plotW = width - padL - padR;
        const plotH = height - padT - padB;
        ctx.clearRect(0, 0, width, height);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, width, height);
        ctx.strokeStyle = "#f1f5f9";
        ctx.lineWidth = 1;
        for (let i = 0; i <= 5; i++) {
            const x = padL + i / 5 * plotW;
            const y = padT + i / 5 * plotH;
            ctx.beginPath();
            ctx.moveTo(x, padT);
            ctx.lineTo(x, padT + plotH);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(padL, y);
            ctx.lineTo(padL + plotW, y);
            ctx.stroke();
        }
        ctx.strokeStyle = "#334155";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(padL, padT);
        ctx.lineTo(padL, padT + plotH);
        ctx.lineTo(padL + plotW, padT + plotH);
        ctx.stroke();
        const maxA = 110;
        const maxC = 100;
        function toX(area) {
            return padL + area / maxA * plotW;
        }
        function toY(capacitance) {
            return padT + plotH -capacitance / maxC * plotH;
        }
        ctx.fillStyle = "#475569";
        ctx.font = "11px Poppins, sans-serif";
        ctx.textAlign = "center";
        for (let area = 0; area <= 100; area += 20) {
            ctx.fillText(
                String(area),
                toX(area),
                padT + plotH + 16
            );
        }
        ctx.fillStyle = "#0f172a";
        ctx.font = "bold 12px Poppins, sans-serif";
        ctx.fillText(
            "Overlapping Area A (cm²)",
            padL + plotW / 2,
            height - 8
        );
        ctx.textAlign = "right";
        ctx.font = "11px Poppins, sans-serif";
        ctx.fillStyle = "#475569";
        for (let capacitance = 0;capacitance <= 100;capacitance += 20) {
            ctx.fillText(String(capacitance),padL - 8,toY(capacitance) + 4);
        }
        ctx.save();
        ctx.translate(16, padT + plotH / 2);
        ctx.rotate(-Math.PI / 2);
        ctx.textAlign = "center";
        ctx.font = "bold 12px Poppins, sans-serif";
        ctx.fillStyle = "#0f172a";
        ctx.fillText( "Capacitance C (pF)", 0, 0);
        ctx.restore();
        ctx.strokeStyle = "#089b93";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(toX(0), toY(0));
        ctx.lineTo( toX(100),toY(computeCapacitance(100)));
        ctx.stroke();
        plottedPoints = [];
        readings.forEach(function (reading) {
            const point = {
                x: toX(reading.area),
                y: toY(Number(reading.capacitance)),
                area: reading.area,
                capacitance: reading.capacitance,
                trial: reading.trial
            };
            plottedPoints.push(point);
            ctx.fillStyle = "#ef4444";
            ctx.beginPath();
            ctx.arc( point.x, point.y, 4, 0, Math.PI * 2);
            ctx.fill();
        });
        if (activeHoverPoint) {
            const point = activeHoverPoint;
            ctx.save();
            ctx.setLineDash([4, 4]);
            ctx.strokeStyle = "#0284c7";
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(point.x, point.y);
            ctx.lineTo(point.x, padT + plotH);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(point.x, point.y);
            ctx.lineTo(padL, point.y);
            ctx.stroke();
            ctx.restore();
            ctx.fillStyle = "#e11d48";
            ctx.beginPath();
            ctx.arc(point.x, point.y, 6, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    function setupGraphHover() {
        if (!graphCanvas || !graphTooltip) return;
        graphCanvas.addEventListener("mousemove",function (event) {
            if (graphCanvas.style.display === "none") {
                return;
            }
            const rect = graphCanvas.getBoundingClientRect();
            const scaleX =graphCanvas.width / rect.width;
            const scaleY =graphCanvas.height / rect.height;
            const mouseX =(event.clientX - rect.left) * scaleX;
            const mouseY =(event.clientY - rect.top) * scaleY;
            let found = null;
            for (const point of plottedPoints) {
                if ( Math.hypot( mouseX - point.x, mouseY - point.y) <= 14) {
                    found = point;
                    break;
                }
            }
            if (!found) {
                activeHoverPoint = null;
                graphTooltip.style.display = "none";
                drawGraph();
                return;
            }
            activeHoverPoint = found;
            drawGraph();
            graphTooltip.textContent = `Trial ${found.trial}: A = ${found.area} cm², C = ${found.capacitance} pF`;
            graphTooltip.style.display = "block";
            graphTooltip.style.left =`${found.x / scaleX}px`;
            graphTooltip.style.top = `${found.y / scaleY - 10}px`;
            graphCanvas.style.cursor = "pointer";
        });
        graphCanvas.addEventListener("mouseleave",function () {
            activeHoverPoint = null;
            graphTooltip.style.display = "none";
            graphCanvas.style.cursor = "crosshair";
            if (graphCanvas.style.display !== "none") {
                drawGraph();
            }
        });
    }
    function showPopup(message) {
        if (!popup) return;
        popup.textContent = message;
        popup.classList.add("show");
        clearTimeout(popup._timer);
        popup._timer = setTimeout(function () {
            popup.classList.remove("show");
        }, 2800);
    }
    function onWindowResize() {
        if (!container || !renderer || !camera) return;
        const width = container.clientWidth;
        const height = container.clientHeight;
        if (!width || !height) return;
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        renderer.setSize(width, height, false);
    }
    function animate() {
        requestAnimationFrame(animate);
        if (controls) {
            controls.update();
        }
        if (renderer && scene && camera) {
            renderer.render(scene, camera);
        }
    }
})();
