import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { loadBoots } from './boot.js';
import { makePitch, makeGoal, makeFloodlights, pitchUniforms } from './pitch.js';
import { GOAL } from './flight.js';   // the ball and the strike are parked for now; flight.js and its test stay for when they come back

const $ = id => document.getElementById(id), small = innerWidth < 700, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const r = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
r.setPixelRatio(Math.min(devicePixelRatio, 1.75)); r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap;
r.toneMapping = T.NeutralToneMapping; r.toneMappingExposure = 1.13; document.body.prepend(r.domElement);
const scene = new T.Scene(); scene.background = new T.Color(0x060b18); scene.fog = new T.Fog(0x060b18, 30, 120);
// Studio reflections: a dark room with long strip lamps, so white leather gets edges instead of a wash.
const room = new T.Scene(); room.background = new T.Color(0x05080f);
for (const [w, h, x, y, z, k] of [[9, 1.1, 0, 7, 2.5, 26], [9, .7, 0, 6, -4, 16], [.6, 7, 8, 2.5, 4, 14], [.6, 7, -8, 2.5, -3, 14], [5, .5, 7, 1.2, -5, 9]]) {
  const p = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(k, k, k * 1.04), side: T.DoubleSide })); p.position.set(x, y, z); p.lookAt(0, 0, 0); room.add(p); }
scene.environment = new T.PMREMGenerator(r).fromScene(room, .02).texture; scene.environmentIntensity = .55;
const cam = new T.PerspectiveCamera(32, 1, .05, 300), orbit = new OrbitControls(cam, r.domElement);
Object.assign(orbit, { enableDamping: true, dampingFactor: .06, enablePan: false, minDistance: .7, maxDistance: 5.5, maxPolarAngle: 1.62, autoRotate: !calm, autoRotateSpeed: .7 });

const spot = (color, power, x, y, z, shadow) => { const l = new T.SpotLight(color, power, 0, .3, .5, 1.2); l.position.set(x, y, z); l.target.position.set(0, 0, 0);
  if (shadow) { l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.bias = -.0004; l.shadow.radius = 4; l.shadow.camera.near = 4; l.shadow.camera.far = 40; } scene.add(l, l.target); };
spot(0xfff6ea, 54, 6, 12, -3, true); spot(0xd6e2ff, 46, -9, 8, 5, false); spot(0xe8efff, 26, 7, 4, 9, false);
const wash = new T.DirectionalLight(0xdce8ff, .12); wash.position.set(0, 20, 12); scene.add(wash);
scene.add(makePitch(small ? 60000 : 150000), makeGoal(GOAL.z, GOAL.w, GOAL.h), makeFloodlights());

/* The pair: right boot then left, toes towards the goal. LIFT is how far they float off the grass, APART the gap between their middles. */
const LIFT = .13, APART = .47, MID = .19, boots = await loadBoots(r.capabilities.getMaxAnisotropy()); scene.add(...boots);
// A soft dark patch on the grass under each boot: the floodlight shadow alone leaves them looking pasted on.
const blobTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 4, 64, 64, 64); g.addColorStop(0, 'rgba(0,8,4,.62)'); g.addColorStop(.55, 'rgba(0,8,4,.3)'); g.addColorStop(1, 'rgba(0,8,4,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c); })();
const blobs = boots.map(() => { const m = new T.Mesh(new T.PlaneGeometry(.62, 1.5).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false })); scene.add(m); return m; });
const LOOK = new T.Vector3(0, .30, -.04), START = small ? new T.Vector3(2.3, 1.6, -2.4) : new T.Vector3(1.28, .84, -1.42);
cam.position.copy(START); orbit.target.copy(LOOK);

let roll = 0, showSole = false, t0 = 0, last = 0;
function update(dt) { // hover; when asked for the soles both boots roll over about their own middles
  t0 += dt; pitchUniforms.wind.value = t0; orbit.update(); roll += ((showSole ? 1 : 0) - roll) * (1 - Math.exp(-6 * dt)); const a = roll * 2.55;
  boots.forEach((b, i) => { const side = i ? -1 : 1, ph = t0 * 1.25 + i * 1.9, bob = calm ? 0 : Math.sin(ph) * .012;
    b.rotation.set(.04 + (calm ? 0 : Math.sin(ph * .72) * .012), Math.PI - side * .09 * (1 - roll), a, 'ZYX');
    b.position.set(side * APART / 2 * (1 + .25 * roll) + Math.sin(a) * MID, LIFT + bob + MID - Math.cos(a) * MID + roll * .05, i ? -.07 : .05); blobs[i].position.set(b.position.x, .052, b.position.z); });
}
function size() { const w = innerWidth, h = innerHeight; r.setSize(w, h); cam.aspect = w / h; cam.fov = w < h ? 46 : 32; cam.updateProjectionMatrix(); }
addEventListener('resize', size); size();
orbit.addEventListener('start', () => { orbit.autoRotate = false; });
$('sole').onclick = () => { showSole = !showSole; orbit.autoRotate = false; $('sole').setAttribute('aria-pressed', showSole); $('sole').textContent = showSole ? 'Stand them up' : 'Show the soles'; };
r.setAnimationLoop(now => { const dt = Math.min(.033, (now - last) / 1000 || 0); last = now; if (!window.__hold) update(dt); r.render(scene, cam); });
window.__boot = { boots, cam, orbit, update, scene, r, render: () => r.render(scene, cam) };
document.documentElement.dataset.ready = 'true';
