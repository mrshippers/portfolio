import * as T from 'three';

const wind = { value: 0 }, push = { value: new T.Vector3(0, 0, 0) }, ballAt = { value: new T.Vector3(0, 0, 0) }, feet = { value: [new T.Vector3(), new T.Vector3()] };   // feet: where each boot hangs (x, z) and how firmly its shadow sits (0 to 1)
export const pitchUniforms = { wind, push, ballAt, feet };
const MOW = '.98', hash = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };   // mown stripes just under a metre wide, so two or three always cross the view
const clump = (x, z) => { const i = Math.floor(x), k = Math.floor(z), f = x - i, g = z - k, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (hash(i, k) * (1 - u) + hash(i + 1, k) * u) * (1 - v) + (hash(i, k + 1) * (1 - u) + hash(i + 1, k + 1) * u) * v; };
/* The boots hover, so nothing touches the grass. Two separate layers tie them to it, both worked out in the grass itself, blade by blade, so no blade pokes
   up bright through its own shadow. Contact: 0.93 darker under the footprint, shaped to the sole (wide forefoot, narrow heel, round ends, toes towards -z)
   and gone 55 mm (.19) outside its outline, inside a faint penumbra twice as wide; in that core the reflected sky is cut too and tinted green, or the patch reads as a grey film. Measured edge on,
   the darkest grass under the boot is about 0.4 of open grass. Floodlight: a soft 0.25 patch pushed away from the main lamp at (6, 12, -3), clear of the
   contact patch. A hidden boot casts neither (main.js). */
const SHADE = `uniform vec3 feet[2];
  float sole(vec2 q){ float z = -q.y, w = mix(.110, .170, smoothstep(-.24, .12, z)) * sqrt(max(1. - pow(min(abs(z) / .5, 1.), 3.), 0.)); return max(abs(q.x) - w, abs(z) - .5); }
  float shade(vec2 p){ float k = 1.; for (int i = 0; i < 2; i++) { vec2 d = p - feet[i].xy;
    k *= (1. - .93 * feet[i].z * (1. - smoothstep(-.03, .19, sole(d)))) * (1. - .22 * feet[i].z * (1. - smoothstep(0., .38, sole(d)))) * (1. - .25 * feet[i].z * (1. - smoothstep(.35, 1.25, length((d - vec2(-.30, .15)) / vec2(.34, .62))))); } return k; }`;

