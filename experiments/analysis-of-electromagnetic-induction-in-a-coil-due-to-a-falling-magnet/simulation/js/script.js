const heightSlider = document.getElementById("heightSlider");
const heightValue = document.getElementById("heightValue");
const heightInput = document.getElementById("heightInput");

heightSlider.addEventListener("input", () => {
    heightInput.value = heightSlider.value;
});

heightInput.addEventListener("input", () => {
    heightSlider.value = heightInput.value;
});

const canvas =document.getElementById("simscreen");
const placeSetupBtn = document.getElementById("placeSetupBtn");
const dropBtn = document.getElementById("dropBtn");
const reverseBtn = document.getElementById("reverseBtn");
const resetBtn = document.getElementById("resetBtn");
const circuitResistance = 10; // ohm
const rHeight = document.getElementById("rHeight");
const rVelocity = document.getElementById("rVelocity");
const rEntryEMF = document.getElementById("rEntryEMF");
const rExitEMF = document.getElementById("rExitEMF");
const rDeflection = document.getElementById("rDeflection");
const rPole = document.getElementById("rPole");
const observation = document.getElementById("observation");

let scene;
let camera;
let renderer;
let controls;
let stand;
let clampArm;
let guideTube;
let solenoid;
let magnet;
let galvanometer;
let galvanometerNeedle;
let leftWire;
let rightWire;
let leftTerminal;
let rightTerminal;

initScene();

function initScene(){
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x8a8a8a);
    camera = new THREE.PerspectiveCamera(
        45,
        canvas.clientWidth / canvas.clientHeight,
        0.1,
        1000
    );
    camera.position.set(14,8,16);
    renderer = new THREE.WebGLRenderer({
        canvas,
        antialias:true
    });
    const width = canvas.parentElement.clientWidth;
    const height = canvas.parentElement.clientHeight;
    renderer.setSize(width,height);
    camera.aspect = width/height;
    camera.updateProjectionMatrix();
    controls = new THREE.OrbitControls(
        camera,
        renderer.domElement
    );
    controls.target.set(1,0,0);
    controls.update();
    addLights();
    createFloor();   
    animate();
}

function addLights(){
    const ambient =new THREE.AmbientLight(0xffffff,1.2);
    scene.add(ambient);
    const d1 =new THREE.DirectionalLight(0xffffff,1.3);
    d1.position.set(10,15,10);
    scene.add(d1);
    const d2 =new THREE.DirectionalLight(0xffffff,0.5);
    d2.position.set(-10,5,-5);
    scene.add(d2);
}

placeSetupBtn.onclick =function(){
    clearObjects();
    createBase();
    createFloor();
    createStand();
    createClamp();
    createTube();
    createSolenoid();
    createMagnet();
    createGalvanometer();
    createWires();
    dropBtn.disabled=false;
    reverseBtn.disabled=false;
};

function createBase(){
    const wood = new THREE.Mesh(
        new THREE.BoxGeometry(14,0.5,5),
        new THREE.MeshPhongMaterial({
            color:0x1a1a1a,
            shininess:10
        })
    );
    wood.position.set(1,-4,0);
    scene.add(wood);
    const sheet = new THREE.Mesh(
        new THREE.PlaneGeometry(12,4),
        new THREE.MeshPhongMaterial({
            color:0xffffff,
            side:THREE.DoubleSide
        })
    );
    sheet.rotation.x = -Math.PI/2;
    sheet.position.set(1,-3.73,0);
    scene.add(sheet);
}

function createFloor(){
    const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(40,40),
        new THREE.MeshPhongMaterial({
            color:0xf5f5f5,
            transparent:true,
            opacity:0.45,
            side:THREE.DoubleSide
        })
    );
    const grid = new THREE.GridHelper(
        40,
        40,
        0xd0c7b8,
        0xe6ddd0
    );
    grid.position.y = -4.28;
    scene.add(grid);
    floor.rotation.x = -Math.PI/2;
    floor.position.y = -4.3;
    scene.add(floor);
}

