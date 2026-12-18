const menuBtn = document.getElementById("menuBtn");
const procedureModal = document.getElementById("procedureModal");
const closeModal = document.getElementById("closeModal");
const setupBtn = document.getElementById("setupBtn");
const observeBtn = document.getElementById("observeBtn");
const insertXBtn = document.getElementById("insertXBtn");
const reverseBtn = document.getElementById("reverseBtn");
const calculateBtn = document.getElementById("calculateBtn");
const resetBtn = document.getElementById("resetBtn");
const canvas = document.getElementById("simscreen");
const rSlider = document.getElementById("rSlider");
const RSlider = document.getElementById("RSlider");
const xSlider = document.getElementById("xSlider");
const rValueBox = document.getElementById("rValueBox");
const RValueBox = document.getElementById("RValueBox");
const XValueBox = document.getElementById("XValueBox");
const rValue = document.getElementById("rValue");
const RValue = document.getElementById("RValue");
const XValue = document.getElementById("XValue");
const simulationScroll = document.getElementById("simulationScroll");
const leftDeflection = document.getElementById("leftDeflection");
const rightDeflection = document.getElementById("rightDeflection");
const meanDeflection = document.getElementById("meanDeflection");
const gResistance = document.getElementById("gResistance");
const figureMerit = document.getElementById("figureMerit");
const observation = document.getElementById("observation");
const placeBatteryBtn = document.getElementById("placeBatteryBtn");
const placeRBoxBtn = document.getElementById("placeRBoxBtn");
const placeGalvoBtn = document.getElementById("placeGalvoBtn");
const placePlugKeyBtn = document.getElementById("placePlugKeyBtn");
const placeLampBtn = document.getElementById("placeLampBtn");
const tooltip = document.getElementById("componentTooltip");
const popup = document.getElementById("popup");
const beamHint = document.getElementById("beamHint");
const requiredConnections = [
    ["batteryPlus", "plugLeft"],
    ["batteryMinus", "plugRight"],
    ["plugTop", "RLeft"],
    ["plugBottom", "rLeft"],
    ["RRight", "rRight"],
    ["rRight", "XRight"],
    ["rLeft", "galvoLeft"],
    ["XLeft", "galvoRight"]
];
const CONNECTION_COLORS = {
    "batteryPlus-plugLeft":   0xff0000, // Red
    "batteryMinus-plugRight": 0x0000ff, // Blue
    "RLeft-plugTop":          0x00aa00, // Green
    "plugBottom-rLeft":       0x8b9380, // Orange-ff8c00
    "RRight-rRight":          0x800080, // Purple
    "XRight-rRight":          0x00cccc, // Cyan
    "galvoLeft-rLeft":        0xffff00, // Yellow
    "XLeft-galvoRight":       0xff1493  // Pink
};
let scene;
let camera;
let renderer;
let controls;
let battery;
let plugKey;
let resistanceBoxR;
let resistanceBoxr;
let resistanceBoxX;
let galvanometer;
let lamp;
let scaleBoard;
let mirrorDisc;
let mirrorGroup;
let beamGroup;
let beam1;
let beam2;
let magnifier;
let lightSpot;
const beamMagnifier = document.getElementById("beamMagnifier");
const magnifierCanvas = document.getElementById("magnifierCanvas");
const magnifierCtx = magnifierCanvas.getContext("2d");
const cmReading = document.getElementById("cmReading");
const inchReading = document.getElementById("inchReading");
let beamProgress1 = 0;
let beamProgress2 = 0;
let lampPos = new THREE.Vector3();
let mirrorPos = new THREE.Vector3();
let hitPoint = new THREE.Vector3();
let beamAnimating = false;
let wireGroup = new THREE.Group();
const E = 2.0;
let currentDirection = 1;
let currentDeflection = 0;
let mirrorAngle = 0;
let initialDeflection = 0;
let galvanometerResistance = 0;
let currentK = 0;
let meanK = 0;
let trial = 1;
let figureValues = [];
let observationCount = 0;
let meanDValues = [];
let meanReadings = [];

const closeBtn = document.getElementById("closeMagnifier");

closeBtn.addEventListener("click", function(e){
    e.preventDefault();
    e.stopPropagation();
    beamMagnifier.style.display = "none";
});

function showBeamHint() {
    const rect = renderer.domElement.getBoundingClientRect();
    beamHint.style.left = (rect.left + rect.width * 0.52) + "px";
    beamHint.style.top  = (rect.top + rect.height * 0.32) + "px";
    beamHint.style.transform = "translate(-50%, -100%)";
    beamHint.innerHTML = `
        <div class="beamHintText">
            Click the light spot to view the magnified scale.
        </div>
        <button id="beamHintOkBtn" class="beamHintOkBtn">
            OK
        </button>
    `;
    beamHint.style.display = "block";
    document.getElementById("beamHintOkBtn").onclick = function () {
        beamHint.style.display = "none";
    };
}

function bindSliderAndInput(slider, input, min, max){
    slider.addEventListener("input", function(){
        input.value = slider.value;
    });
    input.addEventListener("input", function(){
        let value = Number(input.value);
        if(isNaN(value)) return;
        value = Math.max(min, Math.min(max, value));
        slider.value = value;
        input.value = value;
    });
}
bindSliderAndInput(rSlider, rValueBox, 0, 1000);
bindSliderAndInput(RSlider, RValueBox, 0, 1000);
bindSliderAndInput(xSlider, XValueBox, 0, 1000);

function showPopup(message, color = "#089b93"){
    popup.innerHTML = `
        <div style="color:white; padding:18px; text-align:center;">
            <div style=" font-size:18px; margin-bottom:18px;">
                ${message}
            </div>
            <button id="popupOk"
                style="
                    background:white;
                    color:#089b93;
                    border:none;
                    padding:8px 22px;
                    border-radius:5px;
                    cursor:pointer;
                    font-weight:bold;">
                OK
            </button>
        </div>
    `;
    popup.style.background = color;
    popup.classList.add("show");
    document.getElementById("popupOk").onclick=function(){
        popup.classList.remove("show");
    };
}

function updateMagnifier(){
    if(!scaleBoard || !scaleBoard.scaleCanvas) return;
    const local = scaleBoard.worldToLocal(hitPoint.clone());
    const SCALE_LENGTH = 20;
    let u = (local.x + SCALE_LENGTH / 2) / SCALE_LENGTH;
    u = THREE.MathUtils.clamp(u,0,1);
    const MAGNIFIER_SHIFT = 100;   
    const sourceX = u * scaleBoard.scaleCanvas.width - MAGNIFIER_SHIFT;
    const zoomWidth=500;
    magnifierCtx.clearRect(
        0,
        0,
        magnifierCanvas.width,
        magnifierCanvas.height
    );
    magnifierCtx.imageSmoothingEnabled = true;
    magnifierCtx.drawImage(
        scaleBoard.scaleCanvas,
        sourceX - zoomWidth/2,
        0,
        zoomWidth,
        scaleBoard.scaleCanvas.height,
        0,
        0,
        magnifierCanvas.width,
        magnifierCanvas.height
    );
    magnifierCtx.strokeStyle="red";
    magnifierCtx.lineWidth=2;
    magnifierCtx.beginPath();
    magnifierCtx.moveTo(
        magnifierCanvas.width/2,
        0
    );
    magnifierCtx.lineTo(
        magnifierCanvas.width/2,
        magnifierCanvas.height
    );
    magnifierCtx.stroke();
    const left = 250;
    const right = 5900;
    const centerPixel = (left + right) / 2;
    const pixel = sourceX;
    const cm = ((pixel - left) / (right - left)) * 100;
    spotDeflection = Math.abs(pixel - centerPixel) * 100 / (right - left);
    if (spotDeflection < 0.1) {
        spotDeflection = 0.1;
    }
    const inch = cm / 2.54;
    cmReading.innerHTML = "CM : " + cm.toFixed(2);
    inchReading.innerHTML = "IN : " + inch.toFixed(3);
    const canvasRect = renderer.domElement.getBoundingClientRect();
    beamMagnifier.style.left = (canvasRect.left + (canvasRect.width - beamMagnifier.offsetWidth) / 2) + "px";
    beamMagnifier.style.top = (canvasRect.top + 20) + "px";
}