export function makePitch(blades) {
  const g = new T.Group();
  const ground = new T.Mesh(new T.PlaneGeometry(240, 240).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: 0x1f5c2b, roughness: 1 }));
  ground.receiveShadow = true;
  ground.material.onBeforeCompile = s => {
    s.uniforms.feet = feet; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight *= mix(vec3(.30, .50, .32), vec3(1.), smoothstep(0., .50, shade(vG)));   // in shadow the reflection of the sky goes too, or the patch turns to a grey film\n#include <opaque_fragment>')
      .replace('#include <common>', `#include <common>\nvarying vec2 vG; ${SHADE}
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1)), f.x), f.y); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * .20 * smoothstep(2.5, 8., length(vG));   // the boots have their own lamps; the rest of the pitch is under the floodlights')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float mow = mix(.5, smoothstep(-.06, .06, sin(vG.y * ${MOW} + .6)), 1. - smoothstep(.25, 1.2, fwidth(vG.y)));   // the stripes run to the horizon, and melt into one tone before they can shimmer
        float a = n2(vG * 3.) * 6.2832; vec2 dir = vec2(cos(a), sin(a)), across = vec2(-dir.y, dir.x);
        float streak = n2(vec2(dot(vG, across) * 420., dot(vG, dir) * 46.)), fleck = n2(vG * 190.), near = 1. - smoothstep(.0015, .012, fwidth(vG.x) + fwidth(vG.y));
        diffuseColor.rgb *= (.46 + .40 * mow) * (.7 + .5 * n2(vG * 9.)) * (.8 + .4 * n2(vG * .7)) * mix(1., .35 + 1.5 * streak * streak + .5 * fleck, near) * mix(.30, .90, smoothstep(3., 6.5, length(vG))) * shade(vG);`);
  };
  g.add(ground);
  const blade = new T.BufferGeometry();
  const W = .0031; // half width at the root, in boot lengths: a blade about 2.7 mm across, folded down the middle
  blade.setAttribute('position', new T.Float32BufferAttribute([-W, 0, 0, 0, 0, W * .55, W, 0, 0, -W * .72, .5, 0, 0, .5, W * .45, W * .72, .5, 0, -W * .4, .82, 0, 0, .82, W * .25, W * .4, .82, 0, 0, 1, 0], 3));
  blade.setAttribute('normal', new T.Float32BufferAttribute([-.75, .5, .45, 0, .6, .8, .75, .5, .45, -.75, .5, .45, 0, .6, .8, .75, .5, .45, -.75, .5, .45, 0, .6, .8, .75, .5, .45, 0, .8, .6], 3));
  blade.setIndex([0, 1, 3, 3, 1, 4, 1, 2, 4, 4, 2, 5, 3, 4, 6, 6, 4, 7, 4, 5, 7, 7, 5, 8, 6, 7, 9, 7, 8, 9]);
  const mat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: .8, side: T.DoubleSide });
  mat.onBeforeCompile = s => {
    s.uniforms.wind = wind; s.uniforms.push = push; s.uniforms.ballAt = ballAt; s.uniforms.feet = feet;
    s.vertexShader = `uniform float wind; uniform vec3 push; uniform vec3 ballAt; varying float vY; varying float vAO; ${SHADE}\n` + s.vertexShader.replace('#include <project_vertex>', `
      vY = position.y;
      float k = position.y * position.y; vec4 ip = instanceMatrix * vec4(transformed + vec3(0., 0., k * .016), 1.); float sh = shade((instanceMatrix * vec4(0., 0., 0., 1.)).xz);   // each blade arcs over towards its tip; it is shaded where it is rooted
      ip.x += k * .022 * sin(wind * 1.7 + ip.z * 1.9 + ip.x * .8);
      vec2 d = ip.xz - push.xy; float near = 1. - smoothstep(.0, push.z + .001, length(d * vec2(2.3, 1.)));
      ip.y *= 1. - .72 * near; ip.xz += normalize(d + .0001) * near * k * .05;
      float under = 1. - smoothstep(.05, .42, distance(ip.xz, ballAt.xy)); under *= ballAt.z;
      ip.y *= 1. - .6 * under; vAO = sh * (1. - .72 * max(under, 1. - smoothstep(push.z * .55, push.z * 1.25 + .001, length(d * vec2(2.3, 1.)))));
      vec4 mvPosition = modelViewMatrix * ip; gl_Position = projectionMatrix * mvPosition;`);
    s.fragmentShader = 'varying float vY; varying float vAO;\n' + s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight *= mix(vec3(.30, .50, .32), vec3(1.), smoothstep(0., .50, vAO));   // in shadow the reflection of the sky goes too, or the patch turns to a grey film\n#include <opaque_fragment>')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(.018, .60, pow(vY, 1.35)) * vAO; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.45, 1.3, .7), smoothstep(.78, 1., vY) * .5);   // near black down in the thatch, lightening all the way up, a little yellow at the tips');
  };
  const grass = new T.InstancedMesh(blade, mat, blades), m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), c = new T.Color();
  for (let i = 0; i < blades; i++) {
    const r = i % 2 ? 1.25 * Math.sqrt(-Math.log(1 - Math.random() * .97)) : 5.6 * Math.pow(Math.random(), .62), a = Math.random() * 6.2832, z = Math.sin(a) * r;   // half of them packed under the boots
    const x = Math.cos(a) * r, tuft = clump(x * 2.6, z * 2.6), stripe = Math.sin(z * MOW + .6) > 0, dry = Math.random() < .07, tall = Math.pow(Math.random(), 1.6);
    // every blade its own length, width and green: long and short in tufts, a few gone dry and yellow, and each mown stripe laid over the way the roller went
    e.set((Math.random() - .5) * .7 + (stripe ? .22 : -.22), (Math.random() - .5) * 1.4, (Math.random() - .5) * .7);
    m.compose(new T.Vector3(x, 0, z), q.setFromEuler(e), new T.Vector3(.75 + Math.random() * .6, (.034 + .034 * tuft + .05 * tall) * (1 - .85 * T.MathUtils.smoothstep(r, 3.0, 5.6)), 1));
    grass.setMatrixAt(i, m);
    grass.setColorAt(i, c.setHSL(dry ? .15 + Math.random() * .05 : .245 + Math.random() * .12 + .03 * tuft, dry ? .38 : .5 + Math.random() * .3, (stripe ? .165 : .095) * (.75 + .5 * tuft) + Math.random() * .08));
  }
  grass.receiveShadow = true; grass.frustumCulled = false; g.add(grass); return g;
}

