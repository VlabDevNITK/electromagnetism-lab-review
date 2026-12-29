function showPopup(message){
    const popup = document.getElementById("popup");
    popup.innerText = message;
    popup.classList.add("show");
    setTimeout(()=>{popup.classList.remove("show");},2500);
}

let scene, camera, renderer, controls;
let tube = null;
let magnet = null;
let base = null;
let tubeRimTop = null;
let tubeRimBottom = null;
let fieldLines = [];
let currentLoops = [];
let eddyGlowSphere = null;
let isDropping = false;
let simulationReady = false;
let velocity = 0;
let startTime = 0;

const canvas = document.getElementById("simscreen");
const placeMagnetVarBtn =document.getElementById("placeMagnetVarBtn");

scene = new THREE.Scene();
scene.background = new THREE.Color(0x808080);

camera = new THREE.PerspectiveCamera(45,canvas.clientWidth / 550,0.1,1000);
camera.position.set(0, 3, 13);
camera.lookAt(0, 0, 0);

renderer = new THREE.WebGLRenderer({
    canvas: canvas,
    antialias: true
});

renderer.setSize(canvas.clientWidth, 550);
renderer.setPixelRatio(window.devicePixelRatio);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

controls = new THREE.OrbitControls(camera,renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.enablePan = false;
controls.minDistance = 5;
controls.maxDistance = 18;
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

const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(20, 20),
    new THREE.MeshPhongMaterial({color: 0x444444})
);

ground.rotation.x = -Math.PI / 2;
ground.position.y = -4;
ground.receiveShadow = true;
scene.add(ground);

const platform = new THREE.Mesh(
    new THREE.CylinderGeometry(3,3,0.3,64),
    new THREE.MeshPhongMaterial({
        color: 0x2f2f2f,
        shininess: 120
    })
);
platform.position.y = -3.85;
platform.receiveShadow = true;
scene.add(platform);

const gridHelper = new THREE.GridHelper(
    12,
    24,
    0x999999,
    0x666666
);
gridHelper.position.y = -3.98;
scene.add(gridHelper);

fieldLines = [];
currentLoops = [];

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
            6,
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
            6.02,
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
    tubeGroup.position.set(0,0,0);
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
    tubeRimTop.position.y = 3;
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
        4.3,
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

function createFieldLines(){
    fieldLines.forEach(line=>{
        scene.remove(line);
    });
    fieldLines = [];
    for(let i=0;i<5;i++){
        const ring = new THREE.Mesh(
            new THREE.TorusGeometry(
                1.3 + (i * 0.18),
                0.02,
                16,
                100
            ),
            new THREE.MeshBasicMaterial({
                color: 0x00ffff,
                transparent: true,
                opacity: 0.7
            })
        );
        ring.rotation.x = Math.PI / 2;
        fieldLines.push(ring);
        scene.add(ring);
    }
}

function createCurrentLoops(){
    currentLoops.forEach(loop=>{
        scene.remove(loop);
    });
    currentLoops = [];
    if(eddyGlowSphere){
        scene.remove(eddyGlowSphere);
        eddyGlowSphere = null;
    }
    const type = tubeSelect.value;
    if(type !== "copper") return;
    const ringConfigs = [
        {
            r: 1.28,
            tube: 0.05,      
            col: 0xff9900,   
            op: 0.75
        }
    ];
    const yPositions = [];
    for(let y = 2.7; y >= -2.7; y -= 0.45){
        yPositions.push(y);
    }
    yPositions.forEach((yPos, yi)=>{
        ringConfigs.forEach((cfg, ci)=>{
            const loop = new THREE.Mesh(
                new THREE.TorusGeometry(
                    cfg.r,
                    cfg.tube,
                    24,
                    150
                ),
                new THREE.MeshBasicMaterial({
                    color: cfg.col,
                    transparent: true,
                    opacity: cfg.op,
                    depthWrite: false
                })
            );
            loop.rotation.x = Math.PI / 2;
            loop.position.y = yPos;
            loop._baseY = yPos;
            loop._ringIndex = ci;
            loop._loopIndex = yi;
            currentLoops.push(loop);
            scene.add(loop);
        });
    });
}