function initScene() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0xa9a9a9);
    camera = new THREE.PerspectiveCamera(
        45,
        canvas.clientWidth / canvas.clientHeight,
        0.1,
        1000
    );
    camera.position.set(0,10,34);
    renderer = new THREE.WebGLRenderer({
        canvas: canvas,
        antialias: true
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(
        canvas.clientWidth,
        canvas.clientHeight
    );
    renderer.shadowMap.enabled = false;
    controls = new THREE.OrbitControls(
        camera,
        renderer.domElement
    );
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 10;
    controls.maxDistance = 35;
    controls.maxPolarAngle = Math.PI / 2.1;
    controls.target.set(
        0,
        2,
        0
    );
    controls.update();
    addLights();
    createFloor();
    scene.add(wireGroup);
    animate();
}

function normalize(pair) {
    return pair.slice().sort().join("-");
}

function isCircuitCorrect() {
    if (userConnections.length !== requiredConnections.length)
        return false;
    const user = userConnections.map(normalize).sort();
    const required = requiredConnections.map(normalize).sort();
    for (let i = 0; i < required.length; i++) {
        if (user[i] !== required[i])
            return false;
    }
    return true;
}

function updateCylinderBeam(mesh, start, end){
    const dir = new THREE.Vector3().subVectors(end, start);
    const length = dir.length();
    mesh.position.copy(start).add(end).multiplyScalar(0.5);
    mesh.scale.set(1, length, 1);
    mesh.quaternion.setFromUnitVectors(
        new THREE.Vector3(0,1,0),
        dir.normalize()
    );
}

function animateBeam(){
    if(!beamAnimating)
        return;
    if(beamProgress1<1){
        beamProgress1 +=0.05;
        const p=lampPos.clone().lerp(
            mirrorPos,
            beamProgress1
        );
        updateCylinderBeam(
            beam1,
            lampPos,
            p
        );
        return;
    }
    if(beamProgress2<1){
        beamProgress2 +=0.05;
        const p=mirrorPos.clone().lerp(
            hitPoint,
            beamProgress2
        );
        updateCylinderBeam(
            beam2,
            mirrorPos,
            p
        );
        lightSpot.position.copy(p);
        return;
    }
    beamAnimating=false;
    lightSpot.position.copy(hitPoint);
    showBeamHint();
}

function animate(){
    requestAnimationFrame(animate);
    controls.update();
    animateBeam();
    renderer.render( scene, camera);
}

function createResistanceBox(labelText) {
    const box = new THREE.Group();
    const woodMat = new THREE.MeshPhongMaterial({
        color:0xc45b22,          
        shininess:8
    });
    const blackMat = new THREE.MeshPhongMaterial({
         color:0x36454f,
        shininess:80
    });
    const brassMat = new THREE.MeshPhongMaterial({
        color:0xd8b24a,
        shininess:250
    });
    const silverMat = new THREE.MeshPhongMaterial({
        color:0xe8e8e8,
        shininess:300
    });
    const base = new THREE.Mesh(
        new THREE.BoxGeometry(4.6,0.25,3.5),
        woodMat
    );
    base.position.y=0.15;
    box.add(base);
    const body = new THREE.Mesh(
        new THREE.BoxGeometry(4.2,2.3,3.1),
        woodMat
    );
    body.position.y=1.35;
    box.add(body);
    const slot = new THREE.Mesh(
        new THREE.BoxGeometry(1.2,0.12,0.08),
        blackMat
    );
    slot.position.set(0,1.0,1.56);
    box.add(slot);
    const top = new THREE.Mesh(
        new THREE.BoxGeometry(4.55,0.16,3.35),
        blackMat
    );
    top.position.y=2.58;
    box.add(top);
    [-0.55,0.55].forEach(z=>{
        const strip = new THREE.Mesh(
            new THREE.BoxGeometry(2.9,0.08,0.32),
            brassMat
        );
        strip.position.set(0.45,2.67,z);
        box.add(strip);
    });
    function addPlug(x,z){
        const stem = new THREE.Mesh(
            new THREE.CylinderGeometry(
                0.055,
                0.055,
                0.25,
                18
            ),
            brassMat
        );
        stem.position.set(x,2.82,z);
        box.add(stem);
        const knob = new THREE.Mesh(
            new THREE.CylinderGeometry(
                0.18,
                0.18,
                0.26,
                24
            ),
            blackMat
        );
        knob.rotation.x=Math.PI/2;
        knob.position.set(x,3.02,z);
        box.add(knob);
    }
    addPlug(-0.55,-0.55);
    addPlug(0.25,-0.55);
    addPlug(1.05,-0.55);
    addPlug(-0.15,0.55);
    addPlug(0.65,0.55);
    addPlug(1.45,0.55);
    function addTerminal(z){
        const stem = new THREE.Mesh(
            new THREE.CylinderGeometry(
                0.09,
                0.09,
                0.25,
                20
            ),
            silverMat
        );
        stem.position.set(-1.7,2.78,z);
        box.add(stem);
        const cap = new THREE.Mesh(
            new THREE.CylinderGeometry(
                0.18,
                0.18,
                0.22,
                24
            ),
            silverMat
        );
        cap.position.set(-1.7,3.03,z);
        box.add(cap);
    }
    addTerminal(-0.55);
    addTerminal(0.55);
    const screwPos=[
        [-2.05,-1.45],
        [2.05,-1.45],
        [-2.05,1.45],
        [2.05,1.45]
    ];
    screwPos.forEach(p=>{
        const screw=new THREE.Mesh(
            new THREE.CylinderGeometry(
                0.05,
                0.05,
                0.04,
                16
            ),
            silverMat
        );
        screw.rotation.x=Math.PI/2;
        screw.position.set(
            p[0],
            2.69,
            p[1]
        );
        box.add(screw);
    });
    box.userData = {};
    const terminalMaterial = new THREE.MeshStandardMaterial({
        color:0x000000
    });
    const leftTerminal = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 16, 16),
        terminalMaterial.clone()
    );
    leftTerminal.position.set(-1.75, 3.09, 0.5);
    leftTerminal.userData.terminal = true;
    const rightTerminal = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 16, 16),
        terminalMaterial.clone()
    );
    rightTerminal.position.set(-1.75, 3.09, -0.5);
    rightTerminal.userData.terminal = true;
    box.add(leftTerminal);
    box.add(rightTerminal);
    box.userData.left = leftTerminal;
    box.userData.right = rightTerminal;
    box.userData.componentName = "Resistance Box " + labelText;
    const plate = createWoodLabel(labelText,1.3,0.8);
    plate.position.set(
        0,
        1.4,
        1.58
    );
    box.add(plate);
    return box;
}

