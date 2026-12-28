// Motor de recorridos 3D de Nexlora: un producto que se arma, se abre y se explica al deslizar.
// Lo usan la página de muestra (index.html) y la sección «Recorrido 3D» de Nexlora Shop (pieza.html).
// Cada modelo es una función que devuelve { grupo, partes, mover(p), camara(p), fondo(p) } con p de 0 a 1.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const tramo = (p, a, b) => { const t = lim((p - a) / (b - a)); return t * t * t * (t * (t * 6 - 15) + 10); };
const mezcla = (a, b, t) => a + (b - a) * t;
const color = c => new THREE.Color(c);
const mezclaColor = (a, b, t) => color(a).lerp(color(b), t);

/* ---------- geometría ---------- */
// Perfil de torno con esquinas redondeadas: [radio, altura, redondeo]
function perfil(pts) {
  const out = [];
  pts.forEach(([x, y, r = 0], i) => {
    const P = new THREE.Vector2(x, y), A = pts[i - 1], B = pts[i + 1];
    if (!r || !A || !B) { out.push(P); return; }
    const a = new THREE.Vector2(A[0], A[1]).sub(P), b = new THREE.Vector2(B[0], B[1]).sub(P);
    const pa = P.clone().add(a.setLength(Math.min(r, a.length() * 0.49))), pb = P.clone().add(b.setLength(Math.min(r, b.length() * 0.49)));
    for (let k = 0; k <= 8; k++) { const t = k / 8, u = 1 - t; out.push(new THREE.Vector2(u * u * pa.x + 2 * u * t * P.x + t * t * pb.x, u * u * pa.y + 2 * u * t * P.y + t * t * pb.y)); }
  });
  return out;
}
// El perfil puede venir en cualquier sentido: se ordena para que las caras miren hacia afuera.
const torno = (pts, seg = 96) => { const q = perfil(pts); let a = 0; for (let i = 1; i < q.length; i++) a += (q[i].x + q[i - 1].x) * (q[i].y - q[i - 1].y); return new THREE.LatheGeometry(a < 0 ? q.reverse() : q, seg); };
const cil = (r, h, seg = 48, r2 = r) => { const b = Math.min(0.012, h * 0.2, r * 0.3); return torno([[0, -h / 2], [r, -h / 2, b], [r2, h / 2, b], [0, h / 2]], seg); };

// Superficie paramétrica (u da la vuelta). Une la costura para que no se vea la línea.
function superficie(nu, nv, fn, vueltasUV = 1, altoUV = 1) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { pos.push(...fn(i / nu, j / nv)); uv.push((i / nu) * vueltasUV, (j / nv) * altoUV); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const n = g.attributes.normal;
  for (let j = 0; j <= nv; j++) { const a = j * (nu + 1), b = a + nu; const m = V(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, m.x, m.y, m.z); n.setXYZ(b, m.x, m.y, m.z); }
  return g;
}
const potencia = (c, e) => Math.sign(c) * Math.pow(Math.abs(c), e);
// Barrido de una sección redondeada (a = grueso, b = ancho) por una curva plana en XY.
function barrido(curva, a, b, n = 120, e = 0.6, puntas = 0.03) {
  return superficie(40, n, (u, v) => {
    const P = curva.getPointAt(v), T = curva.getTangentAt(v), w = u * Math.PI * 2;
    const k = Math.pow(lim(Math.min(v, 1 - v) / puntas), 0.5) || 0.0001;
    const x = potencia(Math.cos(w), e) * a * k, z = potencia(Math.sin(w), e) * b * k;
    return [P.x - T.y * x, P.y + T.x * x, z];
  }, 1, 1);
}
function cajaRedonda(w, h, d, r, bisel) {
  const x = w / 2 - bisel, y = h / 2 - bisel, s = new THREE.Shape(); r = Math.max(0.001, r - bisel);
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y);
  s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.0001, d - bisel * 2), bevelSize: bisel, bevelThickness: bisel, bevelSegments: 6, curveSegments: 14 });
  g.translate(0, 0, -(d - bisel * 2) / 2); return g;
}

/* ---------- texturas dibujadas aquí mismo (sin descargas) ---------- */
function lienzo(w, h, pinta, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; pinta(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); } return t;
}
const tejido = (rx, ry) => lienzo(64, 64, (g, w, h) => {
  g.fillStyle = '#555'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const G = g.createRadialGradient(x * 8 + 4 + (y % 2) * 4, y * 8 + 4, 0, x * 8 + 4 + (y % 2) * 4, y * 8 + 4, 5); G.addColorStop(0, '#fff'); G.addColorStop(1, 'rgba(60,60,60,0)'); g.fillStyle = G; g.fillRect(0, 0, w, h); }
}, [rx, ry]);
const malla = () => lienzo(1024, 1024, (g, w) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, w); g.fillStyle = '#000'; for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { g.beginPath(); g.arc(x * 16 + 8 + (y % 2) * 8, y * 16 + 8, 5, 0, 7); g.fill(); } });
function circuito() {
  return lienzo(1024, 1024, (g, w) => {
    g.fillStyle = '#14563f'; g.fillRect(0, 0, w, w); let s = 7; const al = () => (s = (s * 16807) % 2147483647) / 2147483647;
    g.strokeStyle = '#2f8a63'; g.lineWidth = 4;
    for (let i = 0; i < 90; i++) { let x = al() * w, y = al() * w; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 3; k++) { const d = 40 + al() * 120; if (k % 2) x += d; else y += d; g.lineTo(x, y); if (al() > 0.5) { x += 22; y += 22; g.lineTo(x, y); } } g.stroke(); g.fillStyle = '#d9b65c'; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); }
  });
}
export function rotulo(texto, tinta = '#23180c') {
  return lienzo(1024, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.fillStyle = tinta; g.textAlign = 'center'; g.textBaseline = 'middle';
    let t = 150; do { g.font = `600 ${t}px "Instrument Sans", system-ui, sans-serif`; t -= 6; } while (g.measureText(texto).width > w * 0.92 && t > 30);
    g.fillText(texto, w / 2, h / 2);
  });
}

const metal = (c = '#d5d8dc', r = 0.22) => new THREE.MeshStandardMaterial({ color: c, metalness: 1, roughness: r });
const mate = (c, r = 0.6) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
const pieza = (g, m, padre, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; padre?.add(o); return o; };
const ancla = (padre, x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); padre.add(o); return o; };