export function makeGoal(z, w, h) {
  const g = new T.Group(), white = new T.MeshStandardMaterial({ color: 0xffffff, roughness: .35, emissive: 0x8fa3c4, emissiveIntensity: .25 });
  const bar = (len, x, y, rot) => { const m = new T.Mesh(new T.CylinderGeometry(.21, .21, len, 20), white); m.position.set(x, y, z); if (rot) m.rotation.z = Math.PI / 2; g.add(m); };
  bar(h, -w / 2, h / 2); bar(h, w / 2, h / 2); bar(w + .42, 0, h, true);
  const line = new T.Mesh(new T.PlaneGeometry(90, .42).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: 0xdfe7f2, roughness: 1 })); line.position.set(0, .02, z); g.add(line);
  // Net: one sheet falling from the bar to the ground behind it, plus both sides. The hit bulges it.
  const hit = { value: new T.Vector3(0, 0, 0) }, amp = { value: 0 }, pos = [], NX = 64, NY = 28, D = 6;
  const P = (u, v) => { const s = Math.sin(v * Math.PI / 2); return [(u - .5) * w, h * (1 - Math.pow(v, 1.6)), z - .4 - D * s]; };
  for (let i = 0; i <= NX; i++) for (let k = 0; k < NY; k++) pos.push(...P(i / NX, k / NY), ...P(i / NX, (k + 1) / NY));
  for (let k = 0; k <= NY; k++) for (let i = 0; i < NX; i++) pos.push(...P(i / NX, k / NY), ...P((i + 1) / NX, k / NY));
  for (const x of [-w / 2, w / 2]) for (let k = 1; k <= 14; k++) { const a = P(0, k / 14); pos.push(x, a[1], a[2], x, a[1], z, x, a[1], a[2], x, 0, a[2]); }
  const geo = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  const mat = new T.LineBasicMaterial({ color: 0xc9d6ea, transparent: true, opacity: .34 });
  mat.onBeforeCompile = s => { s.uniforms.hit = hit; s.uniforms.amp = amp;
    s.vertexShader = 'uniform vec3 hit; uniform float amp;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat q = distance(position.xy, hit.xy); transformed.z -= amp * exp(-q * q * .12);'); };
  g.add(new T.LineSegments(geo, mat)); g.userData = { hit, amp }; return g;
}

export function makeFloodlights() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), r = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.12, 'rgba(225,236,255,.75)'); r.addColorStop(.4, 'rgba(130,165,255,.14)'); r.addColorStop(1, 'rgba(90,130,255,0)');
  x.fillStyle = r; x.fillRect(0, 0, 128, 128); const tex = new T.CanvasTexture(c), g = new T.Group();
  const glow = new T.SpriteMaterial({ map: tex, blending: T.AdditiveBlending, depthWrite: false, fog: false }), steel = new T.MeshBasicMaterial({ color: 0x0b1222, fog: false });
  for (const [px, pz] of [[-46, -74], [46, -74], [-78, -44], [-80, 6], [84, -30], [-40, 80], [40, 80]]) {
    const p = new T.Mesh(new T.CylinderGeometry(.25, .4, 19, 8), steel); p.position.set(px, 5.5, pz); g.add(p);
    for (let i = 0; i < 6; i++) { const s = new T.Sprite(glow); s.scale.setScalar(8); s.position.set(px + (i % 3 - 1) * 1.7, 15 + (i / 3 | 0) * 1.7, pz + (i % 3 - 1) * 1.7); g.add(s); }
  }
  // The crowd: phone screens and seats, far enough away to be only light.
  const n = 5200, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), k = new T.Color();
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.2832, row = Math.random(), d = 92 + row * 26; pos.set([Math.cos(a) * d, 1.2 + row * 8.5, Math.sin(a) * d], i * 3);
    k.setHSL(Math.random() < .8 ? .61 : .1, .5, .1 + .5 * Math.pow(Math.random(), 5)); col.set([k.r, k.g, k.b], i * 3); }
  const pts = new T.BufferGeometry().setAttribute('position', new T.BufferAttribute(pos, 3)).setAttribute('color', new T.BufferAttribute(col, 3));
  g.add(new T.Points(pts, new T.PointsMaterial({ map: tex, vertexColors: true, size: 1.5, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false })));
  return g;
}