function createPlugKey() {
    plugKey = new THREE.Group();
    const woodMat = new THREE.MeshPhysicalMaterial({
        color: 0x1b1b1b,
        roughness: 0.7
    });
    const blackMat = new THREE.MeshPhysicalMaterial({
        color: 0x7b4c28,
        roughness: 0.55
    });
    const brassMat = new THREE.MeshPhysicalMaterial({
        color: 0xd0a030,
        metalness: 1,
        roughness: 0.18
    });
    const base = new THREE.Mesh(
        new THREE.CylinderGeometry(
            2.3,
            2.3,
            0.45,
            64
        ),
        woodMat
    );
    base.castShadow = true;
    base.receiveShadow = true;
    plugKey.add(base);
    const top = new THREE.Mesh(
        new THREE.CylinderGeometry(
            2.05,
            2.05,
            0.12,
            64
        ),
        blackMat
    );
    top.position.y = 0.29;
    plugKey.add(top);
    const ring = new THREE.Mesh(
        new THREE.TorusGeometry(
            1.05,
            0.09,
            20,
            100
        ),
        brassMat
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.38;
    plugKey.add(ring);
    const gap = new THREE.Mesh(
        new THREE.BoxGeometry(
            0.28,
            0.25,
            0.25
        ),
        blackMat
    );
    gap.position.set(
        0,
        0.38,
        1.05
    );
    plugKey.add(gap);
    const centre = new THREE.Mesh(
        new THREE.CylinderGeometry(
            0.32,
            0.32,
            0.08,
            32
        ),
        brassMat
    );
    centre.position.y = 0.39;
    plugKey.add(centre);
    const radius = 1.45;
    for(let i=0;i<4;i++){
        const angle = i*Math.PI/2;
        const x = radius*Math.cos(angle);
        const z = radius*Math.sin(angle);
        const socket = new THREE.Mesh(
            new THREE.CylinderGeometry(
                0.12,
                0.12,
                0.18,
                20
            ),
            brassMat
        );
        socket.position.set(
            x,
            0.42,
            z
        );
        plugKey.add(socket);
        const stem = new THREE.Mesh(
            new THREE.CylinderGeometry(
                0.05,
                0.05,
                0.28,
                20
            ),
            brassMat
        );
        stem.position.set(
            x,
            0.60,
            z
        );
        plugKey.add(stem);
        const handle = new THREE.Mesh(
            new THREE.CylinderGeometry(
                0.16,
                0.16,
                0.20,
                24
            ),
            blackMat
        );
        handle.rotation.x = Math.PI/2;
        handle.position.set(
            x,
            0.76,
            z
        );
        plugKey.add(handle);
    }
    const screwRadius = 1.75;
    for(let i=0;i<4;i++){
        const angle = Math.PI/4 + i*Math.PI/2;
        const screw = new THREE.Mesh(
            new THREE.CylinderGeometry(
                0.06,
                0.06,
                0.05,
                20
            ),
            brassMat
        );
        screw.rotation.x = Math.PI/2;
        screw.position.set(
            screwRadius*Math.cos(angle),
            0.38,
            screwRadius*Math.sin(angle)
        );
        plugKey.add(screw);
    }
    const footPos = [
        [-1.4,-1.4],
        [1.4,-1.4],
        [-1.4,1.4],
        [1.4,1.4]
    ];
    footPos.forEach(p=>{
        const foot = new THREE.Mesh(
            new THREE.CylinderGeometry(
                0.10,
                0.10,
                0.10,
                16
            ),
            blackMat
        );
        foot.position.set(
            p[0],
            -0.24,
            p[1]
        );
        plugKey.add(foot);
    });
    plugKey.traverse(obj=>{
        if(obj.isMesh){
            obj.castShadow=true;
            obj.receiveShadow=true;
        }
    });
    plugKey.userData = {};
    const terminalMaterial = new THREE.MeshStandardMaterial({
        color:0x000000 
    });
    function makeTerminal(name, x, y, z) {
        const t = new THREE.Mesh(
            new THREE.SphereGeometry(0.12,16,16),
            terminalMaterial.clone()
        );
        t.position.set(x, y, z);
        t.userData.terminal = true;
        t.userData.name = name;
        plugKey.add(t);
        return t;
    }
    plugKey.userData.left = makeTerminal(
        "plugLeft",
        -1.45,
        0.75,
        0
    );
    plugKey.userData.right = makeTerminal(
        "plugRight",
        1.45,
        0.75,
        0
    );
    plugKey.userData.top = makeTerminal(
        "plugTop",
        0,
        0.75,
        -1.45
    );
    plugKey.userData.bottom = makeTerminal(
        "plugBottom",
        0,
        0.75,
        1.45
    );
    plugKey.userData.componentName = "Plug Key";
    return plugKey;
}

function createBattery(){
    battery = new THREE.Group();
    const bodyMat = new THREE.MeshPhysicalMaterial({
        color:0x36454f,
        roughness:0.55
    });
    const topMat = new THREE.MeshPhysicalMaterial({
        color:0x8c92ac,
        roughness:0.35
    });
    const brassMat = new THREE.MeshPhysicalMaterial({
        color:0x000000,
        metalness:1,
        roughness:0.15
    });
    const redMat = new THREE.MeshPhysicalMaterial({
        color:0xcc0000
    });
    const blackMat = new THREE.MeshPhysicalMaterial({
        color:0x00008b
    });
    const labelMat = new THREE.MeshPhysicalMaterial({
        color:0xf4f1e8
    });
    const body = new THREE.Mesh(
        new THREE.BoxGeometry(
            3.4,
            3.2,
            2.4
        ),
        bodyMat
    );
    body.position.y = 1.6;
    battery.add(body);
    const top = new THREE.Mesh(
        new THREE.BoxGeometry(
            3.5,
            0.18,
            2.5
        ),
        topMat
    );
    top.position.y = 3.25;
    battery.add(top);
    const label = new THREE.Mesh(
        new THREE.BoxGeometry(
            2.2,
            1.2,
            0.04
        ),
        labelMat
    );
    label.position.set(
        0,
        1.8,
        1.22
    );
    battery.add(label);
    const plusStem = new THREE.Mesh(
        new THREE.CylinderGeometry(
            0.12,
            0.12,
            0.35,
            24
        ),
        brassMat
    );
    plusStem.position.set(
        -0.8,
        3.5,
        0
    );
    battery.add(plusStem);
    const plusCap = new THREE.Mesh(
        new THREE.SphereGeometry(
            0.15,
            20,
            20
        ),
        redMat
    );
    plusCap.position.set(
        -0.8,
        3.72,
        0
    );
    battery.add(plusCap);
    const minusStem = plusStem.clone();
    minusStem.position.x = 0.8;
    battery.add(minusStem);
    const minusCap = new THREE.Mesh(
        new THREE.SphereGeometry(
            0.15,
            20,
            20
        ),
        blackMat
    );
    minusCap.position.set(
        0.8,
        3.72,
        0
    );
    battery.add(minusCap);
    battery.traverse(obj=>{
        if(obj.isMesh){
            obj.castShadow=true;
            obj.receiveShadow=true;
        }
    });
    battery.userData = {};
    const terminalMaterial = new THREE.MeshStandardMaterial({
        color:0x000000
    });
    const plusTerminal = new THREE.Mesh(
        new THREE.SphereGeometry(0.15, 16, 16),
        terminalMaterial.clone()
    );
    plusTerminal.position.set(-0.8, 3.7, 0);
    plusTerminal.userData.terminal = true;
    plusTerminal.userData.name = "batteryPlus";
    const minusTerminal = new THREE.Mesh(
        new THREE.SphereGeometry(0.15, 16, 16),
        terminalMaterial.clone()
    );
    minusTerminal.position.set(0.8, 3.7, 0);
    minusTerminal.userData.terminal = true;
    minusTerminal.userData.name = "batteryMinus";
    battery.add(plusTerminal);
    battery.add(minusTerminal);
    battery.userData.plus = plusTerminal;
    battery.userData.minus = minusTerminal;
    battery.userData.componentName = "Battery";
    const plate = createWoodLabel("BATTERY",2.2,1.0);
    plate.position.set(
        0,
        1.8,
        1.24
    );
    battery.add(plate);
    return battery;
}

function createLamp() {
    const lamp = new THREE.Group();
    const blackMat = new THREE.MeshPhysicalMaterial({
        color: 0x1a1a1a,
        roughness: 0.45,
        metalness: 0.15
    });
    const brassMat = new THREE.MeshPhysicalMaterial({
        color: 0xd8b24a,
        metalness: 1,
        roughness: 0.18,
        clearcoat: 0.4
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
        color: 0xd8d8d8,
        transparent:true,
        opacity:0.95,
        transmission:0.62,
        thickness:0.5,
        roughness:0.03,
        ior:1.48,
        clearcoat:1,
        clearcoatRoughness:0,
        emissive:0xffffff,
        emissiveIntensity:0,
        side:THREE.DoubleSide
    });
    const filamentMat = new THREE.MeshStandardMaterial({
        color:0x555555,
        emissive:0xffaa00,
        emissiveIntensity:0,
        metalness:0.2,
        roughness:0.4
    });
    const supportMat = new THREE.MeshStandardMaterial({
        color: 0x888888,
        metalness: 0.8,
        roughness: 0.25
    });
    const base = new THREE.Mesh(
        new THREE.BoxGeometry(
            2.6,
            0.75,
            2.1
        ),
        blackMat
    );
    base.position.y = 0.38;
    lamp.add(base);
    const top = new THREE.Mesh(
        new THREE.BoxGeometry(
            2.45,
            0.08,
            1.95
        ),
        blackMat
    );
    top.position.y = 0.80;
    lamp.add(top);
    const plate = new THREE.Mesh(
        new THREE.BoxGeometry(
            1.35,
            0.06,
            0.55
        ),
        brassMat
    );
    plate.position.set(
        0,
        0.85,
        0
    );
    lamp.add(plate);
    for(let x of [-0.55,0.55]){
        const screw = new THREE.Mesh(
            new THREE.CylinderGeometry(
                0.04,
                0.04,
                0.03,
                20
            ),
            brassMat
        );
        screw.rotation.x=Math.PI/2;
        screw.position.set(
            x,
            0.89,
            0
        );
        lamp.add(screw);
    }    
    function terminal(x){
        const stem=new THREE.Mesh(
            new THREE.CylinderGeometry(
                0.06,
                0.06,
                0.20,
                20
            ),
            brassMat
        );
        stem.position.set(
            x,
            1.02,
            0
        );
        lamp.add(stem);
        const head=new THREE.Mesh(
            new THREE.CylinderGeometry(
                0.11,
                0.11,
                0.12,
                24
            ),
            brassMat
        );
        head.position.set(
            x,
            1.18,
            0
        );
        lamp.add(head);
    }
    terminal(-0.88);
    terminal(0.88);
    const socket = new THREE.Mesh(
        new THREE.CylinderGeometry(
            0.23,
            0.23,
            0.60,
            32
        ),
        blackMat
    );
    socket.position.y=1.12;
    lamp.add(socket);
    for(let i=0;i<4;i++){
        const ring=new THREE.Mesh(
            new THREE.TorusGeometry(
                0.18,
                0.01,
                10,
                60
            ),
            brassMat
        );
        ring.rotation.x=Math.PI/2;
        ring.position.y=1.32+i*0.035;
        lamp.add(ring);
    }
    const neck=new THREE.Mesh(
        new THREE.CylinderGeometry(
            0.09,
            0.10,
            0.18,
            24
        ),
        brassMat
    );
    neck.position.y = 1.60; 
    lamp.add(neck);
    const bulb=new THREE.Mesh(
        new THREE.SphereGeometry(
            0.43,
            64,
            64
        ),
        glassMat
    );
    bulb.scale.set(
        1,
        1.45,
        1
    ); 
    bulb.position.y=2.03;
    lamp.add(bulb);
    lamp.bulb = bulb;
    const leftWire=new THREE.Mesh(
        new THREE.CylinderGeometry(
            0.006,
            0.006,
            0.28,
            8
        ),
        supportMat
    );
    leftWire.position.set(
        -0.05,
        1.88,
        0
    );
    lamp.add(leftWire);
    const rightWire=leftWire.clone();
    rightWire.position.x=0.05;
    lamp.add(rightWire);
    const filament = new THREE.Mesh(
        new THREE.TorusGeometry(
            0.075,
            0.012,
            20,
            80
        ),
        filamentMat
    );
    filament.rotation.x = Math.PI / 2;
    filament.position.y = 2.00;
    lamp.add(filament);
    const filamentGlow = new THREE.PointLight(
        0xffdd88,
        0,
        6,
        2
    );
    filamentGlow.position.y = 2.0;
    lamp.add(filamentGlow);
    lamp.filamentGlow = filamentGlow;
    lamp.filament = filament;
    const filamentCore = new THREE.Mesh(
        new THREE.SphereGeometry(0.08,24,24),
        new THREE.MeshBasicMaterial({
            color:0xffd44d,
            transparent:true,
            opacity:0.95
        })
    );
    filamentCore.position.y = 2.0;
    filamentCore.visible = false;
    lamp.add(filamentCore);
    lamp.filamentCore = filamentCore;
    const stem=new THREE.Mesh(
        new THREE.CylinderGeometry(
            0.03,
            0.05,
            0.24,
            20
        ),
        glassMat
    );
    stem.position.y=1.78;
    lamp.add(stem);
    const glow = new THREE.PointLight(
        0xffe8aa,
        0,// 4,
        18,
        2
    );
    glow.position.y = 2.05;
    lamp.add(glow);
    lamp.glow = glow;
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");
    const gradient = ctx.createRadialGradient(
        128, 128, 10,
        128, 128, 120
    );
    gradient.addColorStop(0, "rgba(255,255,220,1)");
    gradient.addColorStop(0.25, "rgba(255,240,160,0.8)");
    gradient.addColorStop(0.5, "rgba(255,220,80,0.35)");
    gradient.addColorStop(1, "rgba(255,220,80,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0,0,256,256);
    const glowTexture = new THREE.CanvasTexture(canvas);
    const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
            map: glowTexture,
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending
        })
    );
    halo.scale.set(2.5,2.5,2.5);
    halo.position.y = 2.05;
    lamp.add(halo);
    halo.visible = false;
    lamp.halo = halo;
    lamp.traverse(obj=>{
        if(obj.isMesh){
            obj.castShadow=true;
            obj.receiveShadow=true;
        }
    });
    lamp.userData = {};
    const terminalMaterial = new THREE.MeshStandardMaterial({
        color:0x000000
    });
    const leftTerminal = new THREE.Mesh(
        new THREE.SphereGeometry(0.12,16,16),
        terminalMaterial.clone()
    );
    leftTerminal.position.set(-0.88,1.2,0);
    leftTerminal.userData.terminal = true;
    leftTerminal.userData.name = "lampLeft";
    const rightTerminal = new THREE.Mesh(
        new THREE.SphereGeometry(0.12,16,16),
        terminalMaterial.clone()
    );
    rightTerminal.position.set(0.88,1.2,0);
    rightTerminal.userData.terminal = true;
    rightTerminal.userData.name = "lampRight";
    lamp.add(leftTerminal);
    lamp.add(rightTerminal);
    lamp.userData.left = leftTerminal;
    lamp.userData.right = rightTerminal;
    lamp.userData.componentName = "Lamp";
    lamp.halo.visible = false;
    lamp.filamentCore.visible = false;
    lamp.glow.intensity = 0;
    lamp.filamentGlow.intensity = 0;
    lamp.bulb.material.emissiveIntensity = 0;
    lamp.filament.material.emissiveIntensity = 0;
    return lamp;
}