/* ---------- 1. Audífonos ---------- */
function audifonos({ tono = '#2f5d50', fondo = '#dfe6e3', nombres = [] }) {
  const grupo = new THREE.Group(), cuerpo = new THREE.MeshPhysicalMaterial({ color: tono, metalness: 0.55, roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.35 });
  const tela = new THREE.MeshStandardMaterial({ color: mezclaColor(tono, '#0e1413', 0.45), roughness: 0.95, bumpMap: tejido(60, 14), bumpScale: 1.2 });
  const acero = metal('#dfe2e5', 0.16), oscuro = mate('#1b1e20', 0.55), cobre = metal('#c9753d', 0.3);
  const copa = lado => {
    const g = new THREE.Group(); g.rotation.z = -lado * Math.PI / 2; g.position.x = lado * 0.86;
    const p = {}; const nueva = k => { const q = new THREE.Group(); q.scale.z = 0.82; g.add(q); return (p[k] = q); };
    const carcasa = nueva('carcasa');
    pieza(torno([[0, 0.27], [0.34, 0.262, 0.2], [0.6, 0.2, 0.2], [0.66, 0.02, 0.1], [0.655, -0.04, 0.012], [0.625, -0.04, 0.012], [0.6, 0.12, 0.1], [0, 0.2]], 128), cuerpo, carcasa);
    const placa = pieza(cil(0.2, 0.02, 64), acero, carcasa, 0, 0.268, 0); placa.scale.z = 1 / 0.82;
    const bateria = nueva('bateria'); const pila = pieza(cajaRedonda(0.5, 0.36, 0.09, 0.05, 0.02), metal('#c4c9ce', 0.42), bateria); pila.rotation.x = Math.PI / 2;
    const franja = pieza(cajaRedonda(0.14, 0.362, 0.093, 0.01, 0.004), mate('#e07a2b', 0.5), bateria, -0.14); franja.rotation.x = Math.PI / 2;
    const placaE = nueva('placa'); const tex = circuito(); tex.colorSpace = THREE.SRGBColorSpace;
    pieza(cil(0.52, 0.03, 96), mate('#14563f', 0.5), placaE); const cara = pieza(new THREE.CircleGeometry(0.505, 64), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 }), placaE, 0, 0.0165, 0); cara.rotation.x = -Math.PI / 2;
    [[0, 0, 0.2, 0.2], [0.27, 0.1, 0.11, 0.15], [-0.26, 0.14, 0.13, 0.09], [-0.2, -0.24, 0.12, 0.12], [0.16, -0.3, 0.2, 0.07], [0.33, -0.12, 0.05, 0.09], [0.02, 0.33, 0.18, 0.08]].forEach(([x, z, w, d], i) => { const c = pieza(cajaRedonda(w, d, 0.04, 0.012, 0.005), i % 3 === 1 ? acero : oscuro, placaE, x, 0.036, z); c.rotation.x = -Math.PI / 2; });
    const iman = nueva('iman'); pieza(torno([[0.09, -0.07], [0.3, -0.07, 0.02], [0.3, 0.07, 0.02], [0.09, 0.07, 0.02], [0.09, -0.07]], 96), metal('#8f969d', 0.3), iman); pieza(cil(0.36, 0.03, 96), oscuro, iman, 0, -0.07, 0);
    const bobina = nueva('bobina'); for (let i = 0; i < 9; i++) { const t = pieza(new THREE.TorusGeometry(0.235, 0.0085, 10, 90), cobre, bobina, 0, -0.06 + i * 0.015, 0); t.rotation.x = Math.PI / 2; }
    const membrana = nueva('membrana');
    pieza(superficie(180, 40, (u, v) => { const r = 0.5 * v + 0.0001, w = -u * Math.PI * 2; const y = v < 0.42 ? 0.1 * Math.sqrt(1 - (v / 0.42) ** 2) : 0.028 * Math.sin((v - 0.42) / 0.58 * Math.PI) + 0.005 * Math.sin(u * Math.PI * 2 * 30 + v * 9) * Math.sin((v - 0.42) / 0.58 * Math.PI); return [Math.cos(w) * r, -y, Math.sin(w) * r]; }), new THREE.MeshPhysicalMaterial({ color: '#c9ccd0', metalness: 0.75, roughness: 0.3, side: THREE.DoubleSide, clearcoat: 0.4 }), membrana);
    pieza(torno([[0.49, -0.025], [0.57, -0.025, 0.012], [0.57, 0.03, 0.012], [0.49, 0.03, 0.012], [0.49, -0.025]], 96), oscuro, membrana);
    const rejilla = nueva('rejilla'); const a = malla();
    const r1 = pieza(new THREE.CircleGeometry(0.55, 96), new THREE.MeshStandardMaterial({ color: '#cfd3d6', metalness: 0.9, roughness: 0.35, alphaMap: a, alphaTest: 0.5, side: THREE.DoubleSide }), rejilla); r1.rotation.x = Math.PI / 2;
    pieza(torno([[0.54, -0.02], [0.6, -0.02, 0.01], [0.6, 0.02, 0.01], [0.54, 0.02, 0.01], [0.54, -0.02]], 96), acero, rejilla);
    const cojin = nueva('cojin');
    pieza(superficie(160, 40, (u, v) => { const w = -u * Math.PI * 2, f = v * Math.PI * 2, R = 0.47 + potencia(Math.cos(f), 0.75) * 0.165, y = potencia(Math.sin(f), 0.75) * 0.13; return [Math.cos(w) * R, y, Math.sin(w) * R]; }), tela, cojin);
    // posiciones de reposo (hacia afuera es +y) y puesto en la vista abierta
    const orden = { cojin: [-0.17, -2.05], rejilla: [-0.05, -1.45], membrana: [-0.02, -0.92], bobina: [0.02, -0.42], iman: [0.04, 0.02], placa: [0.1, 0.55], bateria: [0.15, 1.02], carcasa: [0, 1.62] };
    for (const [k, [y]] of Object.entries(orden)) p[k].position.y = y;
    return { g, p, orden };
  };
  const der = copa(1), izq = copa(-1); grupo.add(der.g, izq.g);
  const banda = new THREE.Group(); grupo.add(banda);
  const arco = new THREE.CatmullRomCurve3([V(-0.95, 0.92), V(-0.99, 1.2), V(-0.86, 1.62), V(-0.48, 1.95), V(0, 2.06), V(0.48, 1.95), V(0.86, 1.62), V(0.99, 1.2), V(0.95, 0.92)], false, 'centripetal');
  const almoh = new THREE.CatmullRomCurve3([V(-0.84, 1.44), V(-0.7, 1.66), V(-0.4, 1.86), V(0, 1.94), V(0.4, 1.86), V(0.7, 1.66), V(0.84, 1.44)], false, 'centripetal');
  pieza(barrido(arco, 0.034, 0.15, 160, 0.55), cuerpo, banda); const tb = tela.clone(); tb.bumpMap = tejido(8, 40); pieza(barrido(almoh, 0.07, 0.17, 120, 0.75, 0.1), tb, banda);
  for (const l of [-1, 1]) { const v = pieza(cil(0.034, 0.62, 32), acero, banda, l * 0.945, 0.82, 0); v.rotation.z = l * 0.02; pieza(cil(0.06, 0.1, 40), cuerpo, banda, l * 0.95, 0.63, 0); }
  grupo.position.y = -0.62;
  const raiz = new THREE.Group(); raiz.add(grupo);
  const def = ['Almohadilla', 'Rejilla', 'Membrana', 'Bobina de cobre', 'Imán', 'Placa', 'Batería', 'Carcasa'];
  const llaves = ['cojin', 'rejilla', 'membrana', 'bobina', 'iman', 'placa', 'bateria', 'carcasa'];
  const alto = [0.63, 0.6, 0.57, 0.24, 0.36, 0.52, 0.25, 0.66];
  const partes = llaves.map((k, i) => ({ nombre: nombres[i] || def[i], lado: i % 2 ? 1 : -1, arriba: ancla(der.p[k], -alto[i], 0, 0), abajo: ancla(der.p[k], alto[i], 0, 0), tope: ancla(der.p[k], (i % 2 ? -1 : 1) * 0.74, 0, 0) }));
  return {
    grupo: raiz, partes, etiquetas: p => tramo(p, 0.42, 0.52) * (1 - tramo(p, 0.76, 0.82)),
    tono(c) { cuerpo.color.set(c); const o = mezclaColor(c, '#0e1413', 0.45); tela.color.copy(o); tb.color.copy(o); },
    mover(p, vertical) {
      const e = tramo(p, 0.14, 0.46) * (1 - tramo(p, 0.8, 0.98)), s = Math.min(1, e * 1.6), t = tramo(e, 0, 1);
      for (const [k, [y0, y1]] of Object.entries(der.orden)) der.p[k].position.y = mezcla(y0, y1, t);
      der.g.position.set(mezcla(0.86, 0.2, t), mezcla(0, 0.62, t), 0);
      banda.position.y = s * 5; izq.g.position.x = -0.86 - s * 6; banda.visible = izq.g.visible = s < 0.995;
      raiz.rotation.z = vertical * t * Math.PI / 2;
      der.p.carcasa.rotation.y = t * 0.5; der.p.placa.rotation.y = -t * 0.35;
      return e;
    },
    camara(p, vertical) {
      const e = tramo(p, 0.14, 0.44) * (1 - tramo(p, 0.8, 0.98)), g = mezcla(mezcla(-0.62, -0.15, tramo(p, -0.2, 0.14)), mezcla(vertical ? 0.62 : 0.82, vertical ? -0.5 : 0.42, tramo(p, 0.36, 0.84)), e) + tramo(p, 0.86, 1.2) * 0.5;
      return { mira: V(0, 0, 0), giro: vertical * e > 0.5 ? g * 0.6 : g, alza: mezcla(0.12, vertical ? 0.5 : 0.28, e), w: mezcla(2.6, vertical ? 2.7 : 4.6, e), h: mezcla(3.5, vertical ? 5.2 : 2.5, e) };
    },
    fondo: () => color(fondo), radio: 3.2,
  };
}

