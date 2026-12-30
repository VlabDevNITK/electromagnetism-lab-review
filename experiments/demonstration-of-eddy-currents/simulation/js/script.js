let scene, camera, renderer, controls;
let tube = null;
let magnet = null;
let base = null;
let tubeRimTop = null;
let tubeRimBottom = null;
let currentLoops = [];
let fieldArrows = [];
let fieldGroup = null;
let flowTime = 0;
let eddyGlowSphere = null;
let isDropping = false;
let simulationReady = false;
let velocity = 0;
let startTime = 0;

const canvas = document.getElementById("simscreen");
const TUBE_HEIGHT = 9;                        // change this to make the tube taller or shorter
const TUBE_BOTTOM = -3;
const TUBE_TOP = TUBE_BOTTOM + TUBE_HEIGHT;
const TUBE_MID = (TUBE_TOP + TUBE_BOTTOM) / 2;
const placeMagnetVarBtn =document.getElementById("placeMagnetVarBtn");

scene = new THREE.Scene();
scene.background = new THREE.Color(0x808080);

camera = new THREE.PerspectiveCamera(45,canvas.clientWidth / canvas.clientHeight,0.1,1000);
camera.position.set(0, 7.3, 14.8);

renderer = new THREE.WebGLRenderer({
    canvas: canvas,
    antialias: true
});

renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
renderer.setPixelRatio(window.devicePixelRatio);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

controls = new THREE.OrbitControls(camera,renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.enablePan = false;
controls.minDistance = 5;
controls.maxDistance = 30;
controls.target.set(0, 2.1, 0);
controls.update();
controls.saveState();
controls.autoRotate = false;

const ambient = new THREE.AmbientLight(0xffffff,1.8);
scene.add(ambient);

const dirLight = new THREE.DirectionalLight(0xffffff,2.2);
dirLight.position.set(5, 10, 7);
dirLight.castShadow = true;
scene.add(dirLight);

const dirLight2 = new THREE.DirectionalLight(0xffffff,1.5);
dirLight2.position.set(-5, 8, -5);
scene.add(dirLight2);

// Plain brownish-yellow lab table
const tableColour = new THREE.MeshBasicMaterial({color: 0xc9962c});
const legColour = new THREE.MeshBasicMaterial({color: 0x9c7220});
const tableTop = new THREE.Mesh(new THREE.BoxGeometry(20, 0.5, 13), tableColour);
tableTop.position.y = -3.67;          // top surface touches the tube base
scene.add(tableTop);
[[-9.3,-5.8],[9.3,-5.8],[-9.3,5.8],[9.3,5.8]].forEach(([x,z])=>{
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.8, 4, 0.8), legColour);
    leg.position.set(x, -5.9, z);
    scene.add(leg);
});

const clock = new THREE.Clock();
const tubeSelect =document.getElementById("tubeSelect");
const strengthSlider =document.getElementById("strengthSlider");
const placeTubeBtn =document.getElementById("placeTubeBtn");
const dropBtn =document.getElementById("dropBtn");
const resetBtn =document.getElementById("resetBtn");
tubeSelect.disabled = false;
placeTubeBtn.disabled = true;
placeMagnetVarBtn.disabled = true;
dropBtn.disabled = true;
const strengthNumber = document.getElementById("strengthNumber");
strengthNumber.value = strengthSlider.value;
strengthSlider.addEventListener("input", () => {
    strengthNumber.value = strengthSlider.value;
});
strengthNumber.addEventListener("input", () => {
    strengthSlider.value = strengthNumber.value;
});