function turnLamp(on){
    if(!lamp) return;
    lamp.filament.material.color.set( on ? 0xffd040 : 0x666666);
    lamp.filament.material.emissive.set(0xffaa00);
    lamp.filament.material.emissiveIntensity = on ? 35 : 0;
    lamp.filamentGlow.intensity = on ? 15 : 0;
    lamp.filamentCore.visible = on;
    lamp.bulb.material.emissive.set(0xfff1aa);
    lamp.bulb.material.emissiveIntensity = on ? 6 : 0;
    lamp.glow.intensity = on ? 8 : 0;
    lamp.halo.visible = on;
}

function createMirrorGalvanometer() {
    galvanometer = new THREE.Group();
    const woodMat = new THREE.MeshPhongMaterial({
        color: 0x7b4c22
    });
    const brassMat = new THREE.MeshPhongMaterial({
        color: 0xd6b04a,
        shininess: 180
    });
    const blackMat = new THREE.MeshPhongMaterial({
        color: 0x222222
    });
    const mirrorMat = new THREE.MeshPhongMaterial({
        color: 0xdcdcdc,
        shininess: 350,
        metalness:1,
        reflectivity: 1,
        specular: 0xffffff
    });
    const glassMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.18,
        transmission: 0.96,
        roughness: 0,
        thickness: 0.25
    });
    const base = new THREE.Mesh(
        new THREE.CylinderGeometry(1.0,1.15,0.30,40),
        woodMat
    );
    base.receiveShadow = true;
    base.castShadow = true;
    galvanometer.add(base);
    const stand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08,0.08,3.0,20),
        brassMat
    );
    stand.position.y = 1.55;
    galvanometer.add(stand);
    mirrorGroup = new THREE.Group();
    mirrorGroup.position.set(0,3.0,0);
    galvanometer.add(mirrorGroup);
    const ring = new THREE.Mesh(
        new THREE.CylinderGeometry(0.68,0.68,0.28,50),
        blackMat
    );
    ring.rotation.z = Math.PI/2;
    mirrorGroup.add(ring);
    const bezel = new THREE.Mesh(
        new THREE.TorusGeometry(0.55,0.05,16,80),
        brassMat
    );
    bezel.rotation.y = Math.PI/2;
    mirrorGroup.add(bezel);
    const geometry = new THREE.CircleGeometry(0.46, 64);
    mirrorDisc = new THREE.Reflector(geometry, {
        clipBias: 0.003,
        textureWidth: 512,
        textureHeight: 512,
        color: 0xb8e6fe
    });
    mirrorDisc.rotation.y = Math.PI / 2;
    mirrorDisc.position.x = 0.145;
    mirrorGroup.add(mirrorDisc);
    const cover = new THREE.Mesh(
        new THREE.CircleGeometry(0.49,64),
        glassMat
    );
    cover.rotation.y = Math.PI / 2;
    cover.position.x = 0.17;    
    mirrorGroup.add(cover);
    const rear = new THREE.Mesh(
        new THREE.CircleGeometry(0.48,64),
        blackMat
    );
    rear.rotation.y = Math.PI;
    rear.rotation.y = -Math.PI / 2;
    rear.position.x = -0.145;
    mirrorGroup.add(rear);
    const pointer = new THREE.Mesh(
        new THREE.BoxGeometry(0.02,0.42,0.02),
        brassMat
    );
    pointer.position.y = 0.32;
    mirrorGroup.add(pointer);
    pointer.position.z = 0.28;
    pointer.material.color.set(0xff0000);
    const screwPos = [
        [-0.55,-0.45],
        [ 0.55,-0.45],
        [ 0.00, 0.60]
    ];
    screwPos.forEach(p=>{
        const screw = new THREE.Mesh(
            new THREE.CylinderGeometry(0.08,0.08,0.18,18),
            brassMat
        );
        screw.position.set(
            p[0],
            -0.05,
            p[1]
        );
        galvanometer.add(screw);
    });
    galvanometer.traverse(obj=>{
        if(obj.isMesh){
            obj.castShadow = true;
            obj.receiveShadow = true;
        }
    });
    galvanometer.userData = {};
    const terminalMaterial = new THREE.MeshStandardMaterial({
        color:0xa52a2a//0x000000
    });
    const leftTerminal = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 16, 16),
        terminalMaterial.clone()
    );
    leftTerminal.position.set(-0.13, 3.05, -0.7);
    leftTerminal.userData.terminal = true;
    leftTerminal.userData.name = "galvoLeft";
    const rightTerminal = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 16, 16),
        terminalMaterial.clone()
    );
    rightTerminal.position.set(-0.17, 2.95, 0.71);
    rightTerminal.userData.terminal = true;
    rightTerminal.userData.name = "galvoRight";
    galvanometer.add(leftTerminal);
    galvanometer.add(rightTerminal);
    galvanometer.userData.left = leftTerminal;
    galvanometer.userData.right = rightTerminal;
    galvanometer.userData.componentName = "Mirror Galvanometer";
    return galvanometer;
}

