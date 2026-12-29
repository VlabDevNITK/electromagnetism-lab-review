// scene.js — renderer, camera, foil handles, dragging and the buttons on the supply

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Apparatus, SCALE, CENTRE_Y, ROD, toScene } from './apparatus.js';
import { FieldLines } from './fieldLines.js';
import { FOIL } from './physics.js';
import { clamp } from './utils.js';

const GRIP = new THREE.Vector3(0, ROD + 0.27, 0);          // centre of the handle above the foil
export const LIMITS = { x: [-0.25, 0.25], y: [-0.08, 0.22], z: [-0.22, 0.22] };   // m, foil centre
const HOME = { position: [0, 2.5, 12], target: [0, 2.5, 0.3] };   // level front view

export class LabScene {
  /** actions: { button(name), moved(), rotated(rad) } */
  constructor(experiment, actions) {
    this.exp = experiment;
    this.actions = actions;
    this.show = { field: true, charges: true, forces: true, labels: false };

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer = renderer;

    const scene = this.scene = new THREE.Scene();
    scene.background = new THREE.Color(0xffffff);
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.75;
    scene.add(new THREE.HemisphereLight(0xffffff, 0xd8cfc0, 0.8));
    const key = new THREE.DirectionalLight(0xffffff, 1.9);
    key.position.set(-4, 9, 7);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -5, right: 5, top: 6, bottom: -4, near: 1, far: 24 });
    key.shadow.bias = -0.0004;
    scene.add(key);

    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 80);
    this.orbit = new OrbitControls(this.camera, renderer.domElement);
    Object.assign(this.orbit, { enableDamping: true, dampingFactor: 0.08, minDistance: 4, maxDistance: 20, maxPolarAngle: Math.PI * 0.52 });

    this.apparatus = new Apparatus(scene);
    this.lines = new FieldLines(scene, toScene, SCALE);
    this.initGizmo();
    this.initPointer();
    this.resetView();

    this.observer = new ResizeObserver(() => this.resize());
  }

  /** The same canvas serves the dashboard preview and the simulation window. */
  mount(container) {
    if (this.container === container) return;
    this.observer.disconnect();
    this.container = container;
    container.append(this.renderer.domElement);
    this.observer.observe(container);
    this.resize();
  }

  resize() {
    const w = this.container?.clientWidth, h = this.container?.clientHeight;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    // Keep the whole apparatus in view in narrow windows.
    this.camera.fov = clamp(32 * Math.max(1, 1.12 / this.camera.aspect), 32, 62);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  resetView() {
    this.orbit.enableDamping = false;                     // drop any spin left over from the last drag
    this.orbit.update();
    this.camera.position.set(...HOME.position);
    this.orbit.target.set(...HOME.target);
    this.orbit.update();
    this.orbit.enableDamping = true;
  }

  // ---- Arrows for moving the probe along one axis ----
  initGizmo() {
    this.proxy = new THREE.Object3D();
    this.scene.add(this.proxy);
    const g = this.gizmo = new TransformControls(this.camera, this.renderer.domElement);
    this.scene.add(g.getHelper());
    g.attach(this.proxy);
    g.addEventListener('dragging-changed', (e) => {
      this.orbit.enabled = !e.value;
      if (!e.value) this.syncProxy();
    });
    g.addEventListener('objectChange', () => {
      this.setTarget(this.proxy.position.clone().sub(GRIP));
    });
    g.setSize(0.75);
    this.setGizmo('rotate');
  }

  setGizmo(mode) {
    this.gizmoMode = mode;
    this.gizmo.enabled = mode === 'move';
    if (mode !== 'move') this.gizmo.axis = null;
    this.syncProxy();
  }

  syncProxy() {
    if (this.gizmo.dragging) return;
    this.proxy.position.copy(toScene(this.exp.hook)).add(GRIP);
  }

  /** `hook` is the wanted position of the upper edge of the foil in scene units. */
  setTarget(hook) {
    const t = this.exp.target;
    t.x = clamp(hook.x / SCALE, ...LIMITS.x);
    t.y = clamp((hook.y - CENTRE_Y) / SCALE - FOIL.length / 2, ...LIMITS.y);
    t.z = clamp(hook.z / SCALE, ...LIMITS.z);
    this.actions.moved();
  }

  // ---- Pointer: press the supply buttons, drag the foil or its rod ----
  initPointer() {
    const el = this.renderer.domElement, ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
    const plane = new THREE.Plane(), point = new THREE.Vector3(), offset = new THREE.Vector3();
    const supply = this.apparatus.supply, probe = this.apparatus.probe;
    let drag = null, repeat = 0;

    const aim = (e) => {
      const r = el.getBoundingClientRect();
      ndc.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2);
      ray.setFromCamera(ndc, this.camera);
    };
    const onRing = () => this.gizmoMode === 'rotate' && ray.intersectObjects(probe.ringGrips, false).length > 0;
    const buttonUnder = () => ray.intersectObjects(supply.buttons.map((b) => b.box), false)[0]?.object.userData.button;
    const press = (name) => {
      supply.buttons.find((b) => b.name === name).pressed = 1.6;
      this.actions.button(name);
    };
    const release = () => { clearTimeout(repeat); clearInterval(repeat); };

    el.addEventListener('pointerdown', (e) => {
      if (this.gizmo.axis || e.button !== 0) return;
      aim(e);
      const name = buttonUnder();
      if (name) {
        this.orbit.enabled = false;
        drag = { id: e.pointerId, button: true };
        press(name);
        if (name === 'up' || name === 'down') {           // hold to keep changing
          repeat = setTimeout(() => { repeat = setInterval(() => press(name), 90); }, 400);
        }
      } else if (onRing()) {
        this.orbit.enabled = false;
        drag = { id: e.pointerId, x: e.clientX, yaw: this.exp.yaw };
      } else if (ray.intersectObjects(probe.grips, false).length) {
        const hook = toScene(this.exp.hook), d = this.camera.getWorldDirection(new THREE.Vector3());
        // Drag in the upright plane that faces the viewer most directly.
        plane.setFromNormalAndCoplanarPoint(Math.abs(d.z) >= Math.abs(d.x) ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0), hook);
        if (!ray.ray.intersectPlane(plane, point)) return;
        offset.subVectors(hook, point);
        this.orbit.enabled = false;
        drag = { id: e.pointerId };
      } else return;
      el.setPointerCapture(e.pointerId);
    }, true);

    el.addEventListener('pointermove', (e) => {
      if (drag && e.pointerId === drag.id) {
        if (drag.button) return;
        if (drag.yaw !== undefined) {                     // sideways drag turns the foil, 0.6° per pixel
          const turn = (e.clientX - drag.x) * 0.6 * Math.PI / 180;
          drag.x = e.clientX;
          this.actions.rotated(this.exp.yaw + turn);
          return;
        }
        aim(e);
        if (ray.ray.intersectPlane(plane, point)) this.setTarget(point.add(offset));
        return;
      }
      if (e.buttons) return;
      aim(e);
      this.hovered = buttonUnder();
      const ring = !this.hovered && onRing();
      probe.ringMaterial.color.setHex(ring ? 0xf59e0b : 0x16a34a);
      const grab = !this.hovered && ray.intersectObjects(probe.grips, false).length;
      el.style.cursor = this.hovered ? 'pointer' : ring ? 'ew-resize' : grab || this.gizmo.axis ? 'grab' : 'default';
    });

    const end = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      drag = null;
      release();
      this.orbit.enabled = true;
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('lostpointercapture', end);
  }

  render(dt, preview = false) {
    this.apparatus.update(this.exp, this.show);
    this.apparatus.supply.animate(dt, this.hovered);
    this.lines.update(this.exp, this.show.field);
    this.syncProxy();
    this.gizmo.getHelper().visible = !preview && this.gizmoMode === 'move';
    this.apparatus.probe.ring.visible = !preview && this.gizmoMode === 'rotate';
    this.orbit.update();
    this.renderer.render(this.scene, this.camera);
  }
}