function createTube(type){
    if(tube) scene.remove(tube);
    if(base) scene.remove(base);
    if(tubeRimTop) scene.remove(tubeRimTop);
    if(tubeRimBottom) scene.remove(tubeRimBottom);
    const tubeGroup = new THREE.Group();
    let material;
    let rimColor;
    if(type === "copper"){
        material = new THREE.MeshPhysicalMaterial({
            color: 0xC67C3B,
            emissive: 0x5A2D0C,
            emissiveIntensity: 0.4,
            transparent: true,
            opacity: 0.55,
            transmission: 0.7,
            thickness: 0.6,
            roughness: 0.15,
            metalness: 0.8,
            clearcoat: 1,
            clearcoatRoughness: 0.05,
            side: THREE.DoubleSide
        });
        rimColor = 0xD68A43;
    }
    else{
        material = new THREE.MeshPhysicalMaterial({
            color: 0xD0D0D0,
            transparent: true,
            opacity: 0.55,
            roughness: 0.45,
            metalness: 0.1,
            clearcoat: 0.5,
            side: THREE.DoubleSide
        });
        rimColor = 0xE0E0E0;
    }
    const outerTube = new THREE.Mesh(
        new THREE.CylinderGeometry(
            0.95,
            0.95,
            TUBE_HEIGHT,
            64,
            1,
            true
        ),material
    );
    outerTube.castShadow = true;
    outerTube.receiveShadow = true;
    tubeGroup.add(outerTube);
    const innerTube = new THREE.Mesh(
        new THREE.CylinderGeometry(
            0.78,
            0.78,
            TUBE_HEIGHT + 0.02,
            64,
            1,
            true
        ),
        new THREE.MeshPhysicalMaterial({
            color: 0x111111,
            transparent: true,
            opacity: 0.10,
            side: THREE.BackSide
        })
    );
    tubeGroup.add(innerTube);
    tubeGroup.position.set(0,TUBE_MID,0);
    tube = tubeGroup;
    scene.add(tube);
    tubeRimTop = new THREE.Mesh(
        new THREE.TorusGeometry(
            0.86,
            0.11,
            32,
            120
        ),
        new THREE.MeshPhysicalMaterial({
            color: rimColor,
            metalness: 1,
            roughness: 0.15,
            clearcoat: 1,
            clearcoatRoughness: 0.05
        })
    );
    tubeRimTop.rotation.x = Math.PI / 2;
    tubeRimTop.position.y = TUBE_TOP;
    scene.add(tubeRimTop);
    tubeRimBottom = new THREE.Mesh(
        new THREE.TorusGeometry(
            0.86,
            0.11,
            32,
            120
        ),
        new THREE.MeshPhysicalMaterial({
            color: rimColor,
            metalness: 1,
            roughness: 0.15,
            clearcoat: 1,
            clearcoatRoughness: 0.05
        })
    );
    tubeRimBottom.rotation.x = Math.PI / 2;
    tubeRimBottom.position.y = -3;
    scene.add(tubeRimBottom);
    base = new THREE.Mesh(
        new THREE.CylinderGeometry(
            1.35,
            1.35,
            0.35,
            64
        ),
        new THREE.MeshStandardMaterial({
            color: 0x000000,
            roughness: 0.9,
            metalness: 0.05
        })
    );
    base.position.y = -3.25;
    base.castShadow = true;
    base.receiveShadow = true;
    scene.add(base);
}

function createMagnet(){
    if(magnet)
        scene.remove(magnet);
    magnet = new THREE.Group();
    const north = new THREE.Mesh(
        new THREE.CylinderGeometry(
            0.45,
            0.45,
            0.5,
            32
        ),
        new THREE.MeshPhongMaterial({
            color: 0xff0000
        })
    );
    north.position.y = 0.25;
    const south = new THREE.Mesh(
        new THREE.CylinderGeometry(
            0.45,
            0.45,
            0.5,
            32
        ),
        new THREE.MeshPhongMaterial({
            color: 0x2563eb
        })
    );
    south.position.y = -0.25;
    magnet.add(north);
    magnet.add(south);
    magnet.position.set(
        0,
        TUBE_TOP + 1.3,
        0
    );
    magnet.traverse(obj=>{
        if(obj.isMesh){
            obj.castShadow = true;
            obj.receiveShadow = true;
        }
    });
    scene.add(magnet);
}