function createScaleNumber(text){
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0,0,128,128);
    ctx.fillStyle = "black";
    ctx.font = "Bold 35px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text,64,64);
    const texture = new THREE.CanvasTexture(canvas);
    const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
            map:texture,
            transparent:true
        })
    );
    sprite.scale.set(0.42,0.42,1);
    return sprite;
}

function createScale(){
    scaleBoard = new THREE.Group();
    const boardMat = new THREE.MeshPhysicalMaterial({
        color:0xffffff,
        transmission: 1,
        transparent: true,
        opacity: 0.35,
        roughness: 0.02,
        metalness: 0,
        thickness: 0.35,
        ior: 1.49,
        clearcoat: 1,
        clearcoatRoughness: 0.02,
        side: THREE.DoubleSide
    });
    const edgeMat = new THREE.MeshPhongMaterial({
        color:0x444444
    });
    const SCALE_LENGTH = 20;
    const board = new THREE.Mesh(
        new THREE.BoxGeometry(
            SCALE_LENGTH,
            0.12,
            1.2
        ),
        boardMat
    );
    scaleBoard.add(board);
    const canvas = document.createElement("canvas");
    scaleBoard.scaleCanvas = canvas;
    canvas.width=6144;
    canvas.height = 700;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.strokeStyle="#000000";
    ctx.fillStyle="#000000";
    ctx.lineWidth=2;
    const left = 250;
    const right = 5900;
    const usable = right - left;
    for(let i=0;i<=1000;i++){
        const x=left+i*(usable/1000);
        let len=35;
        if(i%10===0)
            len=120;
        else if(i%5===0)
            len=70;
        ctx.beginPath();
        ctx.moveTo(x,35);
        ctx.lineTo(x,35+len);
        ctx.stroke();
    }
    ctx.font = "52px Arial";
    ctx.textAlign = "center";
    for(let i=0;i<=100;i++){
        const x = left + i * (usable / 100);
        ctx.fillText(i, x, 205);
    }
    ctx.font="34px Arial";
    ctx.fillText("CM",90,120);
    for(let i=0;i<=320;i++){
        const x=left+i*(usable/320);
        let len=20;
        if(i%16===0)
            len=120;
        else if(i%8===0)
            len=90;
        else if(i%4===0)
            len=60;
        else
            len=35;
        ctx.beginPath();
        ctx.moveTo(x,665);
        ctx.lineTo(x,665-len);
        ctx.stroke();
    }
    ctx.font = "52px Arial";
    for(let i=0;i<=20;i++){
        const x = left + i * (usable / 20);
        ctx.fillText(i, x, 540);
    }
    ctx.font="34px Arial";
    ctx.fillText("IN",4010,620);
    const texture = new THREE.CanvasTexture(canvas);
    scaleBoard.scaleTexture = texture;
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const marks = new THREE.Mesh(
        new THREE.PlaneGeometry(SCALE_LENGTH,1.2),
        new THREE.MeshBasicMaterial({
            map:texture,
            transparent:true,
            side: THREE.DoubleSide
        })
    );
    marks.rotation.x = -Math.PI/2;
    marks.position.y = 0.062;
    scaleBoard.add(marks);
    const border = new THREE.Mesh(
        new THREE.BoxGeometry(
            SCALE_LENGTH + 0.1,
            0.14,
            1.25
        ),
        edgeMat
    );
    border.position.y = -0.02;
    scaleBoard.add(border);
    const lens = new THREE.Mesh(
        new THREE.CylinderGeometry(
            0.9,
            0.9,
            0.08,
            64
        ),
        new THREE.MeshPhysicalMaterial({
            transparent:true,
            transmission:1,
            thickness:0.4,
            roughness:0,
            ior:1.55,
            opacity:0.35
        })
    );
    lens.rotation.z = Math.PI/2;
    lens.position.set(
        0,
        0.6,
        2
    );
    scaleBoard.add(lens);
    magnifier = lens;
    scaleBoard.traverse(obj=>{
        if(obj.isMesh){
            obj.castShadow=true;
            obj.receiveShadow=true;
        }
    });
    scaleBoard.userData.componentName="Scale";
    return scaleBoard;
}

function createLightBeam(){
    beamGroup = new THREE.Group();
    const beamMaterial = new THREE.MeshBasicMaterial({
        color:0xffbf00,
        transparent: true,
        opacity: 0.95
    });
    const beamRadius = 0.08;
    beam1 = new THREE.Mesh(
        new THREE.CylinderGeometry(beamRadius, beamRadius, 1, 16),
        beamMaterial
    );
    beam2 = new THREE.Mesh(
        new THREE.CylinderGeometry(beamRadius, beamRadius, 1, 16),
        beamMaterial
    );
    beamGroup.add(beam1);
    beamGroup.add(beam2);
    lightSpot = new THREE.Mesh(
        new THREE.SphereGeometry(
            0.12,
            24,
            24
        ),
        new THREE.MeshBasicMaterial({
            color:0xff3333
        })
    );
    const glow = new THREE.PointLight(
        0xff3333,
        2,
        2
    );
    lightSpot.add(glow);
    beamGroup.add(lightSpot);
    beamMagnifier.style.display = "none";
    scene.add(beamGroup);
    beam1.visible = false;
    beam2.visible = false;
    lightSpot.visible = false;
    beamGroup.visible = false;
    beamHint.style.display = "none";
    updateBeam();
}