/* ---------- 2. Perfume ---------- */
function perfume({ tono = '#c9781f', fondo = '#4a2530', marca = 'Tu marca', nombres = [] }) {
  const raiz = new THREE.Group(), g = new THREE.Group(); raiz.add(g); g.position.y = -0.25;
  const oro = metal('#d9b878', 0.2), acero = metal('#dfe2e5', 0.2);
  const cuerpo = new THREE.Group(); g.add(cuerpo);
  const liquido = new THREE.MeshPhysicalMaterial({ color: '#ffffff', transmission: 1, thickness: 0.55, ior: 1.36, roughness: 0.02, attenuationColor: color(tono), attenuationDistance: 0.6, emissive: color(tono), emissiveIntensity: 0.22 });
  const gl = cajaRedonda(1.24, 1.12, 0.5, 0.11, 0.06), cl = [], pl = gl.attributes.position;
  for (let i = 0; i < pl.count; i++) { const y = pl.getY(i) / 1.12 + 0.5, b = Math.abs(pl.getX(i)) / 0.62, k = mezcla(0.62, 1.12, y) * (1 - 0.42 * b ** 5); cl.push(k, k, k); }
  gl.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); liquido.vertexColors = true;
  const liq = pieza(gl, liquido, cuerpo, 0, -0.12, 0); liq.castShadow = false;
  const vidrio = new THREE.MeshPhysicalMaterial({ color: '#000000', transparent: true, roughness: 0.03, ior: 1.8, envMapIntensity: 0.8, depthWrite: false });
  // Vidrio: solo se ve el reflejo y el borde; el centro queda limpio.
  vidrio.onBeforeCompile = q => { q.fragmentShader = q.fragmentShader.replace('#include <opaque_fragment>', `float bordeV = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 2.5);
    float brilloV = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)); diffuseColor.a = clamp(brilloV * 1.1 + bordeV * 0.35, 0.03, 1.0); outgoingLight = outgoingLight / max(diffuseColor.a, 0.05) + bordeV * 0.25;
    #include <opaque_fragment>`); };
  const vid = pieza(cajaRedonda(1.42, 1.56, 0.68, 0.17, 0.09), vidrio, cuerpo); vid.renderOrder = 3; vid.castShadow = false;
  const fondoV = pieza(cajaRedonda(1.3, 0.16, 0.56, 0.06, 0.04), new THREE.MeshPhysicalMaterial({ color: '#fff', transmission: 1, thickness: 0.3, ior: 1.5, roughness: 0, attenuationColor: color('#f3dcbc'), attenuationDistance: 1.5 }), cuerpo, 0, -0.78, 0); fondoV.castShadow = false;
  const txt = new THREE.MeshBasicMaterial({ map: rotulo(marca, '#fff3df'), transparent: true, depthWrite: false }); const et = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 0.51), txt); et.position.set(0, -0.08, 0.355); et.renderOrder = 4; cuerpo.add(et);
  const cuello = pieza(cil(0.2, 0.16, 64), oro, cuerpo, 0, 0.84, 0);
  const bomba = new THREE.Group(); g.add(bomba);
  pieza(cil(0.23, 0.13, 72), oro, bomba, 0, 0.95, 0); pieza(cil(0.13, 0.42, 48), acero, bomba, 0, 0.72, 0); pieza(cil(0.026, 1.05, 24), new THREE.MeshPhysicalMaterial({ color: '#f7f3ea', roughness: 0.25 }), bomba, 0, 0.04, 0);
  const resorte = new THREE.Group(); g.add(resorte);
  class Espiral extends THREE.Curve { getPoint(t, o = V()) { const a = t * Math.PI * 14; return o.set(Math.cos(a) * 0.075, (t - 0.5) * 0.26, Math.sin(a) * 0.075); } }
  pieza(new THREE.TubeGeometry(new Espiral(), 260, 0.011, 10), acero, resorte, 0, 0.98, 0);
  const boton = new THREE.Group(); g.add(boton); pieza(torno([[0, 1.0], [0.145, 1.0, 0.02], [0.145, 1.2, 0.05], [0, 1.215]], 72), oro, boton); const boq = pieza(cil(0.024, 0.03, 24), mate('#1f1a14'), boton, 0, 1.12, 0.143); boq.rotation.x = Math.PI / 2;
  const tapa = new THREE.Group(); g.add(tapa);
  const madera = lienzo(512, 512, (c, w, h) => { c.fillStyle = '#4a2c1a'; c.fillRect(0, 0, w, h); let s = 3; const al = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 260; i++) { c.strokeStyle = `rgba(${al() > 0.5 ? '24,12,6' : '128,80,46'},${al() * 0.35})`; c.lineWidth = 0.5 + al() * 2.4; const x = al() * w; c.beginPath(); c.moveTo(x, 0); c.bezierCurveTo(x + al() * 20 - 10, h / 3, x + al() * 26 - 13, h * 0.66, x, h); c.stroke(); } }); madera.colorSpace = THREE.SRGBColorSpace;
  pieza(torno([[0.27, 0.9], [0.36, 0.9, 0.02], [0.36, 1.5, 0.05], [0, 1.5]], 96), new THREE.MeshPhysicalMaterial({ map: madera, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.4 }), tapa); pieza(cil(0.363, 0.035, 96), oro, tapa, 0, 0.935, 0);
  // rocío
  const N = 900, dir = [], gp = new THREE.BufferGeometry(), pp = new Float32Array(N * 3); let sm = 11; const al = () => (sm = (sm * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < N; i++) { const a = al() * 6.283, r = Math.sqrt(al()) * 0.42; dir.push([Math.cos(a) * r, Math.sin(a) * r, 0.5 + al() * 0.9, al()]); }
  gp.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  const bruma = new THREE.Points(gp, new THREE.PointsMaterial({ size: 0.05, transparent: true, depthWrite: false, color: '#fff6e6', map: lienzo(32, 32, c => { const G = c.createRadialGradient(16, 16, 0, 16, 16, 16); G.addColorStop(0, '#fff'); G.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = G; c.fillRect(0, 0, 32, 32); }) })); bruma.position.set(0, 1.12, 0.17); bruma.frustumCulled = false; boton.add(bruma);
  const def = ['Tapa de madera', 'Atomizador', 'Resorte', 'Bomba y tubo', 'Frasco'];
  const partes = [ancla(tapa, 0.36, 1.2, 0), ancla(boton, 0.145, 1.1, 0), ancla(resorte, 0.08, 0.98, 0), ancla(bomba, 0.13, 0.66, 0), ancla(cuerpo, 0.71, -0.1, 0)].map((a, i) => ({ nombre: nombres[i] || def[i], lado: i % 2 ? -1 : 1, derecha: a }));
  [ancla(boton, -0.145, 1.1, 0), ancla(bomba, -0.13, 0.66, 0)].forEach((a, i) => { partes[i * 2 + 1].izquierda = a; });
  return {
    grupo: raiz, partes, etiquetas: p => tramo(p, 0.38, 0.48) * (1 - tramo(p, 0.62, 0.68)),
    tono(c) { liquido.attenuationColor.set(c); liquido.emissive.set(c); }, marca(t) { txt.map.dispose(); txt.map = rotulo(t || 'Tu marca', '#fff3df'); },
    mover(p) {
      const e = tramo(p, 0.12, 0.42) * (1 - tramo(p, 0.64, 0.8)), fuera = tramo(p, 0.12, 0.42);
      cuerpo.position.y = -0.62 * e; bomba.position.y = 0.72 * e; resorte.position.y = 1.02 * e; boton.position.y = 1.22 * e;
      tapa.position.set(tramo(p, 0.64, 0.8) * 1.3, mezcla(1.55 * fuera, -1.68, tramo(p, 0.66, 0.84)), tramo(p, 0.64, 0.8) * 0.35); tapa.rotation.z = -tramo(p, 0.64, 0.84) * 0.0;
      const aprieta = tramo(p, 0.82, 0.86) * (1 - tramo(p, 0.95, 1)); boton.position.y -= aprieta * 0.05;
      const t = lim((p - 0.84) / 0.16); bruma.visible = t > 0 && t < 1;
      if (bruma.visible) { for (let i = 0; i < N; i++) { const [x, y, z, q] = dir[i], f = lim(t * 1.7 - q * 0.7), k = 1 - Math.pow(1 - f, 2.2); pp[i * 3] = x * k * 1.5; pp[i * 3 + 1] = y * k * 1.5 - k * k * 0.12; pp[i * 3 + 2] = z * k * 1.5; } gp.attributes.position.needsUpdate = true; bruma.material.opacity = 0.95 * (1 - tramo(t, 0.55, 1)); }
      raiz.rotation.y = mezcla(-0.55, 0.42, tramo(p, -0.2, 0.55)) - tramo(p, 0.66, 0.88) * 0.35;
    },
    camara(p) { const e = tramo(p, 0.12, 0.4) * (1 - tramo(p, 0.64, 0.8)); return { mira: V(0.3 * tramo(p, 0.64, 0.8), mezcla(0.12, 0.62, e), 0), giro: 0, alza: mezcla(0.14, 0.06, e), w: mezcla(2.5, 3.3, tramo(p, 0.64, 0.8)), h: mezcla(3.1, 5.5, e) }; },
    fondo: () => color(fondo), radio: 3.4,
  };
}