// Dipole field lines: they leave the North pole (red) and enter the South pole (blue)
function createFieldLines(){
    fieldArrows = [];
    fieldGroup = new THREE.Group();
    magnet.add(fieldGroup);
    const material = new THREE.MeshBasicMaterial({color: 0x00ffff, transparent: true, opacity: 0.8});
    const up = new THREE.Vector3(0, 1, 0);
    [1.4, 2.2, 3.2].forEach(size=>{
        const start = Math.asin(Math.sqrt(0.5 / size));
        for(let k = 0; k < 6; k++){
            const phi = k * Math.PI / 3;
            const points = [];
            for(let i = 0; i <= 40; i++){
                const a = start + (Math.PI - 2 * start) * i / 40;
                const r = size * Math.pow(Math.sin(a), 2);
                points.push(new THREE.Vector3(
                    r * Math.sin(a) * Math.cos(phi), r * Math.cos(a), r * Math.sin(a) * Math.sin(phi)));
            }
            const curve = new THREE.CatmullRomCurve3(points);
            const line = new THREE.Mesh(new THREE.TubeGeometry(curve, 60, 0.015, 6, false), material);
            const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 10), material);
            arrow.userData = {curve, offset: k / 6};
            fieldArrows.push(arrow);
            fieldGroup.add(line, arrow);  // inside the magnet, so they move with it
        }
    });
}

// Lenz's law with the South pole leading (seen from above):
// below the magnet = clockwise, above the magnet = anticlockwise
const CLOCKWISE = 0xffd400;
const ANTICLOCKWISE = 0x39ff14;

function createCurrentLoops(){
    removeCurrentLoops();
    const conducting = tubeSelect.value === "copper";
    const up = new THREE.Vector3(0, 1, 0);
    for(let y = TUBE_TOP - 0.4; y > TUBE_BOTTOM; y -= 0.8){
        const material = new THREE.MeshBasicMaterial({transparent: true, depthWrite: false});
        const loop = new THREE.Group();
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.035, 12, 100), material);
        ring.rotation.x = Math.PI / 2;
        loop.add(ring);
        const arrows = [];
        for(let i = 0; i < 4; i++){
            const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.36, 12), material);
            arrows.push(arrow);
            loop.add(arrow);
        }
        loop.position.y = y;
        arrows.forEach(a=>a.visible = conducting);
        loop.userData = {material, arrows, angle: 0, up, conducting};
        loop.visible = false;
        currentLoops.push(loop);
        scene.add(loop);
    }
}

function removeCurrentLoops(){
    currentLoops.forEach(loop=>scene.remove(loop));
    currentLoops = [];
}

function updateCurrentLoops(magnetY){
    currentLoops.forEach(loop=>{
        const data = loop.userData;
        const gap = loop.position.y - magnetY;
        const strength = 1 - Math.abs(gap) / 2.8;
        loop.visible = strength > 0 && Math.abs(gap) > 0.3;
        if(!loop.visible) return;
        const dir = gap < 0 ? 1 : -1;          // 1 = clockwise, -1 = anticlockwise
        data.material.color.setHex(!data.conducting ? 0xffffff : dir === 1 ? CLOCKWISE : ANTICLOCKWISE);
        data.material.opacity = 0.35 + 0.65 * strength;
        data.angle += dir * 0.05;
        data.arrows.forEach((arrow, i)=>{
            const a = data.angle + i * Math.PI / 2;
            arrow.position.set(1.08 * Math.cos(a), 0, 1.08 * Math.sin(a));
            arrow.quaternion.setFromUnitVectors(data.up,
                new THREE.Vector3(-Math.sin(a) * dir, 0, Math.cos(a) * dir));
        });
    });
}

// Field lines and arrows move only while the magnet is being dropped
function updateFieldArrows(){
    if(isDropping && fieldGroup){
        flowTime += 0.003;
        fieldGroup.rotation.y += 0.008;
    }
    const up = new THREE.Vector3(0, 1, 0);
    fieldArrows.forEach(arrow=>{
        const u = (flowTime + arrow.userData.offset) % 1;
        arrow.position.copy(arrow.userData.curve.getPointAt(u));
        arrow.quaternion.setFromUnitVectors(up, arrow.userData.curve.getTangentAt(u));
    });
}