function updateBeam(){
    if(!beam1 || !beam2 || !lamp || !mirrorDisc || !scaleBoard)
        return;
    lamp.bulb.getWorldPosition(lampPos);
    mirrorDisc.getWorldPosition(mirrorPos);
    const incident = new THREE.Vector3() .subVectors(mirrorPos,lampPos) .normalize();
    const normal = new THREE.Vector3(1,0,0);
    normal.applyQuaternion(
        mirrorDisc.getWorldQuaternion(
            new THREE.Quaternion()
        )
    );
    normal.normalize();
    const reflected = incident.clone() .reflect(normal) .normalize();
    const planePoint = new THREE.Vector3();
    scaleBoard.getWorldPosition(planePoint);
    const planeNormal = new THREE.Vector3(1,0,0);
    planeNormal.applyQuaternion(
        scaleBoard.getWorldQuaternion(
            new THREE.Quaternion()
        )
    );
    planeNormal.normalize();
    const denom = reflected.dot(planeNormal);
    if(Math.abs(denom)<1e-6) return;
    const t = planePoint.clone() .sub(mirrorPos) .dot(planeNormal)/denom;
    hitPoint.copy(
        mirrorPos.clone().add(
            reflected.multiplyScalar(t)
        )
    );
    beamProgress1 = 0;
    beamProgress2 = 0;
    beamAnimating = true;
}

function createWire(start, end, color = 0x111111) {
    const mid = new THREE.Vector3(
        (start.x + end.x) / 2,
        Math.max(start.y, end.y) + 1.4,
        (start.z + end.z) / 2
    );
    const curve = new THREE.QuadraticBezierCurve3(
        start,
        mid,
        end
    );
    const geometry = new THREE.TubeGeometry(
        curve,
        40,
        0.05,
        12,
        false
    );
    const material = new THREE.MeshStandardMaterial({
        color: color,
        roughness: 0.95,
        metalness: 0.05
    });
    const wire = new THREE.Mesh(
        geometry,
        material
    );
    wire.castShadow = true;
    wire.receiveShadow = true;
    wireGroup.add(wire);
}

function createWireBetween(t1, t2, color = 0x111111){
    const start = new THREE.Vector3();
    const end = new THREE.Vector3();
    t1.getWorldPosition(start);
    t2.getWorldPosition(end);
    const mid = new THREE.Vector3(
        (start.x + end.x) / 2,
        Math.max(start.y, end.y) + 1.4,
        (start.z + end.z) / 2
    );
    const curve = new THREE.QuadraticBezierCurve3(
        start,
        mid,
        end
    );
    const geometry = new THREE.TubeGeometry(curve,80,0.06,16,false);
    const material = new THREE.MeshStandardMaterial({
        color:color
    });
    const wire = new THREE.Mesh(geometry,material);
    wireGroup.add(wire);
    return wire;
}

function getWireColor(a, b) {
    const key = normalize([a, b]);
    return CONNECTION_COLORS[key] || 0x111111;
}

function isValidConnection(a, b) {
    const pair = normalize([a, b]);
    return requiredConnections.some(conn => normalize(conn) === pair);
}

let selectedTerminal=null;
let userConnections = [];
let connections=0;
const TOTAL_CONNECTIONS=8;
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();
canvas.addEventListener("click",onCanvasClick);
canvas.addEventListener("mousemove", onMouseMove);

function onCanvasClick(event){
    mouse.x=(event.offsetX/canvas.clientWidth)*2-1;
    mouse.y=-(event.offsetY/canvas.clientHeight)*2+1;
    raycaster.setFromCamera(mouse,camera);
    if (lightSpot) {
        const spotHit = raycaster.intersectObject(lightSpot, true);
        if (spotHit.length > 0) {
            beamHint.style.display = "none";
            updateMagnifier();
            if (beamMagnifier.style.display === "block") {
                beamMagnifier.style.display = "none";
            } else {
                beamMagnifier.style.display = "block";
            }
            return;
        }
    }
    const hits=raycaster.intersectObjects(scene.children,true);
    if(hits.length==0) return;
    let obj=hits[0].object;
    if(!obj.userData.terminal) return;
    if(selectedTerminal==null){
        selectedTerminal=obj;
        obj.material.color.set(0xff0000);
        return;
    }
    const a = selectedTerminal.userData.name;
    const b = obj.userData.name;
    const color = getWireColor(a, b);
    const wire = createWireBetween(
        selectedTerminal,
        obj,
        color
    );
    if (isValidConnection(a, b)) {
        const alreadyExists = userConnections.some(c =>
            normalize(c) === normalize([a, b])
        );
        if (!alreadyExists) {
            userConnections.push([a, b]);
        } else {
            wireGroup.remove(wire);
        }
    } else {
        wireGroup.remove(wire);
        wire.geometry.dispose();
        wire.material.dispose();
    }
    selectedTerminal.material.color.set(0x000000);
    selectedTerminal = null;
}

function onMouseMove(event){
    mouse.x = (event.offsetX / canvas.clientWidth) * 2 - 1;
    mouse.y = -(event.offsetY / canvas.clientHeight) * 2 + 1;
    raycaster.setFromCamera(mouse, camera);
    const intersects = raycaster.intersectObjects(scene.children, true);
    let found = null;
    for(const hit of intersects){
        let obj = hit.object;
        while(obj){
            if(obj.userData.componentName){
                found = obj;
                break;
            }
            obj = obj.parent;
        }
        if(found) break;
    }
    if(found){
        tooltip.style.display = "block";
        tooltip.textContent = found.userData.componentName;
        tooltip.style.left = event.clientX + "px";
        tooltip.style.top = event.clientY + "px";
        canvas.style.cursor = "pointer";
    }else{
        tooltip.style.display = "none";
        canvas.style.cursor = "default";
    }
}

function connect(a, b, color) {
    createWire(a,b,color);
}

function createCircuitWires() {
    wireGroup.clear();
    function P(obj, x, y, z) {
        return new THREE.Vector3(
            obj.position.x + x,
            obj.position.y + y,
            obj.position.z + z
        );
    } 
    const batteryPlus  = P(battery,-0.8,3.5,0);
    const batteryMinus = P(battery, 0.8,3.5,0); 
    const keyLeft  = P(plugKey,-1.55,0.18,0);
    const keyRight = P(plugKey, 1.35,0.18,0);
    const keyTop    = P(plugKey, 0.0, 0.23, -1.45);
    const keyBottom = P(plugKey, 0.0,0.28, 1.45);
    const Rleft  = P(resistanceBoxR,-1.95,2.05,0);
    const Rright = P(resistanceBoxR, -1.7,2.59,-0.55);
    const rLeft  = P(resistanceBoxr,-1.75,2.63,0.53);
    const rRight = P(resistanceBoxr,-1.4,2.4,-0.45);
    const rright = P(resistanceBoxr,-1.7,2.5,-0.45);
    const xLeft  = P(resistanceBoxX,-1.7,3.0,-0.55);
    const xRight = P(resistanceBoxX, -1.75,2.63,0.53);
    const galvoLeft = P(galvanometer,0,2.0,0);
    const galvoRight = P(galvanometer,0,1.2,0);
    const lampLeft = P(lamp,-0.9,2.2,0);
    const lampRight = P(lamp,0.5,2.2,2);
    connect(
        batteryPlus,
        keyLeft,
        getWireColor("batteryPlus","plugLeft")
    );
    connect(
        batteryMinus,
        keyRight,
        getWireColor("batteryMinus","plugRight")
    );
    connect(
        keyTop,
        Rleft,
        getWireColor("plugTop","RLeft")
    );
    connect(
        keyBottom,
        rLeft,
        getWireColor("plugBottom","rLeft")
    );
    connect(
        Rright,
        rRight,
        getWireColor("RRight","rRight")
    );
    connect(
        rright,
        xRight,
        getWireColor("rRight","XRight")
    );
    connect(
        rLeft,
        galvoLeft,
        getWireColor("rLeft","galvoLeft")
    );
    connect(
        xLeft,
        galvoRight,
        getWireColor("XLeft","galvoRight")
    );
}

function animateMirror(target){
    const end = target * 3;
    function animate(){
        mirrorAngle += (end - mirrorAngle)*0.04;
        mirrorGroup.rotation.z = THREE.MathUtils.degToRad(mirrorAngle);
        updateBeam();
        const local = new THREE.Vector3(
            0,
            0.05,
            THREE.MathUtils.mapLinear(
                mirrorAngle,
                -30,
                30,
                -5.5,
                5.5
            )
        );
        hitPoint.copy( scaleBoard.localToWorld(local));
        if(Math.abs(end-mirrorAngle)>0.02){
            requestAnimationFrame(animate);
        }
    }
    animate();
}