function createStand(){
    stand =new THREE.Mesh(
        new THREE.CylinderGeometry(
            0.08,
            0.08,
            8,
            32
        ),        
        new THREE.MeshPhongMaterial({color:0x111111})
    );
    stand.position.set(-4,0,0);
    scene.add(stand);
}

function createClamp(){
    clampArm =new THREE.Mesh(
        new THREE.BoxGeometry(
            2,        
            0.12,        
            0.12
        ),
        new THREE.MeshPhongMaterial({color:0x111111})
    );
    clampArm.position.set(-3.2,2.9,0);
    scene.add(clampArm);
}

function createTube(){
    const geo =new THREE.CylinderGeometry(
        0.35,    
        0.35,
        7,
        64
    );
    const mat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.18,
        roughness: 0.05,
        metalness: 0,
        transmission: 1.0,
        clearcoat: 1.0,
        clearcoatRoughness: 0.02
    });
    guideTube =new THREE.Mesh(geo,mat);
    guideTube.position.y=-0.2;
    guideTube.position.set(-2, 1.3, 0);
    const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(geo),
        new THREE.LineBasicMaterial({color:0x999999})
    );
    guideTube.add(edges);
    scene.add(guideTube);
}

let coilStartPoint;
let coilEndPoint;

function createSolenoid(){
    const pts=[];
    const radius = 0.43;   
    const turns = 20;      
    const height =4.9;  
    for(let i=0;i<=turns*60;i++){
        const t=(i/(turns*40))*Math.PI*2*turns;
        pts.push(
            new THREE.Vector3(
                Math.cos(t)*radius,
                -height/2+(i/(turns*40))*height,
                Math.sin(t)*radius
            )
        );
    }
    coilStartPoint = pts[0].clone();
    coilEndPoint   = pts[pts.length - 1].clone();
    coilStartPoint.x -= 2;
    coilEndPoint.x -= 2;
    const curve=new THREE.CatmullRomCurve3(pts);
    solenoid = new THREE.Mesh(
        new THREE.TubeGeometry(
            curve,
            1200,
            0.05,
            12,
            false
        ),
        new THREE.MeshStandardMaterial({
            color:0xb87333,
            metalness:0.85,
            roughness:0.25
        })
    );
    solenoid.position.set(-2, 0.15, 0);
    coilStartPoint.y += 0.15;
    coilEndPoint.y += 0.15;
    scene.add(solenoid);
    leftTerminal = new THREE.Mesh(
        new THREE.SphereGeometry(
            0.06,
            16,
            16
        ),
        new THREE.MeshPhongMaterial({
            color:0x000000
        })
    );
    leftTerminal.position.copy(coilStartPoint);
    scene.add(leftTerminal);
    rightTerminal = new THREE.Mesh(
        new THREE.SphereGeometry(
            0.06,
            16,
            16
        ),
        new THREE.MeshPhongMaterial({
            color:0xff0000
        })
    );
    rightTerminal.position.copy(coilEndPoint);
    scene.add(rightTerminal);
}

function createMagnet(){
    magnet =new THREE.Group();
    const north =new THREE.Mesh(
        new THREE.CylinderGeometry(
            0.22,
            0.22,
            0.8,
            32
        ),
        new THREE.MeshPhongMaterial({color:0xff0000})
    );
    north.position.y=0.4;
    const south =new THREE.Mesh(
        new THREE.CylinderGeometry(
            0.22,
            0.22,
            0.8,
            32
        ),
        new THREE.MeshPhongMaterial({color:0x0044ff})
    );
    south.position.y=-0.4;
    magnet.add(north);
    magnet.add(south);
    magnet.position.set(-2,5.5,0);
    scene.add(magnet);
}