/* ---------- 3. Lámpara que se imprime ---------- */
function lampara({ tono = '#f2ede4', fondo = '#c5ccd4', nombres = [] }) {
  const raiz = new THREE.Group(), H = 1.9, plano = new THREE.Plane(V(0, -1, 0), 0);
  const radio = y => 0.5 + 0.26 * Math.sin(y * Math.PI * 0.86 + 0.25) - 0.1 * y;
  const forma = (u, y) => { const w = -u * Math.PI * 2, r = radio(y) * (1 + 0.055 * Math.cos(18 * (w + y * 1.15))); return [Math.cos(w) * r, y * H, Math.sin(w) * r]; };
  const capas = lienzo(8, 256, (g, w, h) => { for (let y = 0; y < h; y++) { g.fillStyle = `hsl(0 0% ${50 + 50 * Math.sin(y / 256 * Math.PI * 2 * 8)}%)`; g.fillRect(0, y, w, 1); } }, [1, 14]);
  const brillo = lienzo(4, 256, (g, w, h) => { const G = g.createLinearGradient(0, h, 0, 0); G.addColorStop(0, '#5a2a08'); G.addColorStop(0.28, '#ffc070'); G.addColorStop(0.45, '#fff0cf'); G.addColorStop(0.7, '#ffb45e'); G.addColorStop(1, '#8a4412'); g.fillStyle = G; g.fillRect(0, 0, w, h); }); brillo.colorSpace = THREE.SRGBColorSpace;
  const plastico = new THREE.MeshPhysicalMaterial({ color: tono, roughness: 0.42, sheen: 0.3, bumpMap: capas, bumpScale: 1.6, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: brillo, emissiveIntensity: 0, clippingPlanes: [plano], clipShadows: true });
  const pantalla = new THREE.Group(); raiz.add(pantalla); const piel = pieza(superficie(420, 110, (u, v) => forma(u, v)), plastico, pantalla);
  const base = new THREE.Group(); raiz.add(base);
  pieza(torno([[0, -0.1], [0.5, -0.1, 0.03], [0.5, 0, 0.03], [0, 0]], 96), new THREE.MeshStandardMaterial({ color: '#2b2f35', roughness: 0.5 }), base);
  const foco = new THREE.Group(); raiz.add(foco); pieza(cil(0.13, 0.26, 48), mate('#e9e6df', 0.4), foco, 0, 0.13, 0); pieza(cil(0.115, 0.14, 48), metal('#c9ced3', 0.3), foco, 0, 0.32, 0);
  const ampolla = new THREE.MeshStandardMaterial({ color: '#fffaf0', roughness: 0.25, emissive: '#ffcf8a', emissiveIntensity: 0 });
  pieza(torno([[0.1, 0.38], [0.13, 0.46, 0.05], [0.25, 0.68, 0.14], [0.2, 0.88, 0.12], [0, 0.93]], 64), ampolla, foco);
  const luz = new THREE.PointLight('#ffb566', 0, 14, 1.6); luz.position.y = 0.75; const sitioLuz = ancla(raiz, 0, 0.75, 0);
  // impresora: cama y boquilla
  const cama = new THREE.Group(); raiz.add(cama); const c1 = pieza(cajaRedonda(2.7, 2.7, 0.07, 0.1, 0.02), new THREE.MeshStandardMaterial({ color: '#8f6a2c', metalness: 0.35, roughness: 0.6 }), cama, 0, -0.14, 0); c1.rotation.x = -Math.PI / 2;
  const rej = pieza(new THREE.PlaneGeometry(2.5, 2.5), new THREE.MeshStandardMaterial({ roughness: 0.75, map: lienzo(512, 512, (g, w) => { g.fillStyle = '#a77d3a'; g.fillRect(0, 0, w, w); g.strokeStyle = '#8a6528'; g.lineWidth = 2; for (let i = 0; i <= 10; i++) { g.strokeRect(0, 0, i * 51.2, w); g.strokeRect(0, 0, w, i * 51.2); } }) }), cama, 0, -0.102, 0); rej.rotation.x = -Math.PI / 2; rej.material.map.colorSpace = THREE.SRGBColorSpace;
  const cabezal = new THREE.Group(); raiz.add(cabezal); pieza(torno([[0, 0], [0.02, 0], [0.075, 0.13, 0.01], [0.075, 0.19], [0, 0.19]], 6), metal('#d7a24a', 0.3), cabezal); pieza(cajaRedonda(0.24, 0.17, 0.2, 0.02, 0.01), metal('#b9bfc6', 0.4), cabezal, 0, 0.27, 0);
  for (let i = 0; i < 7; i++) pieza(cil(0.13, 0.02, 40), metal('#c9ced3', 0.35), cabezal, 0, 0.4 + i * 0.045, 0); pieza(cajaRedonda(0.4, 0.36, 0.34, 0.05, 0.02), mate('#e2572b', 0.45), cabezal, 0, 0.9, 0);
  const def = ['Pantalla', 'Bombillo LED', 'Base'];
  const partes = [ancla(pantalla, 0.7, H * 0.55, 0), ancla(foco, 0.24, 0.72, 0), ancla(base, 0.5, -0.05, 0)].map((a, i) => ({ nombre: nombres[i] || def[i], lado: 1, derecha: a }));
  const escala = new THREE.Vector3();
  return {
    grupo: raiz, partes, etiquetas: p => tramo(p, 0.58, 0.63) * (1 - tramo(p, 0.7, 0.74)),
    tono(c) { plastico.color.set(c); },
    mover(p) {
      const imp = lim((p + 0.04) / 0.47), hecho = imp >= 1, y = imp * H, u = (imp * 120) % 1;
      const abre = tramo(p, 0.48, 0.6) * (1 - tramo(p, 0.71, 0.8)), sale = tramo(p, 0.44, 0.54), on = tramo(p, 0.81, 0.92);
      raiz.position.y = -0.85; raiz.updateMatrixWorld(); escala.setFromMatrixScale(raiz.matrixWorld);
      const y0 = raiz.getWorldPosition(V()).y; plano.constant = hecho ? 1e3 : y0 + Math.max(0.004, y) * escala.y;
      const q = forma(u, imp); cabezal.position.set(q[0], y + sale * 3, q[2]); cabezal.visible = sale < 0.99;
      pantalla.position.y = abre * 1.15; foco.visible = base.visible = p > 0.44; const sube = 1 - tramo(p, 0.46, 0.58); foco.position.y = -sube * 0.02; foco.scale.setScalar(Math.max(0.001, tramo(p, 0.47, 0.56)));
      foco.position.y = abre * 0.25; luz.intensity = on * 26; ampolla.emissiveIntensity = on * 3; plastico.emissiveIntensity = on * 0.95;
      raiz.rotation.y = p * 0.9; piel.castShadow = on < 0.5;
      return on;
    },
    foco: luz, sitioLuz,
    luz: p => 1 - 0.93 * tramo(p, 0.79, 0.92) * (1 - tramo(p, 1.25, 1.9)),
    camara(p) { const e = tramo(p, 0.48, 0.6) * (1 - tramo(p, 0.71, 0.8)); return { mira: V(0, mezcla(0.12, 0.5, e), 0), giro: 0.35, alza: mezcla(mezcla(0.34, 0.16, tramo(p, 0, 0.45)), 0.1, tramo(p, 0.8, 1)), w: 2.9, h: mezcla(mezcla(2.5, 3.1, tramo(p, 0, 0.4)), 4.1, e) }; },
    fondo: p => mezclaColor(fondo, '#0d1016', tramo(p, 0.79, 0.92)), radio: 3.4,
  };
}

