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
   The photos give the white skin and its fine print; every stripe, window and letter is redrawn from a distance mask (boot-*-edge.png), so its edge is
   cut by the shader at screen resolution and never sampled. KEEP is how much of the photo's brightness is kept as paint, since the photos were lit once already. */
const KEEP = '.66', HEAD = `varying vec3 vP; varying vec3 vN0; float relief = 0., coat = 1.; uniform sampler2D latT, medT, topT, soleT, latE, medE, topE, wordE, bedE; uniform float mir;
  const vec3 LUM = vec3(.3, .5, .2), WHITE = vec3(.555, .555, .56);
  float cover(float d){ float w = max(fwidth(d) * .75, 1e-5); return 1. - smoothstep(-w, w, d); }
  float edge(float d){ float w = clamp(fwidth(d), .00012, .004); return smoothstep(-w, w, d); }   // d is positive inside the shape
  vec3 lift(vec3 n, vec3 p, float h, float face){ vec3 a = dFdx(p), b = dFdy(p), r1 = cross(b, n), r2 = cross(n, a); float det = dot(a, r1) * face;
    vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); return normalize(abs(det) * n - g); }
  float box(vec2 q, vec2 c, vec2 h){ vec2 d = abs(q - c); return (1. - smoothstep(h.x * .7, h.x, d.x)) * (1. - smoothstep(h.y * .7, h.y, d.y)); }
  vec2 plan(vec3 p){ return vec2((p.z + .52) / 1.04, (p.x + .211) / .422); }
  // The heel inlay: a black band let into the counter, deepest round the back, its lower edge sweeping up and forward to a point on each side. Twin of inlay() in build_mesh.py.
  float inlay(vec3 p){ float t = clamp((p.z + .5) / mix(.094, .118, smoothstep(-.02, .02, p.x)), 0., 1.2);
    return min(min(.123 + .025 * t - p.y, p.y - .078 - .070 * pow(min(t, 1.), 1.5)), (1. - t) * .09); }
  // The three-bar mark as a distance (negative inside): bars leaning left, tallest on the right, standing on y = 0. Used on the heel and, smaller, on the forefoot.
  float bars3(vec2 q){ float d = 1.; for (int i = 0; i < 3; i++) { float fi = float(i); vec2 p = q - vec2((fi - 1.) * .026, 0.);
    d = min(d, max(abs(dot(p, vec2(.894, .447))) - .0088, max(-p.y, dot(p, vec2(-.447, .894)) - .015 - .0125 * fi))); } return d; }
  // Photo colour, plus sd: how far inside the nearest stripe or window (x) and inside its black sweep (y), in boot lengths, and how far along the stripe from its
  // trailing end to its tip (z, 0 to 1); lo: the photo's brightness thereabouts.
  vec3 shot(vec3 p, vec3 n, float med, out float dn, out vec3 sd, out float lo){
    float zc = clamp(p.z, -.452, .468);                                       // round the heel and the toe the side photo is carried, not smeared
    vec2 su = vec2((zc + .52) / 1.04, (.5 - p.y) / .52), pu = plan(p); dn = smoothstep(.45, .7, -n.y);
    vec3 c = mix(texture2D(latT, su).rgb, texture2D(medT, su).rgb, med), k = mix(texture2D(latE, su).rgb, texture2D(medE, su).rgb, med);
    lo = dot(mix(texture2D(latT, su, 4.5).rgb, texture2D(medT, su, 4.5).rgb, med), LUM);
    // The side photos own everything the side can see, so stripes never double up; the top photo owns the flat top, the toe, and the two small marks printed there.
    float own = max(box(p.zx, vec2(.126, -.047), vec2(.034, .028)), box(p.zx, vec2(.320, -.075), vec2(.054, .032))) * smoothstep(.15, .45, n.y);
    float t = max(smoothstep(mix(mix(.84, .90, med), .5, smoothstep(.36, .45, p.z)), mix(.92, .97, med), n.y), own);
    // the outside stripes keep the side photo's mask until the skin is all but flat: two masks cross-fading made the edge wander
    float tk = max(smoothstep(mix(mix(.93, .90, med), .5, smoothstep(.36, .45, p.z)), mix(.985, .97, med), n.y), own);
    c = mix(c, texture2D(topT, pu).rgb, t); k = mix(k, texture2D(topE, pu).rgb, tk); lo = mix(lo, dot(texture2D(topT, pu, 4.5).rgb, LUM), t); sd = vec3((mix(k.rg, vec2(0.), dn) - .5) * .02167, k.b);
    return mix(c, texture2D(soleT, pu).rgb, dn) * ${KEEP}; }`;