// ---------- popups ----------
const style = document.createElement("style");
style.textContent = `
#guide{position:absolute;inset:0;display:none;align-items:center;justify-content:center;pointer-events:none;z-index:9000}
.card{background:#089b93;color:#fff;border:2px solid #fff;border-radius:12px;padding:18px;box-shadow:0 10px 30px rgba(0,0,0,.35);line-height:1.5}
.card h4{color:#fff;font-size:17px;margin-bottom:6px}
.card p{color:#fff}
#guide .card{width:min(380px,90vw);text-align:center}
#explain{position:absolute;right:10px;top:50%;transform:translateY(-50%);width:min(220px,45%);padding:12px;display:none;pointer-events:none;z-index:5}
#explain h4{font-size:15px}
#explain p,#explain b{color:#fff !important;font-size:13px}
#colourKey{position:absolute;left:10px;bottom:10px;display:none;background:rgba(0,0,0,.7);color:#fff;border-radius:8px;padding:8px 12px;font-size:13px;line-height:1.8;pointer-events:none}`;
document.head.appendChild(style);

const guide = document.createElement("div");
guide.id = "guide";
const explainBox = document.createElement("div");
explainBox.id = "explain";
explainBox.className = "card";
canvas.parentElement.appendChild(guide);
canvas.parentElement.appendChild(explainBox);

const explainLabel = document.createElement("label");
explainLabel.style.cssText = "position:absolute;right:10px;top:10px;z-index:10;display:flex;align-items:center;gap:6px;" +
    "background:#087f78;color:#fff;padding:6px 10px;border-radius:6px;font-size:13px;cursor:pointer;";
explainLabel.innerHTML = '<input type="checkbox" id="explainToggle" autocomplete="off"> Show explanation';
canvas.parentElement.appendChild(explainLabel);
const explainToggle = explainLabel.querySelector("input");
explainToggle.addEventListener("change", ()=>{
    if(explainToggle.checked) return;
    clearTimeout(explainTimer);
    explainBox.style.display = "none";
    paused = false;
});      // sits on the side of the simulation

// colour key, bottom left of the simulation
const colourKey = document.createElement("div");
colourKey.id = "colourKey";
canvas.parentElement.appendChild(colourKey);

function showColourKey(){
    const row = (colour, text)=> `<div><b style="color:${colour}">&#9632;</b> ${text}</div>`;
    colourKey.innerHTML = row("#00ffff", "Blue: magnetic field") + (tubeSelect.value === "copper"
        ? row("#ffd400", "Yellow: eddy current below (clockwise)") +
          row("#39ff14", "Green: eddy current above (anticlockwise)")
        : row("#ffffff", "White: electric field (no current)"));
    colourKey.style.display = "block";
}

const POPUP_SECONDS = 4;      // step popups
const EXPLAIN_SECONDS = 6;    // explanations during the drop
let guideTimer, explainTimer;

function showGuide(step, text){
    clearTimeout(guideTimer);
    guide.innerHTML = `<div class="card"><h4>Step ${step} of 4</h4><p>${text}</p></div>`;
    guide.style.display = "flex";
    guideTimer = setTimeout(()=> guide.style.display = "none", POPUP_SECONDS * 1000);
}

// closes on its own; the magnet waits while it is open
function showExplain(title, lines){
    if(!explainToggle.checked) return;
    clearTimeout(explainTimer);
    explainBox.innerHTML = `<h4>${title}</h4>` + lines.map(t=>`<p>${t}</p>`).join("");
    explainBox.style.display = "block";
    explainTimer = setTimeout(()=>{
        explainBox.style.display = "none";
        paused = false;
    }, EXPLAIN_SECONDS * 1000);
}