function createGalvanometer(){
    galvanometer = new THREE.Group();
    const body = new THREE.Mesh(
        new THREE.BoxGeometry(4.4,3.2,1.2),
        new THREE.MeshPhongMaterial({
            color:0x444444
        })
    );
    galvanometer.add(body);
    const face = new THREE.Mesh(
        new THREE.BoxGeometry(
            3.6,
            2.4,
            0.05
        ),
        new THREE.MeshPhongMaterial({
            color:0xffffff
        })
    );
    face.position.z = 0.63;
    galvanometer.add(face);
    const centerY = -0.15;
    const radius  = 0.9;//0.75
    const pts=[];
    for(let a=-90;a<=90;a++){
        const r=THREE.MathUtils.degToRad(a);
        pts.push(
            new THREE.Vector3(
                Math.sin(r)*radius,
                Math.cos(r)*radius+centerY,
                0.66//0.62
            )
        );
    }
    galvanometer.add(
        new THREE.Line(
            new THREE.BufferGeometry().setFromPoints(pts),
            new THREE.LineBasicMaterial({color:0x000000})
        )
    );
    for(let a=-90;a<=90;a+=2){
        const r=THREE.MathUtils.degToRad(a);
        let len = 0.08;
        if(a % 30 === 0){
            len = 0.22;     
        }
        else if(a % 10 === 0){
            len = 0.14;     
        }
        const p1=new THREE.Vector3(
            Math.sin(r)*(radius-len),
            Math.cos(r)*(radius-len)+centerY,
            0.67
        );
        const p2=new THREE.Vector3(
            Math.sin(r)*radius,
            Math.cos(r)*radius+centerY,
            0.67
        );
        galvanometer.add(
            new THREE.Line(
                new THREE.BufferGeometry().setFromPoints([p1,p2]),
                new THREE.LineBasicMaterial({color:0x000000})
            )
        );
    }
    galvanometerNeedle = new THREE.Mesh(
        new THREE.BoxGeometry(
            0.05,
            1.05,
            0.03
        ),
        new THREE.MeshPhongMaterial({
            color:0xff0000
        })
    );
    galvanometerNeedle.geometry.translate(
        0,
        0.5,
        0
    );
    galvanometerNeedle.position.set(
        0,
        centerY,
        0.65
    );
    galvanometer.add(galvanometerNeedle);
    const hub = new THREE.Mesh(
        new THREE.CircleGeometry(
            0.08,
            20
        ),
        new THREE.MeshBasicMaterial({
            color:0x000000
        })
    );
    hub.position.set(
        0,
        centerY,
        0.66
    );
    galvanometer.add(hub);
    const labels = [
        [30,-90],
        [20,-61],
        [10,-31],
        [0,0],
        [10,31],
        [20,61],
        [30,90]
    ];
    labels.forEach(([value,angle])=>{
        const r = THREE.MathUtils.degToRad(angle);
        addScaleText(
            String(value),
            Math.sin(r)*1.00,
            Math.cos(r)*1.00 + centerY,
            0.18
        );
    });
    addScaleText(
        "G",
        0,
        -0.85,
        0.40
    );
    const negativeTerminal = new THREE.Mesh(
        new THREE.CylinderGeometry(
            0.08,
            0.08,
            0.20,
            20
        ),
        new THREE.MeshPhongMaterial({
            color:0x000000
        })
    );
    negativeTerminal.rotation.x = Math.PI/2;
    negativeTerminal.position.set(
        -1.0,
        -1.45,
        0.58
    );
    galvanometer.add(negativeTerminal);
    const positiveTerminal = new THREE.Mesh(
        new THREE.CylinderGeometry(
            0.08,
            0.08,
            0.20,
            20
        ),
        new THREE.MeshPhongMaterial({
            color:0xff0000
        })
    );
    positiveTerminal.rotation.x = Math.PI/2;
    positiveTerminal.position.set(
        1.0,
        -1.45,
        0.58
    );
    galvanometer.add(positiveTerminal);
    addScaleText("-", -1.0, -1.75, 0.20);
    addScaleText("+",  1.0, -1.75, 0.20);
    galvanometer.position.set(
        1.5,//4.8
        -1.9,
        0
    );
    scene.add(galvanometer);
}