function animate(){
    requestAnimationFrame(animate);
    controls.update();
    if(isDropping && magnet){
        const type = tubeSelect.value;
        const strength = parseFloat(strengthSlider.value);
        const magneticFlux = strength * magnet.position.y;
        const dt = 0.1;
        const emf = Math.abs(-(magneticFlux / dt));
        const resistance = type === "copper" ? 0.5 : 100;
        const current = emf / resistance;
        const braking =current * 0.15;
        if(type === "copper"){
            const gravity = 0.01;
            velocity += gravity;
            const brakeFactor =Math.min(braking * 0.00015,0.85);
            velocity *= (1 - brakeFactor);
        }
        else{
            velocity += 0.01;
        }
        magnet.position.y -= velocity; 
        fieldLines.forEach((line,index)=>{
            line.position.y = magnet.position.y;
            line.rotation.z += 0.01;
            const scale =1 +Math.sin(Date.now()*0.005 + index) * 0.08;
            line.scale.set(
                scale,
                scale,
                scale
            );
        });
        const mY = magnet.position.y;
        const t = Date.now();
        currentLoops.forEach(loop=>{
            const dist =Math.abs(loop._baseY - mY);
            const proximity =Math.max(0,1 - dist/2.5);
            const dir =(loop._baseY > mY)? 1: -1;
            const speedMult =[0.08,0.05,0.03][loop._ringIndex] || 0.05;
            loop.rotation.z +=dir *speedMult *(0.4 + proximity*1.6);
            const baseOp =[0.95,0.75,0.50][loop._ringIndex] || 0.7;
            loop.material.opacity =baseOp *(0.3 + proximity*0.7) *(
                    0.88 +
                    Math.sin(
                        t*0.006 +
                        loop._loopIndex
                    ) * 0.12
                );
        });
        if(magnet.position.y < -2.7){
            isDropping = false;
            const time =((Date.now()-startTime)/1000).toFixed(2);
            document.getElementById("rMagnet").innerText ="Strong Bar Magnet";
            const tubeName =type === "copper" ? "Copper" : "PVC";
            document.getElementById("rTube").innerText = tubeName;
            document.getElementById("rStrength").innerText =strength;
            document.getElementById("rEmf").innerText =emf.toFixed(2) + " V";
            document.getElementById("rCurrent").innerText =current.toFixed(2) + " A";
            document.getElementById("rBrake").innerText =braking.toFixed(2);
            document.getElementById("rTime").innerText =time + " s";
            if(type === "copper"){
                document.getElementById("observation").innerHTML ="Eddy currents were produced in the copper tube. These currents opposed the magnet motion, producing electromagnetic braking.";
            }
            else{
                document.getElementById("observation").innerHTML ="PVC is non-conductive. No eddy currents were produced. The magnet experienced free-fall motion.";
            }
            showPopup("Experiment Completed");
        }
    }
    renderer.render(scene,camera);
}
animate();

strengthSlider.addEventListener("input",()=>{
    strengthValue.innerText =strengthSlider.value;
});

tubeSelect.addEventListener("change",()=>{
    if(tubeSelect.value !== ""){
        placeTubeBtn.disabled = false;
        showPopup("Tube Selected");
    }
});

placeTubeBtn.addEventListener("click",()=>{
    createTube(tubeSelect.value);
    placeTubeBtn.disabled = true;
    placeMagnetVarBtn.disabled = false;
    showPopup("Tube Placed");
});

placeMagnetVarBtn.addEventListener("click",()=>{
    createMagnet();
    simulationReady = true;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.6;
    dropBtn.disabled = false;
    placeMagnetVarBtn.disabled = true;
    showPopup("Magnet Placed");
});

dropBtn.addEventListener( "click",()=>{
    if(!magnet){
        showPopup("Place Magnet First");
        return;
    }
    velocity = 0;
    startTime = Date.now();
    isDropping = true;
    createFieldLines();
    createCurrentLoops();
    tubeSelect.disabled = true;
    strengthSlider.disabled = true;
    dropBtn.disabled = true;
    showPopup("Magnet Dropped");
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
    fieldLines.forEach(line=>scene.remove(line));
    currentLoops.forEach(loop=>scene.remove(loop));
    fieldLines = [];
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
    showPopup( "Simulation Reset");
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

window.addEventListener("resize",()=>{
    camera.aspect =canvas.clientWidth / 550;
    camera.updateProjectionMatrix();
    renderer.setSize(canvas.clientWidth,550);
});