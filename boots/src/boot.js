import * as T from 'three';

// Boot space: 1 unit = one boot length (0.29 m), toe at +z, stripes on -x. Shape from scripts/build_mesh.py, surface from scripts/build_photo.py.
async function parts() {
  const buf = await (await fetch('./assets/boot.bin')).arrayBuffer(), n = new Uint32Array(buf, 0, 1)[0], base = 4 + n, out = {};
  for (const p of JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)))) {
    const g = new T.BufferGeometry(); let at = base + p.at; const take = (size, C = Float32Array) => { const a = new C(buf, at, size); at += size * 4; return a; };
    g.setAttribute('position', new T.BufferAttribute(take(p.verts * 3), 3)); g.setAttribute('normal', new T.BufferAttribute(take(p.verts * 3), 3));
    if (p.extra) g.setAttribute('skin2', new T.BufferAttribute(take(p.verts * p.extra), p.extra)); g.setIndex(new T.BufferAttribute(take(p.index, Uint32Array), 1)); out[p.name] = g;
  }
  return out;
}

/* The surface is the real boot: four product photos re-laid into boot space (outside, inside, top, sole) and chosen by which way the skin faces.
   KEEP is how much of the photo's brightness is kept as paint, since the photos were lit once already. */
const KEEP = '.66', HEAD = `varying vec3 vP; varying vec3 vN0; float relief = 0.; uniform sampler2D latT, medT, topT, soleT, latE, medE, topE; uniform float mir;
  float cover(float d){ float w = max(fwidth(d) * .75, 1e-5); return 1. - smoothstep(-w, w, d); }
  vec3 lift(vec3 n, vec3 p, float h, float face){ vec3 a = dFdx(p), b = dFdy(p), r1 = cross(b, n), r2 = cross(n, a); float det = dot(a, r1) * face;
    vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); return normalize(abs(det) * n - g); }
  // Stripes and windows are redrawn from an edge map: take the photo's colour from just inside and just outside the edge, then cut between them cleanly.
  vec3 crisp(sampler2D t, sampler2D e, vec2 uv, vec2 px){ vec3 k = texture2D(e, uv).rgb; vec2 g = normalize(k.rg - .5 + 1e-5) * px; float d = (k.b - .5) * 24.;
    return mix(texture2D(t, uv + g * max(0., 6. - d)).rgb, texture2D(t, uv - g * max(0., 6. + d)).rgb, cover(d)); }
  float box(vec2 q, vec2 c, vec2 h){ vec2 d = abs(q - c); return (1. - smoothstep(h.x * .7, h.x, d.x)) * (1. - smoothstep(h.y * .7, h.y, d.y)); }
  vec2 plan(vec3 p){ return vec2((p.z + .52) / 1.04, (p.x + .211) / .422); }
  vec3 shot(vec3 p, vec3 n, float med, out float dn){
    float zc = clamp(p.z, -.452, .468);                                       // round the heel and the toe the side photo is carried, not smeared
    vec2 su = vec2((zc + .52) / 1.04, (.5 - p.y) / .52), pu = plan(p); dn = smoothstep(.45, .7, -n.y);
    vec3 c = mix(crisp(latT, latE, su, vec2(1. / 3072., 1. / 1536.)), crisp(medT, medE, su, vec2(1. / 3072., 1. / 1536.)), med);
    // The side photos own everything the side can see, so stripes never double up; the top photo owns the flat top, the toe, and the two small marks printed there.
    float own = max(box(p.zx, vec2(.126, -.047), vec2(.034, .028)), box(p.zx, vec2(.320, -.075), vec2(.054, .032))) * smoothstep(.15, .45, n.y);
    c = mix(c, crisp(topT, topE, pu, vec2(1. / 3072., 1. / 1248.)), max(smoothstep(mix(mix(.84, .90, med), .5, smoothstep(.36, .45, p.z)), mix(.92, .97, med), n.y), own));
    return mix(c, texture2D(soleT, pu).rgb, dn) * ${KEEP}; }`;