function addScaleText(text,x,y,size=0.25){
    const canvas=document.createElement("canvas");
    canvas.width=256;
    canvas.height=128;
    const ctx=canvas.getContext("2d");
    ctx.fillStyle="black";
    ctx.font="bold 60px Arial";
    ctx.textAlign="center";
    ctx.fillText(text,128,80);
    const texture=new THREE.CanvasTexture(canvas);
    const sprite=new THREE.Sprite(
        new THREE.SpriteMaterial({
            map:texture
        })
    );
    sprite.scale.set(
        size*2,
        size,
        1
    );
    sprite.position.set(
        x,
        y,
        0.67
    );
    galvanometer.add(sprite);
}

function createWires(){
    const negWorld = new THREE.Vector3(
        galvanometer.position.x - 1.0,
        galvanometer.position.y - 1.45,
        galvanometer.position.z + 0.58
    );
    const posWorld = new THREE.Vector3(
        galvanometer.position.x + 1.0,
        galvanometer.position.y - 1.45,
        galvanometer.position.z + 0.65
    );
    const leftCurve = new THREE.CatmullRomCurve3([
        leftTerminal.position.clone(),
        new THREE.Vector3(-1.4,-1.8,0.3),
        new THREE.Vector3(0.0,-2.4,1.0),
        negWorld
    ]);
    const rightCurve = new THREE.CatmullRomCurve3([
        rightTerminal.position.clone(),
        new THREE.Vector3(-1.4,2.2,0.3),
        new THREE.Vector3(0.5,1.0,1.2),
        posWorld
    ]);
    leftWire = new THREE.Mesh(
        new THREE.TubeGeometry(leftCurve,120,0.03,10,false),
        new THREE.MeshPhongMaterial({color:0x000000})
    );
    rightWire = new THREE.Mesh(
        new THREE.TubeGeometry(rightCurve,120,0.03,10,false),
        new THREE.MeshPhongMaterial({color:0xff0000})
    );
    scene.add(leftWire);
    scene.add(rightWire);
}

function clearObjects(){
    while(scene.children.length>2){
        scene.remove(scene.children[2]);
    }
}

function animate(){ 
    requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene,camera);
}

window.addEventListener("resize", () => {
    const width = canvas.parentElement.clientWidth;
    const height = canvas.parentElement.clientHeight;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
});

let isDropping=false;
let poleDirection="north";
const g=9.81;

reverseBtn.onclick=function(){
    if(!magnet) return;
    poleDirection=poleDirection==="north"?"south":"north";
    magnet.rotation.z+=Math.PI;
    showObservation("Magnet reversed. Opposite pole will enter coil first.");
};

resetBtn.onclick=function(){
    location.reload();
};

dropBtn.onclick=function(){
    if(!magnet) return;
    if(isDropping) return;
    startExperiment();
};

function startExperiment() {
    isDropping = true;
    magnet.position.set(0, 3.5, 0);
    if (galvanometerNeedle) {
        galvanometerNeedle.rotation.z = 0;
    }
    const dropHeight =Number(heightSlider.value);
    const h =dropHeight / 100;
    const velocity = Math.sqrt(2 * g * h);
    const turns = 300;
    const coilLength = 4.1;
    const B = 0.20;
    const tubeRadius = 0.35;
    const area = Math.PI * tubeRadius * tubeRadius;
    const flux =  B * area;
    const dFluxdt =  (flux * velocity) /coilLength;
    const emf =turns * dFluxdt;
    const displayEMF = Math.min(emf, 30);
    const resistance = 10;
    const current = emf / resistance;
    const currentmA =  current * 1000;
    updateResults(
        dropHeight,
        velocity,
        displayEMF,
        currentmA
    );
        animateMagnetDrop(
        velocity,
        displayEMF,
        currentmA
    );
}

