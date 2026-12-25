// Ball flight in boot lengths (1 unit = 0.29 m). No three.js, so node can test it.
const U = 1 / .29;
export const R = .11 * U, GOAL = { z: -11 * U, w: 7.32 * U, h: 2.44 * U };
const G = 9.81 * U, DRAG = .012, SPEED = 24 * U, CURL = 7 * U;

/** aim.x: -1 to 1 across the goal, aim.y: 0 to 1 up it. Solved so the curl still lands on the aim. */
export function launch(p0, aim) {
  const tx = aim.x * (GOAL.w / 2 - R), ty = R + aim.y * (GOAL.h - 2 * R), curl = aim.x >= 0 ? CURL : -CURL;
  let vx = 0, vy = 0;
  for (let i = 0; i < 12; i++) { // shoot, see where it crosses, correct
    const b = { p: { ...xyz(p0) }, v: { x: vx, y: vy, z: -SPEED }, curl, state: 'air' }; let t = 0;
    while (b.p.z > GOAL.z && t < 3) { fly(b, 1 / 240); t += 1 / 240; }
    vx += (tx - b.p.x) / t; vy += (ty - b.p.y) / t;
  }
  return { p: { ...xyz(p0) }, v: { x: vx, y: vy, z: -SPEED }, curl, state: 'air' };
}
const xyz = p => ({ x: p.x, y: p.y, z: p.z });
function fly(b, dt) {
  const s = Math.hypot(b.v.x, b.v.y, b.v.z), k = DRAG * s * dt;
  b.v.x += b.curl * dt - b.v.x * k; b.v.y += -G * dt - b.v.y * k; b.v.z -= b.v.z * k;
  b.p.x += b.v.x * dt; b.p.y += b.v.y * dt; b.p.z += b.v.z * dt;
}
/** Advances the ball. Returns 'net', 'post' or 'miss' on the step it happens. */
export function step(b, dt) {
  let out = null; const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n;
  for (let i = 0; i < n; i++) {
    const z0 = b.p.z; fly(b, h);
    if (b.p.y < R) { b.p.y = R; b.v.y = Math.abs(b.v.y) > 2 ? -b.v.y * .55 : 0; b.v.x *= .985; b.v.z *= .985; b.curl *= .9; }
    if (b.state === 'air' && z0 > GOAL.z && b.p.z <= GOAL.z) {
      const x = Math.abs(b.p.x), W = GOAL.w / 2;
      if (x < W - .1 && b.p.y < GOAL.h - .1) b.state = 'in';
      else if (x < W + .5 && b.p.y < GOAL.h + .5) { b.state = 'out'; b.v.z *= -.45; b.curl = 0; out = 'post'; }
      else { b.state = 'out'; out = 'miss'; }
    }
    if (b.state === 'in') { const back = GOAL.z - .6 - 5.2 * Math.sqrt(Math.max(0, 1 - Math.pow(b.p.y / GOAL.h, 1.3)));
      if (b.p.z < back) { b.state = 'netted'; b.v = { x: b.v.x * .05, y: 0, z: -b.v.z * .05 }; b.curl = 0; out = 'net'; } }
  }
  return out;
}