function patch(mat, uniforms, vary, frag) {
  mat.onBeforeCompile = s => { Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vP; varying vec3 vN0; ${vary ? 'attribute vec2 skin2; varying vec2 vS;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvP = position; vN0 = normal; ${vary ? 'vS = skin2;' : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}\n${vary ? 'varying vec2 vS;' : ''}`)
      .replace('#include <map_fragment>', frag).replace('#include <normal_fragment_maps>', 'normal = lift(normal, -vViewPosition, relief, faceDirection);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * gloss;'); };
  mat.customProgramCacheKey = () => frag; return mat;  // without this three.js hands the plate the upper's shader
}

const UPPER = `
  vec3 n0 = normalize(vN0); float dn, med = smoothstep(-.012, .012, vP.x), gloss = 1.; vec3 c = shot(vP, n0, med, dn);
  // what the photo shows decides the moulding: stripes stand proud and glossy, the inside windows sit below the skin
  float lum = dot(c, vec3(.3, .5, .2)) / ${KEEP}, red = smoothstep(.10, .36, (c.r - max(c.g, c.b)) / ${KEEP}), dark = 1. - smoothstep(.05, .24, lum), ink = max(red, dark);
  float nose = smoothstep(.405, .45, vP.z) * (1. - dn) * (1. - smoothstep(.55, .9, n0.y)); nose = max(nose, smoothstep(.36, .43, vP.z) * smoothstep(.30, .62, n0.z) * (1. - dn)); float kf = 1. - smoothstep(.0012, .004, fwidth(vP.x) + fwidth(vP.y)), kn = kf * sin(vP.x * 1900.) * sin(vP.y * 1900.); c = mix(c, vec3(.555, .555, .56) * (1. + .05 * kn), nose);
  c = mix(c, vec3(c.r * 1.18, max(c.g, c.r * .21), max(c.b, c.r * .20)), .75 * red * (1. - dark));   /* his own photos show the stripes a brighter coral than the shop shots */   // no photo looks at the very front of the toe square on, so the top photo's skin is drawn down over it
  vec2 m = vec2(vP.z, vS.x); float fine = (1. - smoothstep(.0010, .0030, fwidth(m.x) + fwidth(m.y))) * (1. - smoothstep(.40, .455, vP.z));
  float wv = sin((m.x + m.y * .577) * 1750.) + sin((m.x - m.y * .577) * 1750.) + sin(m.y * 2020.);
  relief = (1. - dn) * .0017 * mix(ink, red - dark, med) + fine * .00006 * wv * (1. - ink); c *= 1. + fine * .04 * wv * (1. - ink); gloss = mix(1., .82, ink * (1. - med));
  relief += (1. - ink) * (1. - dn) * mix(.0045, .0065, smoothstep(.5, .8, n0.y)) * clamp(lum - .86, -.25, .08);   /* stitching and seams in the photo sit in the surface, so they catch the light too */
  { vec2 q = vec2(vP.z, vP.x + .005); float hw = .034 + .1 * (.17 - q.x), du = q.x < .17 ? abs(q.y) - hw : length(q - vec2(.17, 0.)) - .034;   /* the tongue panel sits about a millimetre below the overlay round it: a U measured off the top photo */
    relief += .0023 * smoothstep(-.0022, .0022, du) * smoothstep(.35, .7, n0.y) * smoothstep(-.27, -.22, vP.z) * (1. - ink); }
  float ang = atan(vP.x, vP.z + .30) * 150., knit = smoothstep(.235, .285, vP.y) * smoothstep(-.13, -.20, vP.z) * (1. - smoothstep(.2, .6, fwidth(ang)));   /* chunky rib round the collar */
  relief += knit * .0007 * sin(ang) * (1. - ink); c *= 1. + knit * .07 * sin(ang) * (1. - ink);
  float tab = (1. - smoothstep(.022, .024, abs(vP.x))) * smoothstep(.2, .5, -n0.z) * smoothstep(.275, .285, vP.y), st = (1. - smoothstep(.0008, .0016, abs(abs(vP.x) - .019))) * step(.45, fract(vP.y * 130.));
  c = mix(c, vec3(.50, .50, .52) * (1. - .45 * st), tab); relief += tab * (.0008 - .0006 * st);   /* pull tab: a woven tape stitched up the back */
  // heel badge: three bars, tallest on the right, tops leaning left
  vec2 h = vec2(-vP.x * mir, vP.y - .236) / 1.15; float bk = smoothstep(.45, .7, -n0.z) * step(vP.z, -.40), bars = 0.;
  c = mix(c, vec3(.555, .555, .56) * (1. + .05 * sin(vP.y * 1900.) * sin(vP.x * 1900.)), smoothstep(.55, .85, -n0.z) * step(vP.z, -.42));
  relief *= (1. - nose) * (1. - smoothstep(.55, .85, -n0.z) * step(vP.z, -.42));   /* painted zones must not keep the photo's relief underneath */
  relief += .00012 * kn * max(nose, smoothstep(.55, .85, -n0.z) * step(vP.z, -.42) * (1. - bars));   /* the back of the heel is plain knit; no photo looks at it */
  for (int i = 0; i < 3; i++) { float fi = float(i); vec2 q = h - vec2((fi - 1.) * .026, 0.); bars = max(bars, cover(max(abs(dot(q, vec2(.894, .447))) - .0088, max(-q.y, dot(q, vec2(-.447, .894)) - .015 - .0125 * fi)))); }
  c = mix(c, vec3(.62, .035, .055), bars * bk);
  float inn = smoothstep(.3, .7, vS.y);   /* anything facing up inside the collar is the inside too, wherever the mesh says the wall is thin */
  inn = max(inn, smoothstep(.45, .65, n0.y) * step(-.46, vP.z) * (1. - smoothstep(-.20, -.17, vP.z)) * (1. - smoothstep(.25, .28, vP.y)) * step(abs(vP.x), .1));
  /* inside: soft pink mesh lining with its pores, and the red printed footbed taken from the top photo where the photo can see it */
  float pf = 1. - smoothstep(.0012, .004, fwidth(vP.y) + fwidth(vP.z) + fwidth(vP.x)), pore = sin(vP.y * 1500.) * sin((vP.z + vP.x * .6) * 1500.);
  vec3 ph = texture2D(topT, plan(vP)).rgb; float isRed = step(ph.g * 1.6, ph.r) , txt = isRed * (1. - smoothstep(.30, .55, ph.r)) * box(vP.zx, vec2(-.30, .005), vec2(.10, .045));   /* only the print is taken from the photo; the insole itself runs edge to edge */
  vec3 bed = mix(vec3(.80, .13, .10), vec3(.10, .015, .02), txt);
  float flr = smoothstep(.35, .6, n0.y) * (1. - smoothstep(.17, .21, vP.y));
  float deep = (.22 + .78 * smoothstep(.09, .31, vP.y)) * (1. - .8 * smoothstep(-.27, -.10, vP.z));   /* light falls off down the cavity and under the vamp */
  vec3 liner = mix(vec3(.60, .47, .49) * (1. - .16 * pf * smoothstep(.2, .8, pore)), bed, flr);
  relief = mix(relief, -.0004 * pf * smoothstep(.2, .8, pore) * (1. - flr), inn); gloss = mix(gloss, 1.5, inn); diffuseColor.rgb = mix(c, liner * mix(deep, pow(deep, .75), flr), inn);   /* the bright coral footbed is shaded half as hard as the walls */`;
// Plate and studs take the outside photo on both sides: the inside photo is of the dearer model, whose plate is clear.
// Studs are moulded in the colour of the plate they stand on: black on the caps, white elsewhere. The sole photo, blurred, says which.
const STUD = `float gloss = 1.; diffuseColor.rgb = mix(vec3(.022), vec3(.555, .555, .56), smoothstep(.22, .40, dot(texture2D(soleT, plan(vP), 4.5).rgb, vec3(.3, .5, .2))));`;
const PLATE = `
  float dn, gloss = 1.; vec3 c = shot(vP, normalize(vN0), 0., dn); gloss = mix(1., 1.7, 1. - smoothstep(.05, .24, dot(c, vec3(.3, .5, .2)) / ${KEEP})); /* the black parts are satin, not mirror */ c *= mix(1., smoothstep(.05, .6, dot(c, vec3(.3, .5, .2)) / ${KEEP}), smoothstep(.15, .24, vP.z) * dn);   /* the forefoot underside is solid black on the boot; the photo's reflections had greyed it */
  float blk = (1. - smoothstep(.22, .40, dot(texture2D(soleT, plan(vP), 4.5).rgb, vec3(.3, .5, .2)))) * dn; c = mix(c, vec3(.02) + c * .10, blk); gloss = mix(gloss, 1.5, blk);   /* the toe and heel caps are plain black plastic: the photo's studio reflections read as chrome, so only a trace is kept */
  float cap = smoothstep(.415, .44, vP.z) * (1. - dn); c = mix(c, vec3(.022), cap); gloss = mix(gloss, 1.5, cap); diffuseColor.rgb = c;`;

export async function loadBoots(aniso = 8) {
  const load = f => new T.TextureLoader().loadAsync(`./assets/boot-${f}.jpg`).then(t => { t.flipY = false; t.anisotropy = aniso; t.colorSpace = T.SRGBColorSpace; return t; });
  const edge = f => new T.TextureLoader().loadAsync(`./assets/boot-${f}-edge.png`).then(t => { t.flipY = false; return t; });
  const [geo, med, latE, medE, topE, ...tex] = await Promise.all([parts(), load('med'), edge('lat'), edge('med'), edge('top'), ...['lat', 'top', 'sole', 'lat-l', 'top-l', 'sole-l'].map(load)]);
  return [0, 1].map(left => {   // the left boot is the right one mirrored, with its lettering turned back round in its own photos
    const u = { latT: { value: tex[left * 3] }, medT: { value: med }, topT: { value: tex[left * 3 + 1] }, soleT: { value: tex[left * 3 + 2] }, mir: { value: left ? -1 : 1 }, latE: { value: latE }, medE: { value: medE }, topE: { value: topE } };
    const plate = () => patch(new T.MeshPhysicalMaterial({ roughness: .26, clearcoat: 1, clearcoatRoughness: .08 }), u, false, PLATE), stud = patch(new T.MeshPhysicalMaterial({ roughness: .3, clearcoat: .8, clearcoatRoughness: .12 }), u, false, STUD);   // moulded in the plate's white, not the photo's shading
    const mats = { upper: patch(new T.MeshPhysicalMaterial({ roughness: .5, clearcoat: .22, clearcoatRoughness: .35 }), u, true, UPPER), plate: plate(),
      spine: new T.MeshPhysicalMaterial({ color: new T.Color(.76, .03, .05), roughness: .3, clearcoat: .8, clearcoatRoughness: .15 }), shanks: stud, tips: stud };
    const g = new T.Group(), skin = new T.Group(); skin.scale.x = left ? -1 : 1; g.add(skin);
    for (const [k, m] of Object.entries(mats)) { const o = new T.Mesh(geo[k], m); o.castShadow = o.receiveShadow = true; skin.add(o); }
    return g;
  });
}