/* ---------- 4. Torre que se abre por pisos ---------- */
async function torre({ fondo = '#a9c0cf', nombres = [] }) {
  const base = new URL('../torre3d/', import.meta.url).href, L = new GLTFLoader();
  const [gt, ga] = await Promise.all([L.loadAsync(base + 'torre.glb'), L.loadAsync(base + 'apto.glb')]);
  const raiz = new THREE.Group(), g = gt.scene, apto = ga.scene, E = 1 / 26, PISO = 14, FH = 3.3, LOBBY = 6.5; raiz.add(g); g.add(apto); g.scale.setScalar(E); g.position.y = -48 * E;
  const pisos = [], otros = {};
  g.traverse(o => { const m = /^piso_(\d+)$/.exec(o.name); if (m) pisos[+m[1]] = o; if (/^(corona|entorno|lobby|letrero)$/.test(o.name)) otros[o.name] = o;
    if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; const n = o.material.name || '';
    if (/Vidrio|Baranda/.test(n)) { o.material = o.material.clone(); Object.assign(o.material, { transparent: true, depthWrite: false, opacity: n === 'Baranda' ? 0.3 : 0.8, roughness: 0.08, metalness: 0.75 }); if (n === 'Vidrio') o.material.color.set('#5f7f95'); o.castShadow = false; } });
  apto.scale.setScalar(1.55); const yp = LOBBY + (PISO - 1) * FH + 0.5; apto.visible = false;
  const mk = (n, x, y) => ancla(pisos[n], x, y, 0);
  const def = ['Penthouse', 'Piso 14', 'Lobby'];
  const partes = [mk(25, 13.3, 87.5), mk(PISO, 13.3, 50.5), ancla(otros.lobby || g, 11.5, 3.5, 0)].map((a, i) => ({ nombre: nombres[i] || def[i], lado: 1, derecha: a }));
  return {
    grupo: raiz, partes, etiquetas: p => tramo(p, 0.3, 0.38) * (1 - tramo(p, 0.46, 0.52)), tono() {},
    mover(p) {
      const sep = tramo(p, 0.08, 0.34) * (1 - tramo(p, 0.46, 0.62)), abre = tramo(p, 0.46, 0.68);
      for (let n = 1; n <= 26; n++) if (pisos[n]) pisos[n].position.y = (n - PISO) * sep * 2.6 + (n >= PISO ? abre * 70 : 0);
      if (pisos[PISO]) pisos[PISO].visible = abre < 0.5 || true;
      if (otros.corona) otros.corona.position.y = 13 * sep * 2.6 + abre * 70;
      const abajo = -13 * sep * 2.6; for (const k of ['entorno', 'lobby']) if (otros[k]) otros[k].position.y = abajo;
      if (otros.letrero) { otros.letrero.userData.y ??= otros.letrero.position.y; otros.letrero.position.y = otros.letrero.userData.y + abajo; }
      apto.visible = abre > 0.02; apto.position.set(0, yp + 0.05, 1);
      raiz.rotation.y = -0.5 + tramo(p, -0.3, 0.5) * 0.75;
    },
    camara(p) {
      const s = tramo(p, 0.08, 0.34) * (1 - tramo(p, 0.46, 0.62)), d = tramo(p, 0.5, 0.78), yA = (yp - 48) * E;
      return { mira: V(0, mezcla(0, yA, d), 0), giro: mezcla(0.1, 0.35, d) + tramo(p, 0.76, 1.1) * 0.35, alza: mezcla(0.2, 0.72, d), w: mezcla(2.2, 1.0, d), h: mezcla(mezcla(4.1, 6.6, s), 0.72, d) };
    },
    fondo: () => color(fondo), radio: 5, exposicion: 0.6,
  };
}