function animateMagnetDrop(velocity,emf){
    let entered=false;
    let exited=false;
    function fall(){
        if(!isDropping){
            return;
        }
        magnet.position.y-=0.015+velocity*0.0025;
        magnet.position.x = -2;
        magnet.position.z = 0;
        magnet.position.y -= 0.015 + velocity*0.0025;
        const y=magnet.position.y;
        if(y<1 && !entered){
            entered=true;
            entryFlux(emf);
        }
        if(y<-1 && !exited){
            exited=true;
            exitFlux(emf);
        }
        const stopY = -3.00;
        if(y <= stopY){
            magnet.position.y = stopY;
            isDropping = false;
            setTimeout(()=>{
                galvanometerNeedle.rotation.z = 0;
            },500);
            return;
        }
        requestAnimationFrame(fall);
    }
    fall();
}

function entryFlux(emf){
    const maxEMF = 30;
    const maxAngle = 1.57; // 90 degrees
    const angle = Math.min(emf, maxEMF) /  maxEMF *  maxAngle;
    if(poleDirection==="north"){
        galvanometerNeedle.rotation.z=angle;
        rEntryEMF.textContent="+"+emf.toFixed(2)+" mV";
        rPole.textContent="North First";
    }
    else{
        galvanometerNeedle.rotation.z=-angle;
        rEntryEMF.textContent="-"+emf.toFixed(2)+" mV";
        rPole.textContent="South First";
    }
}

function exitFlux(emf){
    const maxEMF = 30;
    const maxAngle = 1.57;
    const angle = Math.min(emf, maxEMF) / maxEMF * maxAngle;
    if(poleDirection==="north"){
        galvanometerNeedle.rotation.z=-angle;
        rExitEMF.textContent="-"+emf.toFixed(2)+" mV";
    }
    else{
        galvanometerNeedle.rotation.z=angle;
        rExitEMF.textContent="+"+emf.toFixed(2)+" mV";
    }
    rDeflection.textContent=emf.toFixed(2);
    generateObservation(emf);
}

function updateResults(height,velocity,emf,currentmA){
    rHeight.textContent =height + " cm";
    rVelocity.textContent =velocity.toFixed(2) + " m/s";
    if(poleDirection === "north"){
        rEntryEMF.textContent ="+" + emf.toFixed(2) + " mV";
        rExitEMF.textContent ="-" + emf.toFixed(2) + " mV";
        rPole.textContent ="North First";
    }
    else{
        rEntryEMF.textContent ="-" + emf.toFixed(2) + " mV";
        rExitEMF.textContent ="+" + emf.toFixed(2) + " mV";
        rPole.textContent ="South First";
    }
    rDeflection.textContent =currentmA.toFixed(2) + " mA";
}

function generateObservation(emf){
    let msg="";
    if(emf<3){
        msg="Small galvanometer deflection observed. The magnet enters the coil with relatively low velocity, producing a smaller rate of change of magnetic flux.";
    }
    else if(emf<6){
        msg="Moderate galvanometer deflection observed. Increased velocity causes a larger rate of flux change and therefore a larger induced EMF.";
    }
    else{
        msg="Large galvanometer deflection observed. Greater drop height increases velocity significantly, producing a higher induced EMF.";
    }
    msg +=" The direction of induced EMF reverses when the magnet exits the coil. This agrees with Lenz's Law.";
    observation.innerHTML=msg;
}

function showObservation(msg){
    observation.innerHTML=msg;
}

const poleRadios = document.querySelectorAll('input[name="pole"]');
if (poleRadios.length) {
    poleRadios.forEach(radio => {
        radio.addEventListener("change", () => {
            poleDirection = radio.value;
        });
    });
}

function openProcedure(){
    const modal=document.getElementById("procedureModal");
    if(modal){
        modal.classList.add("open");
    }
}

function closeProcedure(){
    const modal=document.getElementById("procedureModal");
    if(modal){
        modal.classList.remove("open");
    }
}

document.getElementById("menuBtn").onclick = openProcedure;
document.getElementById("closeModal").onclick = closeProcedure;

document.getElementById("procedureModal").onclick = function(e){
    if(e.target === this){
        closeProcedure();
    }
};