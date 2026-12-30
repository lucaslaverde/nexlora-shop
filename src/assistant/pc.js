// Asesor de computadores: recomienda por uso y presupuesto, compara equipos, responde por las piezas
// y recuerda la conversación. Se activa con settings.assistant.guide === 'pc'.
// Todo sale del catálogo: cada equipo trae `pc: { uses, level, parts }` y nunca se inventa un dato.
import { money } from '../store.jsx';
import { norm } from '../commerce/pricing.js';

const USES = [
  ['juegos', /jug|juego|gam(er|ing)|fortnite|valorant|warzone|call of|\bcod\b|gta|minecraft|roblox|\blol\b|league|fifa|\bfc ?2\d|cyberpunk|fps/],
  ['crear', /edi(tar|cion|to)|video|premiere|davinci|after|blender|3d|render|autocad|revit|solidworks|arquitect|disen|photoshop|illustrator|stream|program|desarroll|musica|ableton/],
  ['estudio', /estudi|universi|colegio|tarea|oficina|trabaj|word|excel|office|zoom|teams|naveg|internet|casa|contab|basico/],
];
export const usesIn = t => USES.filter(([, re]) => re.test(t)).map(([u]) => u);

// «3 millones», «2.5 palos», «2'500.000», «3500000», «800 mil».
export function budgetIn(text) {
  const t = norm(text).replace(/['’]/g, '.');
  let m = t.match(/(\d+(?:[.,]\d+)?)\s*(?:millon(?:es)?|palos?|melones|mm\b|m\b)/);
  if (m) return Math.round(Number(m[1].replace(',', '.')) * 1e6) + (/millon(es)? y medio/.test(t) ? 5e5 : 0);
  if (/\bun millon/.test(t)) return /y medio/.test(t) ? 15e5 : 1e6;
  m = t.match(/(\d{2,3})\s*mil\b/); if (m) return Number(m[1]) * 1000;
  m = t.match(/(?<![\d.,])(\d{1,3}(?:[.,]\d{3}){1,2}|\d{6,8})\b/);
  if (m) { const n = Number(m[1].replace(/[.,]/g, '')); if (n >= 3e5 && n <= 6e7 && !/^3\d{9}$/.test(m[1])) return n; }
  return 0;
}

const PART = [
  ['Tarjeta gráfica', /grafica|video ?card|gpu|rtx|radeon|\brx\b/], ['Procesador', /procesador|cpu|ryzen|intel|core/], ['Memoria RAM', /\bram\b|memoria/],
  ['Almacenamiento', /disco|ssd|almacen|espacio|nvme/], ['Fuente', /fuente|watts|vatios|psu/], ['Refrigeración', /refriger|enfri|cooler|temperatura|calient|liquida/],
  ['Placa', /placa|board|motherboard|tarjeta madre/],
];
const equipos = st => st.products.filter(p => p.pc && p.status === 'activo').sort((a, b) => a.price - b.price);
const parte = (p, k) => p.pc.parts[k];
const corto = p => p.title.replace(/^Núcleo\s+/i, 'Núcleo ');

export function recomendar(st, uses, budget) {
  const all = equipos(st); if (!all.length) return null;
  const fit = uses.length ? all.filter(p => uses.every(u => p.pc.uses.includes(u))) : all;
  const pool = fit.length ? fit : all.filter(p => uses.some(u => p.pc.uses.includes(u)));
  const list = pool.length ? pool : all;
  if (!budget) { const i = Math.min(1, list.length - 1); return { main: list[i], alt: list[i + 1] || list[i - 1] || null, over: false }; }
  const ok = list.filter(p => p.price <= budget * 1.03);
  if (!ok.length) return { main: list[0], alt: null, over: true };
  return { main: ok.at(-1), alt: ok.at(-2) || null, over: false };
}

// Devuelve respuestas o null (null = que siga el asistente general: carrito, envío, pagos, quejas…).
export function asesorPC(st, ses, text) {
  const t = norm(text); const S = st.settings; const $ = n => money(n, S);
  const g = (ses.guide ||= { uses: [], budget: 0 });
  const all = equipos(st); if (!all.length) return null;
  // Nombres de equipos mencionados («juego pro» antes que «juego»).
  let rest = t; const named = [];
  for (const p of [...all].sort((a, b) => b.title.length - a.title.length)) { const n = norm(p.title).replace(/^nucleo\s+/, ''); if (new RegExp(`(nucleo |\\bel |\\bla |\\bun )?\\b${n}\\b`).test(rest) && (rest.includes('nucleo ' + n) || p.pc.solo !== false)) { named.push(p); rest = rest.replace(n, ' '); } }
  const last = all.find(p => p.id === ses.lastProductId);
  const buying = /\b(lo quiero|me lo llevo|lo llevo|lo compro|quiero (comprar|pedir|ese|el nucleo)|comprar(lo)?|separa(lo|melo)?|pedirlo|hagamosle|de una)\b/.test(t);
  if ((buying || (/\b(quiero|dame|me das|voy a llevar)\b/.test(t) && !/\?|saber|info|compar|diferen/.test(t))) && named[0]) { ses.pick = named[0].id; return null; }
  if (buying && last) { ses.pick = last.id; return null; }
  if (/envi|domicilio|flete/.test(t)) return null; // el costo exacto por ciudad lo da el asistente general

  // Reclamos y datos personales: siempre el camino legal del asistente general.
  if (/dañad|danad|roto|rota|no funciona|no (me )?(ha )?lleg|queja|reclam|devolv|devoluc|retract|reembols|mis datos|estafa/.test(t)) return null;

  if (/garantia/.test(t)) return [{ text: 'Sí, todos los equipos tienen 12 meses de garantía 🛡️ Si algo falla, lo revisamos y reparamos o cambiamos la pieza. Se entrega armado, probado y con la lista de piezas.' }];
  if (/ubicad|donde (estan|quedan|es la tienda)|local fisic|punto fisico|direccion de la tienda/.test(t)) return [{ text: 'Vendemos en línea desde Medellín y enviamos a toda Colombia 🇨🇴 Si estás en el Valle de Aburrá, coordinamos la entrega. ¿En qué ciudad estás?' }];
  if (/cuanto (se )?(tarda|demora)|cuando (llega|me llega)/.test(t)) ses.asked = 'envio';
  if (/cuanto (se )?(tarda|demora)|cuando (llega|me llega|estaria)|tiempo de (entrega|armado)/.test(t)) return [{ text: `Lo armamos y lo probamos en máximo ${S.shipping?.prepDays || 5} días hábiles, y después sale el envío. ¿A qué ciudad te lo mandamos? Te digo el costo y los días.` }];
  if (/windows|licencia|programas instalados/.test(t)) return [{ text: 'Va con Windows instalado y sin activar, con controladores al día y listo para usar. La licencia la pones tú o te la cotiza un asesor.' }];

  // Comparar dos equipos.
  if (/diferenc|compar|\bvs\b|mejor (el|entre)|cual es mejor|entre el/.test(t)) {
    const [a, b] = named.length >= 2 ? named : named.length === 1 ? [named[0], all[all.indexOf(named[0]) + 1] || all[all.indexOf(named[0]) - 1]] : last ? [last, all[all.indexOf(last) + 1] || all[all.indexOf(last) - 1]] : [];
    if (a && b) {
      const [lo, hi] = a.price <= b.price ? [a, b] : [b, a]; ses.lastProductId = lo.id;
      const dif = Object.keys(lo.pc.parts).filter(k => parte(lo, k) !== parte(hi, k)).slice(0, 4);
      return [{ text: `${corto(lo)} (${$(lo.price)}) y ${corto(hi)} (${$(hi.price)}):\n${dif.map(k => `• ${k}: ${parte(lo, k)} → ${parte(hi, k)}`).join('\n')}\n\nCon ${corto(lo)} ${lo.pc.para}. Con ${corto(hi)} ${hi.pc.para}. ¿Para qué lo vas a usar más?`, products: [lo.id, hi.id] }];
    }
  }

  // Mejorar el computador que ya tiene: servicios del catálogo.
  if (/\bmi (pc|compu\w*|equipo|torre|portatil)\b|mantenimiento|limpieza|pasta termica/.test(t) && /ram|memoria|disco|ssd|espacio|grafica|mejor|lent|ampli|limpi|manten|pasta|calient/.test(t)) {
    const tag = /ram|memoria/.test(t) ? 'ram' : /disco|ssd|espacio|lent/.test(t) ? 'ssd' : /grafica/.test(t) ? 'grafica' : /limpi|manten|pasta|calient/.test(t) ? 'mantenimiento' : 'mejora';
    const l = st.products.filter(p => p.status === 'activo' && (p.tags || []).includes(tag)).slice(0, 3);
    if (l.length) { ses.lastProductId = l[0].id; return [{ text: `Eso lo hacemos:\n${l.map(p => `• ${p.title}: ${$(p.price)}`).join('\n')}\n${l[0].description}\n\n¿Te lo separo?`, products: l.map(p => p.id) }]; }
  }

  const uses = usesIn(t); const budget = budgetIn(text);
  const about = named[0] || last;
  // Pregunta por una pieza del equipo del que venimos hablando.
  const part = PART.find(([, re]) => re.test(t));
  if (part && about && !budget && !/quiero|venden|vende|tienen|precio de/.test(t)) {
    ses.lastProductId = about.id;
    return [{ text: `${corto(about)} trae ${part[0].toLowerCase()}: ${parte(about, part[0])}.${/ampliar|aument|cambiar|mejorar|subir|expand/.test(t) ? ' Y sí, se puede ampliar después: usa piezas estándar.' : ''}` }];
  }
  if (/ampliar|actualizar(lo)? despues|mejorarlo/.test(t) && about) return [{ text: `Sí. ${corto(about)} usa piezas estándar: puedes sumar memoria, disco o cambiar la gráfica más adelante sin cambiar todo el equipo.` }];
  if (/corre|aguanta|sirve para|da para|rinde|va a|funciona con/.test(t) && about && uses.length && !budget) {
    ses.lastProductId = about.id; const ok = uses.every(u => about.pc.uses.includes(u));
    if (ok) return [{ text: `Sí, ${corto(about)} sirve para eso: ${about.pc.para}. ¿Quieres que te lo separe?`, products: [about.id] }];
    const r = recomendar(st, uses, 0); ses.lastProductId = r.main.id;
    return [{ text: `Para eso ${corto(about)} se queda corto. Mejor ${corto(r.main)} (${$(r.main.price)}): ${r.main.pc.para}.`, products: [r.main.id] }];
  }
  // Ficha de un equipo por su nombre.
  if (named.length && !uses.filter(u => !named[0].pc.uses.includes(u)).length) {
    const p = named[0]; ses.lastProductId = p.id;
    return [{ text: `${corto(p)} vale ${$(p.price)}. Con él ${p.pc.para}.\n${Object.entries(p.pc.parts).slice(0, 4).map(([k, v]) => `• ${k}: ${v}`).join('\n')}\n\n¿Te lo separo o quieres compararlo con otro?`, products: [p.id] }];
  }

  // Recomendación: junta uso y presupuesto aunque lleguen en mensajes distintos.
  const quierePc = /\bpc\b|comput|equipo|torre|recomiend|aconsej|cual me|que me sirve|busco|asesor(a|ame|ia)/.test(t);
  if (uses.length) g.uses = uses; if (budget) g.budget = budget;
  if (uses.length || budget || (quierePc && !/hablar con|un asesor|humano/.test(t))) {
    if (!g.uses.length) { ses.ask = 'uso'; return [{ text: `${g.budget ? `Listo, hasta ${$(g.budget)}. ` : '¡Claro! '}¿Para qué lo vas a usar más: 🎮 jugar, 🎬 editar o diseñar, o 📚 estudio y oficina?` }]; }
    if (!g.budget && ses.ask !== 'presupuesto') { ses.ask = 'presupuesto'; return [{ text: `Perfecto. ¿Y qué presupuesto tienes, más o menos? Hay equipos desde ${$(all[0].price)} hasta ${$(all.at(-1).price)}.` }]; }
    const r = recomendar(st, g.uses, g.budget); ses.ask = null; ses.lastProductId = r.main.id;
    const uso = { juegos: 'jugar', crear: 'crear', estudio: 'estudiar y trabajar' }; const para = g.uses.map(u => uso[u]).join(' y ');
    return [{ text: `${r.over ? `Para ${para}, lo más cerca de ${$(g.budget)} es` : `Para ${para}${g.budget ? ` con ${$(g.budget)}` : ''} te recomiendo`} **${corto(r.main)}** a ${$(r.main.price)}: ${r.main.pc.para}.\n${['Procesador', 'Tarjeta gráfica', 'Memoria RAM', 'Almacenamiento'].filter(k => parte(r.main, k)).map(k => `• ${k}: ${parte(r.main, k)}`).join('\n')}${r.alt ? `\n\nSi quieres gastar menos, ${corto(r.alt)} vale ${$(r.alt.price)}.` : ''}\n\n¿Te lo separo?`.replaceAll('**', ''), products: [r.main.id, ...(r.alt ? [r.alt.id] : [])] }];
  }
  if (ses.ask === 'presupuesto' && /no se|ni idea|lo que sea|el mejor|barat|economic|normal|medio/.test(t)) {
    ses.ask = null; const fit = all.filter(p => g.uses.every(u => p.pc.uses.includes(u))); const l = fit.length ? fit : all;
    const p = /barat|economic/.test(t) ? l[0] : /mejor/.test(t) ? l.at(-1) : l[Math.floor((l.length - 1) / 2)]; ses.lastProductId = p.id;
    return [{ text: `Entonces te recomiendo ${corto(p)} a ${$(p.price)}: ${p.pc.para}. ¿Te lo separo o te muestro otro?`, products: [p.id] }];
  }
  if (/^(gracias|muchas gracias|ok|listo|vale|perfecto|genial|super|bueno)\b/.test(t) && t.split(' ').length <= 4) return [{ text: '¡Con gusto! 🙌 Si quieres que te lo separe, dime «lo quiero». Aquí estoy para lo que necesites.' }];
  return null;
}