/* ---------- 5. Modelo propio (GLB del comerciante) ---------- */
async function propio({ glb, tono, fondo = '#e4e5e7', nombres = [] }) {
  const { scene: s } = await new GLTFLoader().loadAsync(glb); const raiz = new THREE.Group(), g = new THREE.Group(); raiz.add(g); g.add(s);
  const caja = new THREE.Box3().setFromObject(s), T = caja.getSize(V()), C = caja.getCenter(V()), k = 2.4 / Math.max(T.x, T.y, T.z, 1e-6); s.position.sub(C); g.scale.setScalar(k); g.updateMatrixWorld(true);
  // las piezas son los hijos del primer nivel que tenga más de uno
  let nivel = s; while (nivel.children.length === 1 && nivel.children[0].children.length) nivel = nivel.children[0];
  const hijos = nivel.children.filter(o => { let m = false; o.traverse(c => { m ||= c.isMesh; }); return m; });
  s.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  const eje = ['x', 'y', 'z'].reduce((a, b) => (T[b] > T[a] ? b : a), 'y');
  const lista = hijos.map(o => { const b = new THREE.Box3().setFromObject(o), c = b.getCenter(V()); return { o, c, b, p0: o.position.clone() }; }).sort((a, b) => a.c[eje] - b.c[eje]);
  const n = lista.length, inv = nivel.getWorldQuaternion(new THREE.Quaternion()).invert(), esc = nivel.getWorldScale(V()).x || 1;
  lista.forEach((q, i) => { const d = V(); d[eje] = n > 1 ? (i / (n - 1) - 0.5) * 2.6 : 0; q.d = d.applyQuaternion(inv).divideScalar(esc); });
  const partes = lista.slice(0, 8).map((q, i) => { const a = new THREE.Object3D(); q.o.add(a); a.position.copy(q.o.worldToLocal(V(q.b.max.x, q.c.y, q.c.z))); return { nombre: nombres[i] || (q.o.name || 'Pieza ' + (i + 1)).replace(/[_.]+/g, ' ').trim(), lado: 1, derecha: a }; });
  return {
    grupo: raiz, partes: n > 1 ? partes : [], etiquetas: p => tramo(p, 0.4, 0.5) * (1 - tramo(p, 0.74, 0.8)), tono() {},
    mover(p) { const e = tramo(p, 0.14, 0.46) * (1 - tramo(p, 0.8, 0.98)); lista.forEach(q => q.o.position.copy(q.p0).addScaledVector(q.d, e)); raiz.rotation.y = p * Math.PI * (n > 1 ? 0.9 : 2) - 0.6; },
    camara(p) { const e = n > 1 ? tramo(p, 0.14, 0.44) * (1 - tramo(p, 0.8, 0.98)) : 0; return { mira: V(), giro: 0, alza: 0.22, w: mezcla(3, eje === 'y' ? 3.2 : 5.4, e), h: mezcla(3, eje === 'y' ? 5.4 : 3.2, e) }; },
    fondo: () => color(fondo), radio: 3.6,
  };
}