setupBtn.onclick = function () {
    if (
        !battery ||
        !plugKey ||
        !resistanceBoxR ||
        !resistanceBoxr ||
        !resistanceBoxX ||
        !galvanometer ||
        !lamp ||
        !scaleBoard
    ) {
        return;
    }
    if (isCircuitCorrect()) {
        showPopup("Circuit connected successfully.");
        turnLamp(true);
        rSlider.disabled = false;
        RSlider.disabled = false;
        rValueBox.disabled=false;
        RValueBox.disabled=false;
        xSlider.disabled = true;
        observeBtn.disabled = false;
        insertXBtn.disabled = true;
        reverseBtn.disabled = true;
        calculateBtn.disabled = true;
    } else {
        observeBtn.disabled = true;
    }
};

resetBtn.onclick = function () {
    wireGroup.clear();
    beamMagnifier.style.display = "none";
    cmReading.innerHTML = "CM : 0.00";
    inchReading.innerHTML = "IN : 0.000";
    magnifierCtx.clearRect(
        0,
        0,
        magnifierCanvas.width,
        magnifierCanvas.height
    );
    selectedTerminal = null;
    userConnections = [];
    connections = 0;
    currentDirection = 1;
    currentDeflection = 0;
    initialDeflection = 0;
    leftReading = 0;
    rightReading = 0;
    meanReading = 0;
    galvanometerResistance = 0;
    currentK = 0;
    meanK = 0;
    trial = 1;
    figureValues = [];
    meanReadings = [];
    beamGroup.visible=false;
    lightSpot.visible=false;
    turnLamp(false);
    beamMagnifier.style.display="none";
    if (rightDeflection)
        rightDeflection.textContent = "0";
    if (meanDeflection)
        meanDeflection.textContent = "0";
    if (rValue)
        rValue.textContent = "0 Ω";
    if (RValue)
        RValue.textContent = "0 Ω";
    if (XValue)
        XValue.textContent = "0 Ω";
    if (gResistance)
        gResistance.textContent = "0 Ω";
    if (figureMerit)
        figureMerit.textContent = "0 μA/div";
    const meanFigure = document.getElementById("meanFigure");
    if (meanFigure)
        meanFigure.textContent = "0 μA/div";
    document.querySelector("#readingTable tbody").innerHTML = "";
    const meanD = document.getElementById("meanD");
    if (meanD) {
        meanD.style.display = "none";
        meanD.textContent = "Mean D =";
    }

    const tableMeanFigure = document.getElementById("tableMeanFigure");
    if (tableMeanFigure) {
        tableMeanFigure.style.display = "none";
        tableMeanFigure.textContent = "Mean Figure =";
    }
    rSlider.value = 0;
    RSlider.value = 0;
    xSlider.value = 0;
    rValueBox.value = 0;
    RValueBox.value = 0;
    XValueBox.value = 0;
    setupBtn.disabled = true;
    observeBtn.disabled = true;
    insertXBtn.disabled = true;
    reverseBtn.disabled = true;
    calculateBtn.disabled = true;
    rSlider.disabled = true;
    RSlider.disabled = true;
    xSlider.disabled = true;
    rValueBox.disabled=true;
    RValueBox.disabled=true;
    XValueBox.disabled=true; 
};

let spotDeflection = 0;    
let mirrorDeflection = 0;  

observeBtn.onclick = function () {
    const r = Number(rSlider.value);
    const R = Number(RSlider.value);
    if (!r || !R) {
        showPopup("Select r and R.", "#089b93");
        return;
    }
    if (r + R < 500) {
        showPopup("r + R must be greater than or equal to 500 Ω.", "#089b93");
        return;
    }
    if (r + R > 1000) {
        showPopup("r + R should not exceed 1000 Ω.", "#089b93");
        return;
    }
    const G = 200;
    animateMirror(0);
    updateMagnifier();
    initialDeflection = spotDeflection;
    if (initialDeflection < 0.1) {
        initialDeflection = 0.1;
    }
    mirrorDeflection = initialDeflection * 0.08;
    currentDirection = 1;
    beamGroup.visible = true;
    beam1.visible = true;
    beam2.visible = true;
    lightSpot.visible = true;
    updateBeam();
    updateMagnifier();
    animateMirror(mirrorDeflection);
    currentDeflection = spotDeflection;
    if (rightDeflection) rightDeflection.textContent = spotDeflection.toFixed(2);
    if (leftDeflection) leftDeflection.textContent = "0";
    if (rValue) rValue.textContent = r + " Ω";
    if (RValue) RValue.textContent = R + " Ω";
    rValueBox.disabled = true;
    rSlider.disabled = true;
    RValueBox.disabled = true;
    RSlider.disabled = true;
    insertXBtn.disabled = false;
    reverseBtn.disabled = false;
    XValueBox.disabled = false;
    xSlider.disabled = false;
    observeBtn.disabled = true;
};

insertXBtn.onclick=function(){
    const X=Number(XValueBox.value);
    if(X===0){
        // showPopup("Select X", "#dc3545");
        showPopup("Select X","#089b93")
        return;
    }
    const G=200;
    currentDeflection = initialDeflection * (G / (G + X));
    mirrorDeflection = currentDeflection * 0.08;
    leftReading = 0;
    rightReading = currentDeflection;
    if (leftDeflection)leftDeflection.textContent = leftReading.toFixed(2);
    if (rightDeflection)rightDeflection.textContent = rightReading.toFixed(2);
    if (XValue)XValue.textContent = X + " Ω";
    animateMirror(mirrorDeflection);
    rValueBox.disabled=true;
    rSlider.disabled=true;
    RValueBox.disabled=true;
    RSlider.disabled=true;
    XValueBox.disabled=true;
    xSlider.disabled=true;
    observeBtn.disabled = true;
    calculateBtn.disabled=false;
};

reverseBtn.onclick = function () {
    currentDirection *= -1;
    animateMirror(currentDirection * currentDeflection);
    if (currentDirection > 0) {
        rightReading = currentDeflection;
        leftReading = 0;
    } else {
        leftReading = currentDeflection;
        rightReading = 0;
    }
    if (leftDeflection)leftDeflection.textContent = leftReading.toFixed(2);
    if (rightDeflection)rightDeflection.textContent = rightReading.toFixed(2);
};

calculateBtn.onclick=function(){
    const r=Number(rSlider.value);
    const R=Number(RSlider.value);
    const X=Number(xSlider.value);
    if(X===0){
        showPopup("Insert X first","#089b93")
        return;
    }
    meanReading = (Math.abs(leftReading)+Math.abs(rightReading))/2;
    galvanometerResistance = X;
    currentK = (E * r) / ((R + r) * galvanometerResistance * meanReading);
    const kMicro = currentK * 1e6;
    if (meanDeflection) meanDeflection.textContent = meanReading.toFixed(2);
    if (gResistance)gResistance.textContent = X + " Ω";
    if (figureMerit)figureMerit.textContent = kMicro.toFixed(3) + " μA/div";
    figureValues.push(kMicro);
    meanReadings.push(meanReading);
    if (figureValues.length >= 2) {
        const meanFigure =
            figureValues.reduce((sum, value) => sum + value, 0) /
            figureValues.length;
        const meanDValue =
            meanReadings.reduce((sum, value) => sum + value, 0) /
            meanReadings.length;
        const meanDCell = document.getElementById("meanD");
        const meanFigureCell = document.getElementById("tableMeanFigure");
        meanDCell.style.display = "";
        meanFigureCell.style.display = "";
        meanDCell.textContent =
            "Mean D = " + meanDValue.toFixed(2) + " div";
        meanFigureCell.textContent =
            "Mean Figure = " + meanFigure.toFixed(3) + " μA/div";
    }
    addReadingRow(
        trial++,
        r,
        R,
        X,
        leftReading,
        rightReading,
        meanReading,
        kMicro
    );
    XValueBox.disabled=true;
    xSlider.disabled=true;
    rValueBox.disabled=true;
    rSlider.disabled=true;
    RValueBox.disabled=true;
    RSlider.disabled=true;
};