// Wording follows section 6.3 (Theory) of the lab manual
function stageText(i){
    if(tubeSelect.value === "copper"){
        return [
            ["Magnet enters", ["The magnetic field inside the copper is <b>changing</b>.",
                "This creates circular currents, called <b>eddy currents</b>."]],
            ["Inside the tube", ["Eddy currents <b>oppose</b> the magnet's motion (Lenz's law).",
                "So the magnet <b>falls slowly</b>."]],
            ["Near the bottom", ["Currents above the magnet <b>pull it back</b>.",
                "The lost energy becomes a little <b>heat</b> in the copper."]]
        ][i];
    }
    return [
        ["Magnet enters", ["PVC does <b>not conduct</b> electricity.",
            "So <b>no eddy currents</b> form."]],
        ["Inside the tube", ["Nothing opposes the magnet.", "It <b>speeds up</b> due to gravity."]],
        ["Near the bottom", ["The magnet <b>falls freely</b>, much faster than in copper."]]
    ][i];
}

// ---------- motion ----------
const STOPS = [TUBE_TOP - 0.2, TUBE_MID, TUBE_BOTTOM + 1.2];
let paused = false;
let stage = 0;

function showResults(strength){
    const copper = tubeSelect.value === "copper";
    const set = (id, text)=> document.getElementById(id).innerText = text;
    // Lab manual section 6.3:  emf = -dPhi/dt   and   I = emf / R
    // Assumed apparatus (not given in the manual):
    const a = 0.01;                        // tube radius, m
    const L = 1;                           // tube length, m
    const m = 1.0 * strength / 100;        // magnet's magnetic moment, A m^2
    const R = 1.07e-4;                     // 1 cm tall, 1 mm thick copper ring, ohm
    // copper: steady speed (5.58 s at strength 100). PVC: free-fall speed half way down
    const time = copper ? 5.58 * Math.pow(strength / 100, 2) : Math.sqrt(2 * L / 9.81);
    const speed = copper ? L / time : Math.sqrt(2 * 9.81 * L / 2);
    // flux through a ring at distance z:  Phi = (mu0 m a^2 / 2) / (a^2 + z^2)^1.5
    // emf = -dPhi/dt = -(dPhi/dz) x speed, which is largest at z = a/2
    const mu0 = 4 * Math.PI * 1e-7;
    const z = a / 2;
    const dPhiDz = 1.5 * mu0 * m * a * a * z / Math.pow(a * a + z * z, 2.5);
    const emf = dPhiDz * speed;            // peak value, V
    const current = copper ? emf / R : 0;  // PVC: R is practically infinite
    set("rMagnet", "Strong Bar Magnet");
    set("rTube", copper ? "Copper" : "PVC");
    set("rStrength", strength);
    set("rEmf", (emf * 1000).toFixed(2) + " mV");
    set("rCurrent", current.toFixed(2) + " A");
     const brakeForce = emf * current / speed;      // N, peak value
    set("rBrake", copper ? "Opposes motion at " + brakeForce.toFixed(3) + " N" : "None (0 N)");
    // set("rBrake", copper ? "Opposes motion at" : "None");
    set("rTime", time.toFixed(2) + " s");
    set("observation", (copper
        ? "Eddy currents were produced in the copper tube. These currents opposed the magnet motion, producing electromagnetic braking."
        : "No eddy currents were produced in the PVC tube. The magnet fell freely without electromagnetic braking.") +
        " (Peak values: emf = -dΦ/dt, I = emf/R.)");
    showExplain("Finished", [copper ? "Magnet stopped, so the current stops." : "No current was formed.",
        "Click <b>Reset</b> to try again."]);
}

function animate(){
    requestAnimationFrame(animate);
    const frames = Math.min(clock.getDelta(), 0.05) * 60;
    updateFieldArrows();
    controls.update();

    if(isDropping && magnet){
        const strength = parseFloat(strengthSlider.value);
        if(!paused){
            velocity += 0.0012 * frames;
            if(tubeSelect.value === "copper"){
                velocity = Math.min(velocity, 0.015 * Math.pow(100 / strength, 2));
            }
            magnet.position.y -= velocity * frames;

            // skip stops already passed while the box was unticked
            while(!explainToggle.checked && stage < STOPS.length && magnet.position.y <= STOPS[stage]) stage++;
            if(stage < STOPS.length && magnet.position.y <= STOPS[stage]){
                magnet.position.y = STOPS[stage];
                paused = true;
                const [title, lines] = stageText(stage);
                showExplain(title, lines);
                stage++;
            }
            else if(magnet.position.y <= -2.7){
                magnet.position.y = -2.7;
                isDropping = false;
                removeCurrentLoops();
                showResults(strength);
            }
        }
        if(isDropping) updateCurrentLoops(magnet.position.y);
    }
    renderer.render(scene,camera);
}
animate();