export const MODELOS = { audifonos, perfume, lampara, torre, propio };

/* ---------- estudio: luces, cámara y pintado ---------- */
function estudioDeFotos(renderer) {
  const s = new THREE.Scene(), caja = new THREE.Mesh(new THREE.BoxGeometry(20, 12, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.42, 0.43, 0.45), side: THREE.BackSide })); s.add(caja);
  const panel = (w, h, x, y, z, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(i, i, i), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  panel(9, 6, 0, 5.8, 1, 6); panel(2.2, 9, -8, 1, 3, 7); panel(1.4, 9, 8, 1, 4, 5); panel(8, 1.2, 0, 1.5, 9.5, 2.4); panel(6, 5, 5, 2, -9, 2); panel(9, 3, 0, -5.9, 0, 0.12); panel(3, 9, -5, 0, 9.4, 0.06); panel(3, 9, 9.4, 0, -4, 0.06);
  const pm = new THREE.PMREMGenerator(renderer), t = pm.fromScene(s, 0.02).texture; pm.dispose(); return t;
}

export function crearEstudio(lienzoDom, { alPintar } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas: lienzoDom, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0; renderer.localClippingEnabled = true;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(); scene.environment = estudioDeFotos(renderer); scene.background = color('#dfe6e3');
  const cam = new THREE.PerspectiveCamera(26, 1, 0.05, 200), sol = new THREE.DirectionalLight('#fff4e6', 2.1); sol.position.set(-3.5, 6.5, 5); sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048); sol.shadow.bias = -0.0006; sol.shadow.normalBias = 0.012; sol.shadow.radius = 5; scene.add(sol, sol.target);
  const hemi = new THREE.HemisphereLight('#ffffff', '#b9b4ab', 0.35); scene.add(hemi);
  let W = 1, H = 1; const escenas = [];
  // La luz propia de un modelo (foco) vive en la escena y se apaga con intensidad 0: si apareciera y desapareciera,
  // el navegador tendría que recompilar todos los materiales y la página se trabaría.
  function tamano(w, h) { W = Math.max(1, w); H = Math.max(1, h); renderer.setPixelRatio(Math.min(devicePixelRatio || 1, W < 760 ? 1.75 : 2)); renderer.setSize(W, H, false); cam.aspect = W / H; }
  async function sumar(tipo, opciones = {}) { const m = await MODELOS[tipo](opciones); m.tipo = tipo; m.marco = new THREE.Group(); m.marco.add(m.grupo); m.marco.visible = false; scene.add(m.marco); if (m.foco) scene.add(m.foco); escenas.push(m); return m; }
  function quitar(m) { scene.remove(m.marco); if (m.foco) scene.remove(m.foco); escenas.splice(escenas.indexOf(m), 1); m.marco.traverse(o => { o.geometry?.dispose(); [].concat(o.material || []).forEach(x => { for (const v of Object.values(x)) v?.isTexture && v.dispose(); x.dispose(); }); }); }
  const px = V();
  // activos: [{ m, p, x }] x = desplazamiento horizontal en pantallas (-1 sale por la izquierda, 1 entra por la derecha)
  function pintar(activos, { dx = 0, dy = 0, zoom = 1, giroExtra = 0 } = {}) {
    const vertical = W / H < 0.85 ? 1 : 0; escenas.forEach(m => { m.marco.visible = false; if (m.foco) m.foco.intensity = 0; });
    if (!activos.length) return;
    const ord = [...activos].sort((a, b) => Math.abs(a.x || 0) - Math.abs(b.x || 0)), pr = ord[0];
    const tg = Math.tan(cam.fov * Math.PI / 360), otro = ord[1], cp = pr.m.camara(pr.p, vertical), peso = otro ? Math.abs(pr.x) : 0;
    const c = { ...cp }; if (otro) { const co = otro.m.camara(otro.p, vertical); for (const k of ['giro', 'alza', 'w', 'h']) c[k] = mezcla(cp[k], co[k], peso); c.mira = cp.mira.clone().lerp(co.mira, peso); }
    const d = Math.max(c.h / 2 / tg, c.w / 2 / (tg * cam.aspect)) * zoom, giro = c.giro + giroExtra;
    cam.position.set(Math.sin(giro) * Math.cos(c.alza), Math.sin(c.alza), Math.cos(giro) * Math.cos(c.alza)).multiplyScalar(d).add(c.mira); cam.lookAt(c.mira);
    cam.near = Math.max(0.05, d - 9); cam.far = d + 60; cam.setViewOffset(W, H, -dx * W, -dy * H, W, H); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const ancho = d * tg * cam.aspect * 1.7, der = px.setFromMatrixColumn(cam.matrixWorld, 0).clone();
    let luz = 0, f = null, tw = 0;
    for (const a of activos) { const x = a.x || 0; a.m.marco.visible = true; a.m.marco.position.copy(der).multiplyScalar(x * (ancho + Math.max(2, a.m.radio - 0.5))); a.m.marco.rotation.y = x * 1.4; a.m.marco.updateMatrixWorld(true); a.m.mover(a.p, vertical); if (a.m.foco) a.m.sitioLuz.getWorldPosition(a.m.foco.position); const w = Math.max(0, 1 - Math.abs(x)); tw += w; luz += w * (a.m.luz ? a.m.luz(a.p) : 1); const cf = a.m.fondo(a.p); f = f ? f.lerp(cf, w / tw) : cf; }
    luz = tw ? luz / tw : 1; renderer.toneMappingExposure = activos.reduce((s, a) => s + (a.m.exposicion || 1) * Math.max(0, 1 - Math.abs(a.x || 0)), 0) / (tw || 1); scene.background.copy(f); sol.intensity = 2.1 * luz; hemi.intensity = 0.35 * luz;
    if (scene.userData.luz !== luz) { scene.userData.luz = luz; scene.traverse(o => { if (o.isMesh) for (const x of [].concat(o.material)) if ('envMapIntensity' in x) { x.userData.env ??= x.envMapIntensity; x.envMapIntensity = x.userData.env * Math.max(0.04, luz); } }); }
    const r = pr.m.radio; Object.assign(sol.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 0.5, far: 24 }); sol.shadow.camera.updateProjectionMatrix();
    renderer.render(scene, cam); alPintar?.(f, 0.2126 * f.r + 0.7152 * f.g + 0.0722 * f.b < 0.2);
  }
  const v = V();
  // Posición en píxeles de cada etiqueta del modelo
  function puntos(m, { dy = 0 } = {}) {
    const vertical = W / H < 0.85; m.grupo.updateMatrixWorld(true);
    return m.partes.map((q, i) => {
      const lado = vertical ? (q.lado || 1) : q.lado || 1;
      let a, dir;
      if (q.arriba) { a = lado > 0 ? q.arriba : q.abajo; dir = vertical ? (lado > 0 ? 'izquierda' : 'derecha') : (lado > 0 ? 'arriba' : 'abajo'); }
      else { const iz = q.lado < 0 && q.izquierda; a = iz ? q.izquierda : q.derecha; dir = iz ? 'izquierda' : 'derecha'; }
      let largo = 0; if (q.tope && !vertical) { q.tope.getWorldPosition(v).project(cam); largo = (1 - v.y) / 2 * H; }
      a.getWorldPosition(v).project(cam); if (largo) largo = Math.max(30, Math.abs(largo - (1 - v.y) / 2 * H) + 16);
      return { largo, i, nombre: q.nombre, dir, x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H };
    });
  }
  return { renderer, scene, cam, tamano, sumar, quitar, pintar, puntos, get ancho() { return W; }, get alto() { return H; }, soltar() { renderer.dispose(); } };
}