function createFloor(){
    const table = new THREE.Group();
    const top = new THREE.Mesh(
        new THREE.BoxGeometry(
            32,
            0.9,
            18
        ),
        new THREE.MeshPhysicalMaterial({
            color:0x8b5a2b,
            roughness:0.75
        })
    );
    top.position.y=-0.4;
    table.add(top);
    const legGeo=new THREE.BoxGeometry(
        0.8,
        6,
        0.8
    );
    const legMat=new THREE.MeshPhysicalMaterial({
        color:0x6d4320
    });
    const pos=[
        [-15,-3,-8],
        [15,-3,-8],
        [-15,-3,8],
        [15,-3,8]
    ];
    pos.forEach(p=>{
        const leg=new THREE.Mesh(
            legGeo,
            legMat
        );
        leg.position.set(...p);
        table.add(leg);
    });
    table.traverse(obj=>{
        if(obj.isMesh){
            obj.castShadow=true;
            obj.receiveShadow=true;
        }
    });
    scene.add(table);
}

function addLights(){
    scene.add(
        new THREE.AmbientLight(
            0xffffff,
            0.65
        )
    );
    const sun=new THREE.DirectionalLight(
        0xffffff,
        1.3
    );
    sun.position.set(
        20,
        30,
        15
    );
    sun.castShadow=true;
    sun.shadow.mapSize.width=2048;
    sun.shadow.mapSize.height=2048;
    scene.add(sun);
    const fill=new THREE.DirectionalLight(
        0xffffff,
        0.5
    );
    fill.position.set(
        -20,
        15,
        -10
    );
    scene.add(fill);
}

function createLabel(text) {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "black";
    ctx.font = "Bold 34px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 128, 32);
    const texture = new THREE.CanvasTexture(canvas);
    const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
            map: texture,
            transparent: true,
            depthTest: false
        })
    );
    sprite.scale.set(2.5, 0.6, 1);
    return sprite;
}

function createWoodLabel(text, width = 2.2, height = 0.9){
    const group = new THREE.Group();
    const plate = new THREE.Mesh(
        new THREE.BoxGeometry(width,height,0.05),
        new THREE.MeshPhongMaterial({
            color:0xf3f0dc
        })
    );
    group.add(plate);
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#f3f0dc";
    ctx.fillRect(0,0,512,256);
    ctx.fillStyle="black";
    let fontSize = 90;
    if (text.length > 10) fontSize = 60;
    if (text.length > 14) fontSize = 50;
    ctx.font = `Bold ${fontSize}px Arial`;
    ctx.textAlign="center";
    ctx.textBaseline="middle";
    ctx.fillText(text,256,128);
    const tex = new THREE.CanvasTexture(canvas);
    const front = new THREE.Mesh(
        new THREE.PlaneGeometry(width*0.95,height*0.9),
        new THREE.MeshBasicMaterial({
            map:tex,
            transparent:true
        })
    );
    front.position.z = 0.03;
    group.add(front);
    return group;
}

function clearObjects() {
    const keep = [];
    scene.children.forEach(obj => {
        if (
            obj instanceof THREE.Light ||
            obj === wireGroup
        ) {
            keep.push(obj);
        }
    });
    scene.children.slice().forEach(obj => {
        if (!keep.includes(obj)) {
            scene.remove(obj);
        }
    });
    wireGroup.clear();
    if(lightSpot){
        lightSpot.visible = false;
    }
    if(beam1){
        beam1.visible = false;
    }
    if(beam2){
        beam2.visible = false;
    }
    beamMagnifier.style.display = "none";
    createFloor();
}

function checkAllPlaced(){
    if(
        battery &&
        plugKey &&
        resistanceBoxR &&
        resistanceBoxr &&
        resistanceBoxX &&
        galvanometer &&
        lamp &&
        scaleBoard
    ){
        setupBtn.disabled = false;
        showPopup("All apparatus placed. Connect the wires.");
    }
}

placeBatteryBtn.onclick = function(){
    if(battery) return;
    battery = createBattery();
    battery.position.set(0,0,7);
    scene.add(battery);
    placeBatteryBtn.disabled=true;
    checkAllPlaced();
};

placeRBoxBtn.onclick=function(){
    if(resistanceBoxR) return;
    resistanceBoxR = createResistanceBox("R");
    resistanceBoxR.userData.left.userData.name = "RLeft";
    resistanceBoxR.userData.right.userData.name = "RRight";
    resistanceBoxR.position.set(-8.2,0,-2.8);
    resistanceBoxr = createResistanceBox("r");
    resistanceBoxr.userData.left.userData.name = "rLeft";
    resistanceBoxr.userData.right.userData.name = "rRight";
    resistanceBoxr.position.set(0.8,0,0.8);
    resistanceBoxX = createResistanceBox("X");
    resistanceBoxX.userData.left.userData.name = "XLeft";
    resistanceBoxX.userData.right.userData.name = "XRight";
    resistanceBoxX.position.set(0.5,0,-6);
    scene.add(resistanceBoxR);
    scene.add(resistanceBoxr);
    scene.add(resistanceBoxX);
    placeRBoxBtn.disabled=true;
    checkAllPlaced();
};

placePlugKeyBtn.onclick=function(){
    if(plugKey) return;
    plugKey=createPlugKey();
    plugKey.position.set(-7.2,0,4.3);
    scene.add(plugKey);
    placePlugKeyBtn.disabled=true;
    checkAllPlaced();
};

placeGalvoBtn.onclick=function(){
    if(galvanometer) return;
    galvanometer=createMirrorGalvanometer();
    galvanometer.position.set(7.2,0,-4.8);
    galvanometer.rotation.y=THREE.MathUtils.degToRad(-25);
    scene.add(galvanometer);
    placeGalvoBtn.disabled=true;
    checkAllPlaced();
};

placeLampBtn.onclick=function(){
    if(lamp) return;
    lamp=createLamp();
    turnLamp(false);  
    lamp.position.set(13.2,0,-4.8);
    lamp.rotation.y=THREE.MathUtils.degToRad(-90);
    scene.add(lamp);
    createLightBeam();
    scaleBoard=createScale();
    scaleBoard.position.set(10.2,0.1,-3.2);
    scaleBoard.rotation.y=THREE.MathUtils.degToRad(90);
    scene.add(scaleBoard);
    beamGroup.visible = false;
    lightSpot.visible = false;
    placeLampBtn.disabled=true;
    checkAllPlaced();
};

function disableExperiment(){
    rSlider.disabled = true;
    RSlider.disabled = true;
    xSlider.disabled = true;
    rValueBox.disabled=true;
    RValueBox.disabled=true;
    XValueBox.disabled=true;
    beamMagnifier.style.display = "none";
    setupBtn.disabled = true;
    observeBtn.disabled = true;
    insertXBtn.disabled = true;
    reverseBtn.disabled = true;
    calculateBtn.disabled = true;
}

disableExperiment();

function addReadingRow(
    trial,
    r,
    R,
    X,
    left,
    right,
    mean,
    figure
){
    const tbody = document.getElementById("tableBody");
    const row = document.createElement("tr");
    row.innerHTML = `
        <td>${trial}</td>
        <td>${R}</td>
        <td>${r}</td>
        <td>${left.toFixed(2)}</td>
        <td>${right.toFixed(2)}</td>
        <td>${mean.toFixed(2)}</td>
        <td>${X}</td>
        <td>${X}</td>
        <td>${X}</td>
        <td>${figure.toFixed(3)}</td>
    `;
    tbody.appendChild(row);
}

window.addEventListener("load", () => {
    const scrollContainer = document.querySelector(".simulation-scroll");
    scrollContainer.scrollLeft =
        (scrollContainer.scrollWidth - scrollContainer.clientWidth) / 2;
});

window.addEventListener("resize", () => {
    const width = canvas.parentElement.clientWidth;
    const height = canvas.parentElement.clientHeight;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(
        width,
        height
    );
});

initScene();

window.onload = () => {
     disableExperiment();
    observeBtn.disabled = true;
    insertXBtn.disabled = true;
    reverseBtn.disabled = true;
    calculateBtn.disabled = true;
};

menuBtn.addEventListener("click", function () {
    procedureModal.classList.add("show");
});

closeModal.addEventListener("click", function () {
    procedureModal.classList.remove("show");
});

procedureModal.addEventListener("click", function (e) {
    if (e.target === procedureModal) {
        procedureModal.classList.remove("show");
    }
});