export function makeBall(r) {
  // 32 stitched panels under a mid-2000s ringed print: two uneven violet bands on hi-vis yellow, with black pinstripes.
  const p = (1 + Math.sqrt(5)) / 2, q = 1 / p, v = [];
  for (const a of [-1, 1]) for (const b of [-p, p]) v.push([0, a, b], [a, b, 0], [b, 0, a]);
  for (const a of [-1, 1]) for (const b of [-1, 1]) { for (const c of [-1, 1]) v.push([a, b, c]); v.push([0, a * p, b * q], [a * q, 0, b * p], [a * p, b * q, 0]); }
  const list = v.map(a => new T.Vector3(...a).normalize()), mat = new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: .34, clearcoat: .7, clearcoatRoughness: .22 });
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 512, 512); x.strokeStyle = x.fillStyle = '#fff'; x.lineWidth = 26;
  x.beginPath(); x.arc(256, 256, 222, 0, 7); x.stroke(); x.font = 'italic 800 250px "Plus Jakarta Sans", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('90', 244, 268);
  const badge = new T.CanvasTexture(c); badge.anisotropy = 8;
  mat.onBeforeCompile = s => { s.uniforms.cs = { value: list }; s.uniforms.badge = { value: badge };
    s.vertexShader = 'varying vec3 vB;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvB = position;');
    s.fragmentShader = `varying vec3 vB; uniform vec3 cs[32]; uniform sampler2D badge; float relief = 0.;
      float cov(float d){ float w = max(fwidth(d) * .75, 1e-5); return 1. - smoothstep(-w, w, d); }
      float band(float h, float a, float b){ return cov(abs(h - (a + b) * .5) - (b - a) * .5); }\n` + s.fragmentShader.replace('#include <map_fragment>', `
      vec3 n = normalize(vB); float a = -1., b = -1.;
      for (int i = 0; i < 32; i++) { float d = dot(n, cs[i]) + (i < 12 ? -.012 : 0.); if (d > a) { b = a; a = d; } else if (d > b) b = d; }
      float gap = a - b, h = n.x * .94 + n.y * .34; relief = .011 * smoothstep(0., .05, gap);
      vec3 col = vec3(.80, .86, .02);
      col = mix(col, vec3(.105, .028, .42), max(band(h, .21, .60), band(h, -.50, -.17)));
      col = mix(col, vec3(.30, .16, .78), max(band(h, .525, .565), band(h, -.465, -.435)));
      col = mix(col, vec3(.012), max(max(band(h, .165, .21), band(h, -.17, -.125)), max(band(h, .60, .625), band(h, -.52, -.50))));
      vec3 t = normalize(cross(vec3(.94, .34, 0.), vec3(0., 0., 1.))); vec2 o = vec2(n.z, -dot(n, t)); float cap = step(.7, h);
      vec2 u1 = vec2(-o.x, o.y) / .66 + .5; float mk = textureLod(badge, u1, 0.).r * step(abs(u1.x - .5), .5) * step(abs(u1.y - .5), .5) * cap; col = mix(col, vec3(.012), smoothstep(.4, .6, mk));
      col *= mix(.42, 1., smoothstep(.0, .010, gap)); float pores = sin(n.x * 260.) * sin(n.y * 260.) * sin(n.z * 260.); relief += .00022 * pores * (1. - smoothstep(.004, .010, fwidth(n.x) + fwidth(n.y) + fwidth(n.z)));
      diffuseColor.rgb = col;`).replace('#include <normal_fragment_maps>', `vec3 P = -vViewPosition, da = dFdx(P), db = dFdy(P), r1 = cross(db, normal), r2 = cross(normal, da); float det = dot(da, r1);
      normal = normalize(abs(det) * normal - sign(det) * (dFdx(relief) * r1 + dFdy(relief) * r2));`); };
  const m = new T.Mesh(new T.SphereGeometry(r, 96, 72), mat); m.castShadow = true; return m;
}