// Dibuja las etiquetas con su línea. caja = elemento con posición absoluta encima del lienzo.
export function crearEtiquetas(caja) {
  let n = 0;
  return function pinta(puntos, op) {
    while (n < puntos.length) { const e = document.createElement('div'); e.className = 'r3-et'; e.innerHTML = '<i></i><span></span>'; caja.append(e); n++; }
    caja.style.opacity = op; caja.style.visibility = op > 0.01 ? 'visible' : 'hidden'; if (op <= 0.01) return;
    [...caja.children].forEach((e, i) => { const q = puntos[i]; e.hidden = !q; if (!q) return; if (e.dataset.d !== q.dir) e.dataset.d = q.dir; const s = e.lastChild; if (s.textContent !== q.nombre) s.textContent = q.nombre; e.style.setProperty('--l', (q.largo || 44).toFixed(0) + 'px'); e.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px)`; });
  };
}
export const CSS_ETIQUETAS = `.r3-et{position:absolute;left:0;top:0;width:0;height:0;color:inherit;font-weight:500;font-size:15px;line-height:1.2}.r3-et i{position:absolute;background:currentColor;opacity:.55}.r3-et span{position:absolute;white-space:nowrap}
.r3-et[data-d=arriba] i{width:1px;height:var(--l);left:0;bottom:4px}.r3-et[data-d=arriba] span{bottom:calc(var(--l) + 10px);left:0;transform:translateX(-50%)}
.r3-et[data-d=abajo] i{width:1px;height:var(--l);left:0;top:4px}.r3-et[data-d=abajo] span{top:calc(var(--l) + 10px);left:0;transform:translateX(-50%)}
.r3-et[data-d=derecha] i{height:1px;width:38px;left:8px;top:0}.r3-et[data-d=derecha] span{left:54px;top:0;transform:translateY(-50%)}
.r3-et[data-d=izquierda] i{height:1px;width:38px;right:8px;top:0}.r3-et[data-d=izquierda] span{right:54px;top:0;transform:translateY(-50%)}
@media(max-width:760px){.r3-et{font-size:13px}.r3-et[data-d=derecha] i,.r3-et[data-d=izquierda] i{width:16px}.r3-et[data-d=derecha] span{left:30px}.r3-et[data-d=izquierda] span{right:30px}}`;