function patch(mat, uniforms, vary, frag) {
  mat.onBeforeCompile = s => { Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vP; varying vec3 vN0; ${vary ? 'attribute vec2 skin2; varying vec2 vS;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvP = position; vN0 = normal; ${vary ? 'vS = skin2;' : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}\n${vary ? 'varying vec2 vS;' : ''}`)
      .replace('#include <map_fragment>', frag).replace('#include <normal_fragment_maps>', 'normal = lift(normal, -vViewPosition, relief, faceDirection);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * gloss;').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= coat;'); };
  mat.customProgramCacheKey = () => frag; return mat;  // without this three.js hands the plate the upper's shader
}

const UPPER = `
  vec3 n0 = normalize(vN0); float dn, lo, med = smoothstep(-.012, .012, vP.x), gloss = 1.; vec3 sd; vec3 c = shot(vP, n0, med, dn, sd, lo);
  float lum = dot(c, LUM) / ${KEEP}, ink = edge(sd.x) * (1. - dn), by = smoothstep(-.0050, -.0012, sd.x) * (1. - ink), far = 1. - smoothstep(-.0105, -.0050, sd.x);
  // Small print the masks leave to the photo (the badge, NANOSTRIKE, the halftone dots): red stays red, the rest is the white skin with every photo's colour cast taken out.
  // Not in the forefoot mark's box (it is drawn below, from a distance) and not on the toe dome, where the top photo carries a warm cast that read as a tinted patch.
  vec2 mq = vec2((vP.x + .047) * mir, (vP.z - .1135) / 1.6) / .29; float mk = box(vP.zx, vec2(.126, -.047), vec2(.034, .028)) * smoothstep(.15, .45, n0.y) * (1. - dn);
  float photo = (1. - by) * (1. - ink) * (1. - mk) * (1. - smoothstep(.37, .395, vP.z));
  float red = smoothstep(.10, .36, (c.r - max(c.g, c.b)) / ${KEEP}) * photo, dark = (1. - smoothstep(.05, .24, lum)) * photo, mark = max(red, dark);
  // The tongue panel's U, measured off the top photo (twin of the U in build_mesh.py): du is the distance outside its edge, run the distance along it.
  vec2 uq = vec2(vP.z, vP.x - .011); float du = uq.x < .19 ? abs(uq.y) - .019 - .1 * (.19 - uq.x) : length(uq - vec2(.19, 0.)) - .019, run = uq.x < .19 ? uq.x : .19 + .025 * atan(uq.x - .19, abs(uq.y));
  /* the photo's own stitch rows are wiped for 6 mm either side of the U: the rows drawn below are the only ones */
  float on = smoothstep(.35, .7, n0.y) * smoothstep(-.20, -.16, vP.z) * (1. - dn), hemz = on * (1. - smoothstep(.0207, .027, abs(du)));
  // White skin is one white: each photo was lit and exposed its own way, so only what stands out from its surroundings is kept (stitch holes, the dot print), not the photo's own shading or cast.
  vec3 skin = mix(mix(vec3(lum * ${KEEP}), WHITE * clamp(lum / max(lo, .3), .60, 1.07), far), WHITE, mk);
  c = mix(mix(skin, WHITE, hemz), vec3(c.r * 1.18, max(c.g, c.r * .21), max(c.b, c.r * .20)), red);   /* his own photos show the print a brighter coral than the shop shots */
  float m3 = cover(bars3(mq)) * mk; c = mix(c, vec3(.70, .075, .085), m3);   /* the forefoot mark: three slanted bars */
  c = mix(c, WHITE * mix(.80, 1., smoothstep(.0, .0026, -sd.x)), by);   /* the photo's own soft edge, just outside the drawn one, becomes plain skin with a contact shade */
  float wm; { vec2 q = vec2(vP.z + .243, vP.y - .214), wq = vec2(dot(q, vec2(.924, .383)) / .070, dot(q, vec2(-.383, .924)) / .017); float inb = step(abs(wq.x), 1.) * step(abs(wq.y), 1.) * (1. - med) * (1. - dn);   /* PREDATOR, from its own mask; the left boot's reads the other way so it survives the mirror */
    wm = edge((texture2D(wordE, vec2(.5 + .5 * wq.x * mir, .5 - .5 * wq.y)).r - .5) * .002917) * inb; c = mix(c, WHITE, red * inb); red *= 1. - inb; mark *= 1. - inb; c = mix(c, vec3(.70, .075, .085), wm); }
  // Stripes: coral at the trailing end, crimson through the body (lighter away from the sweep), and a sharp near-black sweep hugging the lower, leading edge;
  // all placed by the masks' position along and across the stripe. A thin coral lip runs round the outside. The inside windows are flat black mesh.
  vec3 body = mix(vec3(.46, .014, .04), vec3(.74, .055, .075), smoothstep(.0008, .0095, -sd.y)); body = mix(vec3(.86, .20, .17), body, smoothstep(.02, .30, sd.z));
  /* the lip is under a pixel wide from far off: leave it out there */
  vec3 fill = mix(body, vec3(.022, .004, .010), smoothstep(-.0020, .0006, sd.y));
  fill = mix(vec3(.82, .17, .15), fill, max(smoothstep(.0003, .0016, sd.x), smoothstep(.0006, .0016, fwidth(sd.x))));
  float pane = edge(sd.x) * (1. - dn); c = mix(c, mix(fill, vec3(.024, .024, .028), med), pane);
  float nose = smoothstep(.405, .45, vP.z) * (1. - dn) * (1. - smoothstep(.55, .9, n0.y)); nose = max(nose, smoothstep(.36, .43, vP.z) * smoothstep(.30, .62, n0.z) * (1. - dn)); float kf = 1. - smoothstep(.0012, .004, fwidth(vP.x) + fwidth(vP.y)), kn = kf * sin(vP.x * 1900.) * sin(vP.y * 1900.); c = mix(c, WHITE * (1. + .05 * kn), nose);   // no photo looks at the very front of the toe square on, so the top photo's skin is drawn down over it
  vec2 m = vec2(vP.z, vS.x); float fine = (1. - smoothstep(.0010, .0030, fwidth(m.x) + fwidth(m.y))) * (1. - smoothstep(.40, .455, vP.z)), all = max(max(max(pane, mark), wm), m3);
  /* never a bevel narrower than four pixels: its slope is taken per pixel pair and stair-stepped */
  float wv = sin((m.x + m.y * .577) * 1750.) + sin((m.x - m.y * .577) * 1750.) + sin(m.y * 2020.), bev = smoothstep(-.0004, max(.0024, 4. * fwidth(sd.x)), sd.x) * (1. - dn);
  // what the masks show decides the moulding: stripes stand proud and glossy, the inside windows sit below the skin
  relief = .0019 * mix(bev, -.8 * bev, med) + (1. - dn) * .0003 * (red - dark) * kf + fine * .00006 * wv * (1. - all); c *= 1. + fine * .04 * wv * (1. - all); gloss = mix(1., mix(.85, 1.3, med), pane); coat = mix(1., mix(1.1, .5, med), pane);
  /* stitching and seams in the photo sit in the surface, so they catch the light too; measured against the photo's local brightness, so a step between two photos is not read as a crease */
  relief += (1. - all) * (1. - dn) * far * (1. - hemz) * (1. - mk) * kf * mix(.0016, .0024, smoothstep(.5, .8, n0.y)) * clamp(lum - lo, -.25, .06);
  { float o = on * (1. - all), sf = 1. - smoothstep(.0012, .0035, fwidth(du) + fwidth(run));   /* the tongue panel sits a millimetre and a half below the overlay stitched round it; the step itself is in the mesh, this is its hemmed edge and the shadow it drops on the panel */
    relief += o * .0016 * smoothstep(-.0012, .0012, du); c *= 1. - o * .36 * (1. - smoothstep(.0, .0028, abs(du + .0008))) * mix(.5, 1., sf);
    for (int i = 0; i < 2; i++) { float row = (1. - smoothstep(.00055, .0011, abs(du - .0048 - .0044 * float(i)))) * o * sf, th = smoothstep(.0, .12, fract(run / .0098)) * (1. - smoothstep(.62, .74, fract(run / .0098)));   /* two rows of stitching round the U: thread proud, holes dark */
      relief += row * (.0007 * th - .0006 * (1. - th)); c *= 1. + row * (.07 * th - .42 * (1. - th)); } }
  float ang = atan(vP.x, vP.z + .30) * 150., knit = smoothstep(.235, .285, vP.y) * smoothstep(-.13, -.20, vP.z) * (1. - smoothstep(.2, .6, fwidth(ang)));   /* chunky rib round the collar */
  relief += knit * .0007 * sin(ang) * (1. - all); c *= 1. + knit * .07 * sin(ang) * (1. - all);
  float tab = (1. - smoothstep(.022, .024, abs(vP.x))) * smoothstep(.2, .5, -n0.z) * smoothstep(.275, .285, vP.y), st = (1. - smoothstep(.0008, .0016, abs(abs(vP.x) - .019))) * step(.45, fract(vP.y * 130.));
  c = mix(c, vec3(.50, .50, .52) * (1. - .45 * st), tab); relief += tab * (.0008 - .0006 * st);   /* pull tab: a woven tape stitched up the back */
  // heel badge: three bars, tallest on the right, tops leaning left
  vec2 h = vec2(-vP.x * mir, vP.y - .236) / 1.15; float bk = smoothstep(.45, .7, -n0.z) * step(vP.z, -.40), bars = 0., hp = smoothstep(.35, .8, -n0.z) * smoothstep(-.37, -.45, vP.z);
  c = mix(c, WHITE * (1. + .05 * sin(vP.y * 1900.) * sin(vP.x * 1900.)), hp);
  relief *= (1. - nose) * (1. - hp);   /* painted zones must not keep the photo's relief underneath */
  relief += .00012 * kn * max(nose, hp * (1. - bars));   /* the back of the heel is plain knit; no photo looks at it */
  bars = cover(bars3(h));
  c = mix(c, vec3(.62, .035, .055), bars * bk);
  float inn = smoothstep(.38, .62, vS.y);   /* anything facing up inside the collar is the inside too, wherever the mesh says the wall is thin */
  inn = max(inn, smoothstep(.45, .65, n0.y) * step(-.46, vP.z) * (1. - smoothstep(-.20, -.17, vP.z)) * (1. - smoothstep(.25, .28, vP.y)) * step(abs(vP.x), .1));
  /* inside: soft pink knit lining (about 1 mm pitch) round the walls, and the coral printed footbed */
  float pf = 1. - smoothstep(.0009, .0026, fwidth(vP.y) + fwidth(vP.z) + fwidth(vP.x)), loop = sin(vP.y * 1400.) * sin((vP.z + vP.x * .6) * 1400.);   /* fades out before it can streak */
  /* the print is drawn (build_photo.py, bedprint), not taken off the photo, whose collar hides the end of it and whose shadow reads as ink. Turned round on the left boot so it still reads */
  float txt = edge((texture2D(bedE, vec2((vP.z + .45) / .35, (mir * (vP.x - .0043) + .0343) / .07)).r - .5) * .003125);
  vec3 bed = mix(vec3(.75, .034, .042), vec3(.06, .011, .015), txt);   /* the photo's bed, 224/52/58 */
  float rr = length(vec2(vP.x / .078, max(-vP.z - .365, 0.) / .115));   /* 0 in the middle of the heel cup, 1 at its rim. Twin of bowl in build_mesh.py */
  /* the bed is an insole: round at the heel, where the cup turns up into lining, flaring forward to run wall to wall */
  float sole2 = length(vec2(vP.x / mix(.078, .135, smoothstep(-.37, -.20, vP.z)), max(-vP.z - .365, 0.) / .115));
  float flr = max(smoothstep(.62, .80, n0.y), (1. - smoothstep(.108, .122, vP.y)) * smoothstep(-.34, -.30, vP.z)) * (1. - smoothstep(.15, .19, vP.y)) * (1. - smoothstep(.77, .85, sole2));
  /* how much light gets down the hole: all of it at the rim, about 0.6 on the floor of the heel cup, a quarter of that on the bed at the toe end under the vamp */
  float dish = mix(.50, 1., smoothstep(0., 1.1, rr));   /* the heel cup is a bowl: darkest in its middle, so it reads as one */
  float occ = mix(.64, 1., smoothstep(.12, .33, vP.y)) * mix(mix(1., mix(.50, .24, flr), smoothstep(-.39, -.21, vP.z)), 1., smoothstep(.17, .27, vP.y) * (1. - flr)) * dish * mix(1.3, 1., flr);   /* the cup darkens evenly towards its middle, bed and lining alike; the pale lining throws light back */
  float seam = 1. - .6 * (1. - smoothstep(0., max(fwidth(flr) * 1.5, 1e-4), abs(flr - .5)));   /* a dark stitched line where lining meets bed */
  vec3 liner = mix(vec3(.97, .64, .68) * (1. + .34 * pf * loop), bed, flr) * seam;
  relief = mix(relief, .00045 * pf * loop * (1. - flr), inn); gloss = mix(gloss, 1.5, inn); coat = mix(coat, 0., inn); diffuseColor.rgb = mix(c, liner * occ, inn); totalEmissiveRadiance += liner * occ * inn * mix(.42, .25, flr);   /* light bounces round inside a pale sock: the wall facing away from the lamp is not black */
  /* the rolled lip (a bead swept round the rim, marked -1 by the mesh) is the same white rib knit as the collar, whichever way it faces */
  float lip = step(vS.y, -.5), rib = sin(ang) * (1. - smoothstep(.2, .6, fwidth(ang)));
  diffuseColor.rgb = mix(diffuseColor.rgb, WHITE * (1. + .05 * rib + .05 * pf * loop), lip); relief = mix(relief, .0005 * rib + .00012 * pf * loop, lip); gloss = mix(gloss, 1., lip);`;
// Plate and studs take the outside photo on both sides: the inside photo is of the dearer model, whose plate is clear.
// Studs are moulded in the colour of the plate they stand on: black on the caps, white elsewhere. The sole photo, blurred, says which.
const STUD = `float gloss = 1.; diffuseColor.rgb = mix(vec3(.022), vec3(.555, .555, .56), smoothstep(.22, .40, dot(texture2D(soleT, plan(vP), 4.5).rgb, vec3(.3, .5, .2))));`;
const PLATE = `
  /* the forefoot underside is solid black on the boot; the photo's reflections had greyed it */
  float dn, lo, gloss = 1.; vec3 sd; vec3 c = shot(vP, normalize(vN0), 0., dn, sd, lo); float blackish = 1. - smoothstep(.05, .24, dot(c, LUM) / ${KEEP});
  gloss = mix(1., 1.7, blackish); /* the black parts are satin, not mirror */ c *= mix(1., smoothstep(.05, .6, dot(c, LUM) / ${KEEP}), smoothstep(.15, .24, vP.z) * dn);
  float blk = (1. - smoothstep(.22, .40, dot(texture2D(soleT, plan(vP), 4.5).rgb, LUM))) * dn; c = mix(c, vec3(.02) + c * .06, blk); gloss = mix(gloss, 2.1, blk);   /* the toe and heel caps are plain black plastic: the photo's studio reflections read as chrome, so only a trace is kept */
  float cap = smoothstep(.415, .44, vP.z) * (1. - dn); c = mix(c, vec3(.022), cap); gloss = mix(gloss, 1.5, cap);
  // The heel counter is painted, not photographed: no photo sees round the back, and the side photo's own shading read as a shelf. White shell, black inlay.
  float hc = (1. - smoothstep(-.37, -.33, vP.z)) * (1. - dn), il = edge(inlay(vP)) * hc; c = mix(mix(c, WHITE, hc), vec3(.02), il); gloss = mix(mix(gloss, 1., hc), 2.3, il);
  coat = mix(mix(mix(1., .7, hc), .10, max(max(blackish * (1. - hc), blk), cap)), .05, il); diffuseColor.rgb = c;`;

export async function loadBoots(aniso = 8) {
  const load = f => new T.TextureLoader().loadAsync(`./assets/boot-${f}.jpg`).then(t => { t.flipY = false; t.anisotropy = aniso; t.colorSpace = T.SRGBColorSpace; return t; });
  const edge = f => new T.TextureLoader().loadAsync(`./assets/boot-${f}-edge.png`).then(t => { t.flipY = false; return t; });
  const [geo, med, latE, medE, topE, wordE, bedE, ...tex] = await Promise.all([parts(), load('med'), edge('lat'), edge('med'), edge('top'), edge('word'), edge('bed'), ...['lat', 'top', 'sole', 'lat-l', 'top-l', 'sole-l'].map(load)]);
  return [0, 1].map(left => {   // the left boot is the right one mirrored, with its lettering turned back round in its own photos
    const u = { latT: { value: tex[left * 3] }, medT: { value: med }, topT: { value: tex[left * 3 + 1] }, soleT: { value: tex[left * 3 + 2] }, mir: { value: left ? -1 : 1 }, latE: { value: latE }, medE: { value: medE }, topE: { value: topE }, wordE: { value: wordE }, bedE: { value: bedE } };
    const plate = () => patch(new T.MeshPhysicalMaterial({ roughness: .26, clearcoat: 1, clearcoatRoughness: .08 }), u, false, PLATE), stud = patch(new T.MeshPhysicalMaterial({ roughness: .3, clearcoat: .8, clearcoatRoughness: .12 }), u, false, STUD);   // moulded in the plate's white, not the photo's shading
    // the upper is dithered: the dark end of the footbed is a slow gradient that otherwise shows its 8-bit steps as stripes
    const mats = { upper: patch(new T.MeshPhysicalMaterial({ roughness: .5, clearcoat: .22, clearcoatRoughness: .35, dithering: true }), u, true, UPPER), plate: plate(),
      spine: new T.MeshPhysicalMaterial({ color: new T.Color(.76, .03, .05), roughness: .3, clearcoat: .8, clearcoatRoughness: .15 }), shanks: stud, tips: stud };
    const g = new T.Group(), skin = new T.Group(); skin.scale.x = left ? -1 : 1; g.add(skin);
    for (const [k, m] of Object.entries(mats)) { const o = new T.Mesh(geo[k], m); o.castShadow = o.receiveShadow = true; skin.add(o); }
    return g;
  });
}