tubeSelect.addEventListener("change",()=>{
    if(tubeSelect.value !== ""){
        placeTubeBtn.disabled = false;
        showGuide(2, "Click <b>Place Tube</b>.");
    }
});

placeTubeBtn.addEventListener("click",()=>{
    createTube(tubeSelect.value);
    placeTubeBtn.disabled = true;
    placeMagnetVarBtn.disabled = false;
    tubeSelect.disabled = true;
    showGuide(3, "Choose strength, then click <b>Place Magnet</b>.");
});

placeMagnetVarBtn.addEventListener("click",()=>{
    const strength = Math.min(150, Math.max(50, parseFloat(strengthNumber.value) || 100));
    strengthNumber.value = strengthSlider.value = strength;
    strengthNumber.disabled = strengthSlider.disabled = true;
    createMagnet();
    simulationReady = true;
    dropBtn.disabled = false;
    placeMagnetVarBtn.disabled = true;
    showGuide(4, "Click <b>Drop Magnet</b> and watch.");
});

dropBtn.addEventListener( "click",()=>{
    if(!magnet){
        return;
    }
    velocity = 0;
    startTime = Date.now();
    isDropping = true;
    createFieldLines();
    createCurrentLoops();
    showColourKey();
    paused = false;
    stage = 0;
    guide.style.display = "none";
    tubeSelect.disabled = true;
    strengthSlider.disabled = true;
    dropBtn.disabled = true;
});

resetBtn.addEventListener("click",()=>{
    if(magnet)
        scene.remove(magnet);
    if(tube)
        scene.remove(tube);
    if(base)
        scene.remove(base);
    if(tubeRimTop)
        scene.remove(tubeRimTop);
    if(tubeRimBottom)
        scene.remove(tubeRimBottom);
    if(eddyGlowSphere){
        scene.remove(eddyGlowSphere);
        eddyGlowSphere = null;
    }
    clearTimeout(explainTimer);
    explainBox.style.display = "none";
    paused = false;
    colourKey.style.display = "none";
    controls.reset();                 // back to the starting view
    fieldArrows = [];
    fieldGroup = null;
    strengthNumber.disabled = false;
    currentLoops.forEach(loop=>scene.remove(loop));
    currentLoops = [];
    tube = null;
    magnet = null;
    base = null;
    isDropping = false;
    simulationReady = false;
    controls.autoRotate = false;
    velocity = 0;
    document.getElementById("rMagnet").innerText = "-";
    document.getElementById("rTube").innerText = "-";
    document.getElementById("rStrength").innerText = "0";
    document.getElementById("rEmf").innerText = "0";
    document.getElementById( "rCurrent").innerText = "0";
    document.getElementById("rBrake").innerText = "0";
    document.getElementById("rTime").innerText = "0 s";
    document.getElementById("observation").innerText ="Waiting for experiment...";
    tubeSelect.value = "";
    tubeSelect.disabled = false;
    placeMagnetVarBtn.disabled = true;
    strengthSlider.value = 100;
    strengthSlider.disabled = false;
    strengthNumber.value = 100;
    placeTubeBtn.disabled = true;
    dropBtn.disabled = true;
    showGuide(1, "Select a tube in <b>Variables</b>.");
});

document.getElementById("menuBtn").addEventListener("click",()=>{
    document.getElementById("procedureModal").classList.add("open");
});

document.getElementById("closeModal").addEventListener("click",()=>{
    document.getElementById("procedureModal").classList.remove("open");
});

window.addEventListener("click",(e)=>{
    if(e.target.id ==="procedureModal"){
        document.getElementById("procedureModal").classList.remove("open");
    }
});

new ResizeObserver(()=>{
    camera.aspect = canvas.clientWidth / canvas.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
}).observe(canvas);

showGuide(1, "Select a tube in <b>Variables</b>.");