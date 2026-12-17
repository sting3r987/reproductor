/* Funciones puras del reproductor (sin pantalla ni Firebase): las usa index.html y las prueban los tests (npm test). */

export const norm = s => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"");
export const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);

export function ytKind(x){
  const t = norm(x.t), c = norm(x.a);
  if (/\b(video oficial|official video|official music video|videoclip|video clip|clip oficial|official hd video)\b/.test(t) || /vevo/.test(c)) return "video";
  if (/ - topic$/.test(c) || /\b(audio|lyrics?|letras?|visualizer)\b/.test(t)) return "audio";
  return null;
}

export const clean = s => norm(String(s || "")).replace(/\.[a-z0-9]{2,4}$/, "").replace(/\([^)]*\)|\[[^\]]*\]/g, " ")
  .replace(/\b(official|oficial|video|videoclip|audio|lyrics?|letra|hd|hq|remaster(ed)?|ft|feat)\b/g, " ").replace(/[^a-z0-9]+/g, " ").trim();

export function guess(name){ // "Artista - Título.mp3"
  const base = name.replace(/\.[^.]+$/, "").replace(/_/g, " "), parts = base.split(/\s+[-–—]\s+/);
  return parts.length > 1 ? {a: parts[0].trim(), t: parts.slice(1).join(" - ").trim()} : {a: "Archivo de audio", t: base.trim()};
}

export function scParse(t){
  t = String(t || "").trim();
  const sh = t.match(/^https?:\/\/on\.soundcloud\.com\/[\w-]+/i); if (sh) return sh[0]; // enlace corto de la app: lo resuelve el oEmbed
  const m = t.match(/^(?:https?:\/\/)?(?:www\.|m\.)?soundcloud\.com\/([\w-]+)\/([\w-]+)(?:\/(s-[\w-]+))?/i);
  if (!m || /^(sets|likes|tracks|albums|reposts|popular-tracks|followers|following|discover|search|you|stream)$/i.test(m[2])) return null;
  return "https://soundcloud.com/" + m[1].toLowerCase() + "/" + m[2].toLowerCase() + (m[3] ? "/" + m[3] : "");
}
export const scKey = u => "sc:" + u.replace(/^https?:\/\/(www\.)?/, "");

export const artistKey = x => clean(String(x.a || "").split(",")[0]);
export const titleKey = x => clean(x.t).replace(/\b(remix|version|edit|mix|en vivo|live|acustic[oa]|acoustic|unplugged|extended|radio|club|instrumental|karaoke|cover|slowed|sped up)\b/g, " ").replace(/\s+/g, " ").trim();

/* ---------- La misma canción guardada dos veces ----------
   Una canción puede estar con claves distintas: «Artista - Título» en el catálogo y «yt:<video>» cuando se puso desde la
   búsqueda de YouTube (o dos subidas del mismo tema). Se reconocen por el video o por artista y título sin el adorno del
   nombre (video oficial, letra, HD…). Un remix o una versión en vivo siguen siendo otra canción. */
const DECO = /\b(official|oficial|video|videoclip|clip|music|musical|audio|lyrics?|letra|visualizer|hd|hq|4k|mv|remaster(ed)?|remasterizad[oa])\b/g;
const bare = s => norm(String(s || ""))
  .replace(/[([{][^)\]}]*[)\]}]/g, g => /\b(official|oficial|video|videoclip|audio|lyrics?|letra|visualizer|hd|hq|4k|remaster(ed)?|remasterizad[oa]|feat|ft)\b/.test(g) && !/\b(remix|live|en vivo|acustic[oa]|acoustic|unplugged|cover|instrumental|karaoke|slowed|sped up)\b/.test(g) ? " " : g)
  .replace(/\s(feat|ft)\b\.?\s.*?(?=\s[-–—|]\s|[([{]|$)/g, " ")
  .replace(DECO, " ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const SIGS = new Map(); // se pide muchas veces para las mismas canciones
export function songSig(x){
  const id = JSON.stringify([x?.t || "", x?.a || ""]); let s = SIGS.get(id);
  if (s === undefined){ if (SIGS.size > 20000) SIGS.clear(); SIGS.set(id, s = makeSig(x)); }
  return s;
}
function makeSig(x){
  const t = String(x?.t || ""), parts = t.split(/\s+[-–—]\s+/);
  const channel = String(x?.a || "").replace(/\s*-\s*topic$/i, "").replace(/vevo$/i, "").replace(/\b(official|oficial)\b/gi, " ");
  const named = parts.length > 1 && bare(parts[0]) && bare(parts.slice(1).join(" "));
  const artist = (named ? parts[0] : channel).split(/,|&|\s+(?:x|y|feat\.?|ft\.?)\s+/i)[0];
  const title = bare(named ? parts.slice(1).join(" - ") : t), a = bare(artist).replace(/ /g, "");
  return a && title ? a + "|" + title : "";
}
export function songIds(x){ // con qué se reconoce: su clave, su video y su firma
  const sig = songSig(x);
  return [x?.k && "k:" + x.k, x?.y && "v:" + x.y, sig && "s:" + sig].filter(Boolean);
}
export const sameSong = (a, b) => { const ids = new Set(songIds(a)); return songIds(b).some(i => ids.has(i)); };
// Una sola vez cada canción, en el mismo orden; `keep` (la que se tocó) es la que se queda de su grupo.
export function uniqueSongs(list, keep){
  const seen = new Set(keep ? songIds(keep) : []);
  return list.filter(x => {
    if (x === keep) return true;
    const ids = songIds(x), dup = ids.some(i => seen.has(i));
    ids.forEach(i => seen.add(i)); // también los de la repetida: así cae una tercera copia que solo se parece a ella
    return !dup;
  });
}
// Grupos de claves que son la misma canción: Map clave → todas las claves de su grupo (solo las que tienen gemela)
export function twinKeys(list){
  const by = new Map(), out = new Map();
  for (const x of list){ if (!x?.k) continue; for (const i of songIds(x)){ if (!by.has(i)) by.set(i, new Set()); by.get(i).add(x.k); } }
  for (const ks of by.values()) if (ks.size > 1){
    const g = new Set(ks); for (const k of ks) for (const j of out.get(k) || []) g.add(j);
    for (const k of g) out.set(k, g);
  }
  return out;
}

/* ---------- Radio: con qué seguir cuando una canción quedó sola en la cola ----------
   El «tema» es el título de la canción sin artista, sin adornos y sin la palabra de versión (remix, en vivo…):
   «Luis Fonsi - Despacito ft. Daddy Yankee (Letra)» → «despacito». Dos subidas del mismo tema no deben sonar seguidas. */
const VERSION = /\b(remix|version|edit|mix|en vivo|live|acustic[oa]|acoustic|unplugged|extended|radio|club|instrumental|karaoke|cover|slowed|sped up)\b/g;
const sinVersion = s => s.replace(VERSION, " ").replace(/\s+/g, " ").trim();
export function temaKey(x){
  const parts = String(x?.t || "").split(/\s+[-–—|]\s+/).map(bare).filter(Boolean);
  if (parts.length < 2) return sinVersion(parts[0] || "");
  // «Artista - Título» es lo normal; «Título - Artista» se reconoce cuando la segunda parte es el nombre del canal
  const chan = bare(String(x?.a || "").replace(/\s*-\s*topic$/i, "").replace(/vevo$/i, "")).replace(/ /g, "");
  const isArtist = p => { const s = p.replace(/ /g, ""); return s.length >= 3 && chan.length >= 3 && (chan.includes(s) || s.includes(chan)); };
  return sinVersion(!isArtist(parts[0]) && isArtist(parts[1]) ? parts[0] : parts[1]);
}
const dentro = (corto, largo) => (corto.length >= 4 || corto.includes(" ")) && (" " + largo + " ").includes(" " + corto + " ");
export function sameTema(a, b){
  const ta = temaKey(a), tb = temaKey(b);
  if (!ta || !tb) return false;
  if (ta === tb || dentro(ta, tb) || dentro(tb, ta)) return true;
  return dentro(ta, sinVersion(bare(b?.t))) || dentro(tb, sinVersion(bare(a?.t))); // el tema de una, en el título entero de la otra
}
// De las candidatas (en el orden en que vienen), las que sirven para seguir a `seed`: fuera la misma canción y sus otras
// versiones, una sola subida de cada tema y, de lo que trae YouTube (rad), nada que no sea la canción de estudio
// (en vivo, covers, presentaciones, «making of», coreografías…). Como mucho `max`.
export const RADIO_SKIP = /\b(cover|karaoke|en vivo|en directo|live|instrumental|8d|slowed|sped up|speed up|spedup|reverb|nightcore|tutorial|reaccion|reaction|mashup|medley|bass boosted|full performance|halftime show|performs?|performance|making of|footnotes|behind the scenes|detras de camaras|dance by|dance practice|coreografia|choreography|world tour|concierto|concert|trailer|teaser|entrevista|interview)\b/;
export function radioPick(seed, list, max = 25){
  const out = [];
  for (const c of uniqueSongs(list.filter(c => !(c.rad && (RADIO_SKIP.test(norm(c.t)) || radioNever(c)))))){
    if (out.length >= max) break;
    if ((c.y && c.y === seed.y) || sameSong(seed, c) || sameTema(seed, c)) continue;
    if (out.some(o => sameTema(o, c))) continue;
    out.push(c);
  }
  return out;
}
// Solo temas con muchas vistas: de lo que trae YouTube (rad) quedan los que pasan de `min` vistas, en su orden; los demás se
// saltan. Solo si ninguno pasa (géneros con pocas vistas) entran los `keep` más vistos, para que la música siga. Lo tuyo entra siempre.
export const POP_MIN = 5e6;
export const isPop = (c, min = POP_MIN) => !!c.rad && (c.vistas || 0) >= min;
export function popularFirst(list, min = POP_MIN, keep = 12){
  const ok = list.filter(c => !c.rad || isPop(c, min));
  if (ok.some(c => c.rad) || !list.some(c => c.rad)) return ok;
  return ok.concat(list.filter(c => c.rad).sort((a, b) => (b.vistas || 0) - (a.vistas || 0)).slice(0, keep));
}
// ¿La canción `s` es del artista de `x`? (`x` puede ser un resultado de YouTube: el artista va en el título o en el canal)
export function sameArtist(x, s){
  const a = artistKey(s); if (a.length < 3) return false;
  const hay = " " + clean(x?.t) + " " + clean(x?.a) + " ", sq = a.replace(/ /g, "");
  return hay.includes(" " + a + " ") || (sq.length >= 5 && hay.replace(/ /g, "").includes(sq));
}

export const fmt =s => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };

export function parseId(s){
  s = s.trim();
  const m = s.match(/(?:[?&]v=|youtu\.be\/|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/);
  return m ? m[1] : (/^[\w-]{11}$/.test(s) ? s : null);
}

export function searchVariants(q, x){
  const out = [q], STOP = /^(el|la|los|las|un|una|de|del|en|y|a|the|of|and|feat|ft)$/i;
  if (x){ const a = x.a.split(",")[0].trim(), tw = x.t.split(/\s+/).filter(w => w && !STOP.test(w)); out.push(a + " " + tw.join(" "), a + " " + tw.slice(0, 1).join(" "), a); }
  else { const w = q.split(/\s+/).filter(Boolean), sig = w.filter(t => !STOP.test(t) && t.length > 2); out.push(sig.join(" ")); for (let n = sig.length - 1; n >= 2; n--) out.push(sig.slice(0, n).join(" ")); }
  return [...new Set(out.map(s => s.trim()).filter(Boolean))].slice(0, 4);
}

export const NOT_SONG = /\b(entrevist\w*|interview|habla|hablan|hablando|opina[rs]?|revela|confiesa|responde|explica|cuenta sobre|reacci\w*|react\w*|podcast|noticia|tutorial|how to|como (tocar|cantar|hacer)|trailer|capitulo|episodio|vlog|q ?& ?a|detras de|behind the|documental|biograf\w*|top ?\d|ranking|shorts?|tiktok|polemica|escandalo|chisme|curiosidades|analisis|review|resena|clase|leccion|karaoke|speaking|funny|mejores momentos|compilation|recopilacion|mix \d|\d+ (canciones|exitos|horas))\b/;
export function musicRank(x){
  const t = norm(x.t), c = norm(x.a);
  if (NOT_SONG.test(t.replace(/#/g, " "))) return -1;
  let s = 0;
  if (/- topic$|vevo|official|oficial|records|music/.test(c)) s += 2;
  if (/\b(official|oficial|audio|lyric|letra|videoclip|remix|ft|feat|live|en vivo|acustic|acoustic|cover|version)\b|video oficial|official video/.test(t)) s += 1;
  if (/ - /.test(x.t)) s += 1;
  return s;
}
export const onlyMusic = list => list.map((x, i) => [musicRank(x), i, x]).filter(([s]) => s >= 0).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map(([, , x]) => x);

export const AUTO_SKIP = /\b(cover|karaoke|en vivo|live|remix|instrumental|8d|slowed|sped up|reverb|nightcore|tutorial|reaccion|reaction|mashup|medley|bass boosted)\b/;
export function autoQueries(x){
  const a1 = x.a.split(",")[0].trim(), base = norm(x.t).includes(norm(a1)) ? x.t : a1 + " " + x.t;
  const out = [base, base + " audio", base + " letra"];
  // Muchas subidas llevan el nombre de los otros artistas y no el del primero: se busca también el título sin paréntesis con
  // los invitados («(feat. X & Y)» del título o, si no hay, los demás artistas). Sin invitados, el título sin paréntesis.
  const plain = x.t.replace(/\([^)]*\)|\[[^\]]*\]/g, " ").replace(/\s+/g, " ").trim();
  const feat = /[(\[](?:feat\.?|ft\.?|featuring|with)\s+([^)\]]*)[)\]]/i.exec(x.t)?.[1] ?? x.a.split(",").slice(1).join(" ");
  const others = feat.replace(/[&,]/g, " ").replace(/\s+/g, " ").trim();
  if (plain && others) out.splice(1, 0, plain + " " + others);
  else if (plain && plain !== x.t.trim()) out.splice(1, 0, a1 + " " + plain);
  return out;
}
export const isoSecs = v => { const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(v || "") || []; return (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0); };
// ¿El resultado `c` es la misma canción que `x`? Título que contenga el de la canción, sin versiones raras (cover, en vivo…)
// que la canción no tenga, y duración parecida a la del video bloqueado (si se conoce; un videoclip suele durar algo más)
export function autoMatch(x, c, secs, ref){
  const want = titleKey(x), ct = clean(c.t) + " " + clean(c.a), own = clean(x.t);
  if (want.length >= 2 && !(" " + ct + " ").includes(" " + want + " ")) return false;
  const skip = AUTO_SKIP.exec(norm(c.t)); if (skip && !own.includes(skip[1])) return false;
  if (musicRank(c) < 0) return false;
  if (secs && (secs < 60 || secs > 720)) return false;
  if (secs && ref) return secs >= ref - Math.max(45, ref * 0.25) && secs <= ref + Math.max(30, ref * 0.15);
  return true;
}
/* ---------- Cambios en listas guardadas (catálogo y playlists) ----------
   Se aplican dos veces: aquí, al momento, y otra vez en una transacción sobre lo último que hay en el servidor.
   Por eso trabajan por clave de canción (k) y no por posición, y devuelven false si no hay nada que cambiar
   (así no se escribe en vano ni se pisa lo que guardó la otra persona). */

// Pone (valor) o quita (null) campos en las canciones con clave k
export function setWhere(list, k, fields){
  let n = 0;
  for (const it of list) if (it.k === k){
    n++;
    for (const [f, v] of Object.entries(fields)){ if (v === null || v === undefined) delete it[f]; else it[f] = v; }
  }
  return n > 0;
}
// Agrega (add) o quita la canción `it` de la playlist
export function plToggle(songs, it, add){
  const i = songs.findIndex(s => s.k === it.k);
  if (add){ if (i >= 0) return false; songs.push({...it}); return true; }
  if (i < 0) return false;
  songs.splice(i, 1); return true;
}
// Agrega las canciones que falten; devuelve cuántas entraron (0 = nada que guardar)
export function plAdd(songs, items){
  const have = new Set(songs.map(s => s.k)); let n = 0;
  for (const it of items) if (!have.has(it.k)){ have.add(it.k); songs.push({...it}); n++; }
  return n;
}
// Quita las canciones cuyas claves estén en `keys`; devuelve cuántas salieron
export function plRemove(songs, keys){
  const out = keys instanceof Set ? keys : new Set(keys); let n = 0;
  for (let i = songs.length - 1; i >= 0; i--) if (out.has(songs[i].k)){ songs.splice(i, 1); n++; }
  return n;
}
// Mueve la canción con clave k al puesto `to` (si alguien cambió la lista entre medias, queda lo más cerca posible)
export function plMove(songs, k, to){
  const i = songs.findIndex(s => s.k === k); if (i < 0) return false;
  const [s] = songs.splice(i, 1);
  const j = Math.max(0, Math.min(songs.length, to));
  songs.splice(j, 0, s);
  return i !== j;
}
// Agrega la canción si su clave no está en la lista
export function addIfMissing(list, it){
  if (list.some(s => s.k === it.k)) return false;
  list.push({...it}); return true;
}

/* ---------- Copias de seguridad ---------- */
// Fecha local AAAA-MM-DD (id de la copia del día)
export const dayId = (d = new Date()) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
// De una lista de ids AAAA-MM-DD, cuáles sobran si se guardan solo las `keep` más recientes
export function oldCopies(ids, keep){
  return ids.filter(id => /^\d{4}-\d{2}-\d{2}$/.test(id)).sort().reverse().slice(keep);
}

/* ---------- Búsqueda automática de copias (cuota de YouTube) ---------- */
// Lo guardado por canción (búsquedas hechas, copias probadas) vale 7 días: después se puede volver a buscar
export const AUTO_TTL = 7 * 86400e3;
export function autoLoad(raw, now = Date.now()){
  const m = new Map();
  let d = {}; try { d = JSON.parse(raw || "{}") || {}; } catch {}
  for (const [k, a] of Object.entries(d)) if (a && now - (a.t || 0) < AUTO_TTL) m.set(k, {ids: a.ids || [], q: a.q || 0, tries: a.tries || 0, used: a.used || [], ref: a.ref ?? null, t: a.t});
  return m;
}
export function autoDump(map, now = Date.now()){
  const o = {};
  for (const [k, a] of map) if (now - (a.t || now) < AUTO_TTL) o[k] = {ids: a.ids.slice(0, 60), q: a.q, tries: a.tries, used: a.used.slice(-60), ref: a.ref, t: a.t || now};
  return JSON.stringify(o);
}

/* ---------- Sin reproducir: YouTube no la deja poner aquí y no hubo otra copia que sirviera ---------- */
// Agrega la canción a la lista (sin duplicados, por clave). Si ya estaba, solo cambia el motivo; la fecha es la primera vez.
export function blkAdd(list, it){
  const i = list.findIndex(s => s.k === it.k);
  if (i < 0){ list.push({...it}); return true; }
  if (list[i].c === it.c) return false;
  list[i] = {...list[i], c: it.c}; return true;
}
// Saca la canción de la lista (ya tiene archivo, enlace o video que funciona)
export function blkDrop(list, k){
  const i = list.findIndex(s => s.k === k); if (i < 0) return false;
  list.splice(i, 1); return true;
}
// Motivo en palabras según el código de error de YouTube
export const blkWhy = c => c === 100 ? "YouTube dice que no está disponible" : c === 101 || c === 150 ? "YouTube no deja ponerla fuera de su sitio" : c ? "YouTube no la pudo poner (error " + c + ")" : "YouTube no la pudo poner";
// Búsqueda web de la canción (título y primer artista), para abrir en otra pestaña
export function blkSearch(it){
  const a = String(it.a || "").split(",")[0].trim();
  return "https://www.google.com/search?q=" + encodeURIComponent((it.t + (a ? " " + a : "")).trim());
}
// ¿Es un archivo de audio que se puede poner a una canción? (por tipo o por extensión)
export const AUDIO_EXT = /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|webm)$/i;
export const isAudioFile = f => !!f && (String(f.type || "").startsWith("audio/") || (f.type === "video/webm" && /\.webm$/i.test(f.name || "")) || AUDIO_EXT.test(f.name || ""));

/* ---------- Deshacer al quitar de una playlist ---------- */
// Vuelve a poner canciones quitadas: items = [{it, i}] (la canción y el puesto que tenía). Las que ya estén (por clave) no se repiten.
// Va de menor a mayor puesto, así cada una queda donde estaba; si la lista cambió, queda lo más cerca posible. Devuelve cuántas volvieron.
export function plRestore(songs, items){
  let n = 0;
  for (const {it, i} of [...items].sort((a, b) => a.i - b.i)){
    if (songs.some(s => s.k === it.k)) continue;
    songs.splice(Math.max(0, Math.min(songs.length, i)), 0, {...it}); n++;
  }
  return n;
}

/* ---------- Tope de saltos seguidos por error ---------- */
export const MAX_FALLOS = 5;
// Tras un fallo (`fails` ya cuenta este): ¿seguir con la siguiente o parar? nextLocal: la siguiente suena desde un archivo del aparato.
export function failDecision({fails, size, online, nextLocal}){
  if (!online && !nextLocal) return {stop: true, why: "offline"};
  if (fails >= Math.min(MAX_FALLOS, Math.max(1, size))) return {stop: true, why: "fails"};
  return {stop: false, why: null};
}

/* ---------- Buscar dentro de una playlist ---------- */
// Canciones cuyo título o artista contienen q (q ya sin mayúsculas ni tildes, como lo da norm()); sin q devuelve todas
export function plFilter(songs, q){
  return q ? songs.filter(x => norm(x.t + " " + x.a).includes(q)) : songs;
}

/* ---------- La vuelta ----------
   Lo que ya empezó a sonar en la vuelta actual (clave → cuándo), sin vencimiento: nada se repite hasta que la lista da la vuelta.
   `grupos` son las canciones de la cola, cada una con las claves de sus copias. Cuando la que entra era la última que faltaba,
   empieza otra vuelta: se olvidan las de esa cola menos la que entra. Una cola de una sola canción no cierra vuelta.
   No cambia lo que recibe. */
export const VUELTA_MAX = 3000;
export function vueltaMark(vuelta, k, grupos, now){
  const v = {...vuelta, [k]: now};
  if (grupos.length > 1 && grupos.every(g => [...g].some(j => v[j]))){ // g puede ser un Set (twinKeys da Sets): con .some a secas, una canción con dos copias rompía el cambio de canción
    for (const g of grupos) for (const j of g) if (j !== k) delete v[j];
  }
  const ks = Object.keys(v);
  if (ks.length > VUELTA_MAX) ks.sort((a, b) => v[a] - v[b]).slice(0, ks.length - VUELTA_MAX).forEach(j => delete v[j]);
  return v;
}

/* ---------- Reproducir después ---------- */
// Cola = `order` (índices de canciones) y `at` (posición de la que suena). Deja `idx` justo después de la actual:
// si ya estaba en la cola la mueve (ajustando `at` si salía de antes), si no la inserta. Devuelve {order, at, moved}; no cambia lo que recibe.
export function queueNext(order, at, idx){
  const o = order.slice(); let a = at;
  const p = o.indexOf(idx);
  if (p === a) return {order: o, at: a, moved: false}; // es la que suena
  if (p === a + 1) return {order: o, at: a, moved: false}; // ya es la siguiente
  if (p >= 0){ o.splice(p, 1); if (p < a) a--; }
  o.splice(a + 1, 0, idx);
  return {order: o, at: a, moved: true};
}

/* ---------- Dormir (temporizador) ---------- */
// Estado: null (apagado), {until: ms} (a una hora) o {song: true} (al terminar la canción que suena)
export function sleepSet(kind, now){
  if (kind === "song") return {song: true};
  const m = +kind; return m > 0 ? {until: now + m * 60000} : null; // "off" u otra cosa: apagado
}
// ¿Ya venció? Por hora, o porque terminó una canción cuando se pidió «al terminar esta canción»
export function sleepDue(s, now, songEnded = false){
  if (!s) return false;
  if (s.until != null && now >= s.until) return true;
  return !!(s.song && songEnded);
}
// Minutos que faltan, redondeados hacia arriba (0 si no hay hora)
export const sleepLeft = (s, now) => s && s.until != null ? Math.max(0, Math.ceil((s.until - now) / 60000)) : 0;

/* ---------- Entrar con Google: entorno y ayuda ---------- */
const IN_APP = [[/FBAN|FBAV|FB_IAB|FBIOS/, "Facebook o Messenger"], [/Instagram/, "Instagram"], [/WhatsApp/, "WhatsApp"], [/\bLine\//, "Line"], [/\bGSA\//, "la app de Google"],
  [/MicroMessenger/, "WeChat"], [/Snapchat/, "Snapchat"], [/musical_ly|BytedanceWebview|TikTok/i, "TikTok"], [/Twitter/, "Twitter"], [/LinkedInApp/, "LinkedIn"], [/Pinterest\//, "Pinterest"], [/Telegram/, "Telegram"]];
// En iPhone Brave se presenta casi igual que Safari: se reconoce por navigator.brave o, a veces, por «Brave» en el UA.
export const BRAVE_TIP = "En Brave: toca el león, apaga los escudos para este sitio y recarga; si no entra, ábrelo en Safari.";
export function envClass(ua, platform, maxTouchPoints, standalone){
  ua = String(ua || "");
  const ios = /iP(hone|ad|od)/.test(ua) || (platform === "MacIntel" && maxTouchPoints > 1), alone = !!standalone;
  let appName = "";
  if (!alone){
    appName = (IN_APP.find(([re]) => re.test(ua)) || [])[1] || "";
    if (!appName && ios && /AppleWebKit/.test(ua) && !/Safari\//.test(ua)) appName = "otra app";
  }
  const browser = /Brave/.test(ua) ? "brave" : /CriOS|Chrome\//.test(ua) ? "chrome" : /FxiOS|Firefox\//.test(ua) ? "firefox" : /EdgiOS|Edg(A)?\//.test(ua) ? "edge" : /OPiOS|OPT\//.test(ua) ? "opera" : /Safari\//.test(ua) ? "safari" : "otro";
  const device = ios ? (/iPad/.test(ua) || platform === "MacIntel" ? "iPad" : "iPhone") : /Android/.test(ua) ? "Android" : "computadora";
  const label = device + " · " + (alone ? "app instalada" : appName ? "dentro de " + appName : browser);
  return {ios, standalone: alone, app: !!appName, appName, browser, brave: browser === "brave", label};
}
export function loginHelp(code, env){
  const head = code === "auth/popup-blocked" ? "El navegador bloqueó la ventana de Google."
    : code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request" ? "La ventana de Google se cerró antes de terminar. Toca el botón una sola vez."
    : code === "sin respuesta" ? "La ventana de Google no respondió." : "No se pudo entrar.";
  const steps = env.ios ? [
    ...(env.brave || env.browser === "safari" ? [BRAVE_TIP] : []), // Brave en iPhone puede verse como Safari
    env.standalone ? "Entraste desde el icono de la pantalla de inicio: prueba abriendo el enlace en Safari." : "Abre el enlace en Safari (no desde WhatsApp ni otra app).",
    "No uses navegación privada.",
    "En Ajustes › Safari desactiva «Bloquear pop-ups». Si sigue igual, desactiva un momento «Evitar rastreo entre sitios».",
    "Vuelve a tocar «Entrar con Google»."
  ] : ["Permite las ventanas emergentes de esta página (en Brave: Ajustes › Shields y privacidad).", "Vuelve a tocar «Entrar con Google»."];
  return head + "\n" + steps.map((s, i) => (i + 1) + ". " + s).join("\n") + "\nSi no entra, manda captura de esto: " + code + " · " + env.label;
}

/* ---------- Popularidad, estrenos, género del momento y «Lo nuestro» ---------- */
// Géneros que YouTube le pone a cada video (topicDetails: enlaces de Wikipedia) → código corto. «Music» solo dice que es música.
export const GENRES = {Hip_hop_music: "hip", Music_of_Latin_America: "lat", Pop_music: "pop", Electronic_music: "ele", Reggae: "reg", Christian_music: "cri", Rock_music: "roc", Rhythm_and_blues: "rnb", Soul_music: "sou", Music_of_Asia: "asi", Country_music: "cou", Jazz: "jaz", Classical_music: "cla", Independent_music: "ind"};
export const GENRE_NAME = {hip: "Urbano", lat: "Latina", pop: "Pop", ele: "Electrónica", reg: "Reggae", cri: "Cristiana", roc: "Rock", rnb: "R&B", sou: "Soul", asi: "Asiática", cou: "Country", jaz: "Jazz", cla: "Clásica", ind: "Indie"};
export const topicCodes = urls => [...new Set((urls || []).map(u => GENRES[String(u).split("/").pop()]).filter(Boolean))];
// Perfil del momento: qué parte de las canciones recientes tiene cada género (0 a 1). Las que no tienen géneros no cuentan.
export function genreProfile(lists){
  const ok = lists.filter(g => g && g.length), p = {};
  for (const g of ok) for (const c of g) p[c] = (p[c] || 0) + 1 / ok.length;
  return p;
}
export const GENRE_DOM = 0.75, GENRE_FIT = 0.45;
// ¿Cuánto encaja un video (géneros g) con el perfil? 0 a 1. Si le falta un género que tienen casi todas las recientes
// (por ejemplo «Urbano» cuando suena reguetón), 0: así un vallenato no pasa por «Latina».
export function genreFit(p, g){
  if (!g || !g.length) return 0;
  for (const c in p) if (p[c] >= GENRE_DOM && !g.includes(c)) return 0;
  return g.reduce((s, c) => s + (p[c] || 0), 0) / g.length;
}
export const genreNow = (p, min = 0.5) => Object.keys(p).filter(c => p[c] >= min).sort((a, b) => p[b] - p[a]);
// Estrenos: publicados hace 60 días o menos, con 300 mil vistas o más y 30 mil o más por día; primero los de más vistas por día
export const FRESH_DAYS = 60, FRESH_MIN = 3e5, FRESH_VPD = 3e4;
export const perDay = (v, pub, now = Date.now()) => (v || 0) / Math.max(1, (now - pub) / 864e5);
export function freshList(list, now = Date.now()){
  return list.filter(c => c.pub && now - c.pub <= FRESH_DAYS * 864e5 && (c.vistas || 0) >= FRESH_MIN && perDay(c.vistas, c.pub, now) >= FRESH_VPD)
    .sort((a, b) => perDay(b.vistas, b.pub, now) - perDay(a.vistas, a.pub, now));
}
// 1234 → "1234"; 350000 → "350 mil"; 1500000 → "1,5 M"; 12000000 → "12 M"; 2345000000 → "2.345 M"
export function fmtViews(n){
  n = Math.max(0, +n || 0);
  const r = (x, dec) => (dec && x < 10 ? (Math.round(x * 10) / 10).toString() : String(Math.round(x))).replace(".", ",");
  if (Math.round(n / 1e6) >= 1000) return String(Math.round(n / 1e6)).replace(/\B(?=(\d{3})+$)/g, ".") + " M";
  if (Math.round(n / 1e3) >= 1000) return r(n / 1e6, true) + " M"; // 999.600 ya es «1 M», no «1000 mil»
  if (n >= 1e3) return r(n / 1e3, false) + " mil";
  return String(Math.round(n));
}
// «Lo nuestro»: junta lo que contó cada cuenta. docs: [{c: {clave: veces que sonó}, s: {clave: veces saltada}, u: {clave: última vez}}].
// canon(clave) → clave común de la misma canción (null: canción que ya no está). Saltar resta media. Más puntaje primero.
export function ourTop(docs, canon = k => k, max = 100){
  const m = new Map();
  for (const d of docs) for (const [f, key] of [["c", "plays"], ["s", "skips"]]) for (const k in (d && d[f]) || {}){
    const c = canon(k); if (!c) continue;
    const e = m.get(c) || {k: c, keys: [], plays: 0, skips: 0, last: 0};
    if (!e.keys.includes(k)) e.keys.push(k);
    e[key] += Math.max(0, +d[f][k] || 0); e.last = Math.max(e.last, +(d.u && d.u[k]) || 0); m.set(c, e);
  }
  return [...m.values()].map(e => ({...e, score: e.plays - e.skips / 2})).filter(e => e.plays > 0 && e.score > 0)
    .sort((a, b) => b.score - a.score || b.last - a.last).slice(0, max);
}

/* ---------- Radio de una canción (botón «Radio») ----------
   Solo éxitos comerciales. Un tema entra a la radio solo si pasa TODO esto (todo sale de datos que YouTube ya da: vistas, fecha,
   duración, título); si faltan canciones no se baja el listón ni se rellena con desconocidas: la radio queda más corta.
   1. Popularidad medible (RADIO_HIT_VIEWS): al menos 50 millones de vistas. Los éxitos viejos no pierden por antiguos (las vistas
      solo suben con los años); un lanzamiento de los últimos 180 días entra con 20 millones (RADIO_NEW_VIEWS) para no esperar años.
      ESTE ES EL ÚNICO LUGAR del umbral: se sube o se baja aquí (y la prueba tests/lib.test.mjs lo sigue solo).
   2. Sin versiones: nada de covers, karaokes, «slowed / sped up», nightcore, 8D, mashups, en vivo, ni remixes o versiones
      (acústica, extendida, «version») salvo que esa versión sea el éxito (RADIO_VERSION_VIEWS = 200 millones de vistas, como
      «Calma (Remix)»); nada de mezclas largas (horas, «non stop», álbum completo…) ni de más de 10 minutos (RADIO_MAX_SECS).
   3. RADIO_NUNCA: temas que el dueño no quiere en la Radio (no se borran de sus listas; solo la radio los salta).
   Orden entre los que pasan: «más queridas» = me gusta en proporción a las vistas, suavizado, y muchas vistas pesan de verdad.
     tasa  = (me gusta + K·P0) / (vistas + K)     P0 = 2 % (lo normal en música), K = 1 000 000 de vistas «de prueba»
     nota  = √tasa · log10(vistas)²
   - Si YouTube no da los «me gusta» (likes null), la tasa es P0 para todos: el orden sale solo de las vistas. */
export const RADIO_HIT_VIEWS = 50e6, RADIO_NEW_VIEWS = 20e6, RADIO_NEW_DAYS = 180, RADIO_VERSION_VIEWS = 200e6, RADIO_MAX_SECS = 600;
export const RADIO_P0 = 0.02, RADIO_K = 1e6;
export const RADIO_NUNCA = /\bpokito\b/;
export const radioNever = c => RADIO_NUNCA.test(norm(c?.t));
const RADIO_VERS = /\b(remix|rmx|acustic[oa]|acoustic|unplugged|extended|club mix|edit|version|versao|re-?imagin\w*|reedit|tiktok)\b/;
const RADIO_LARGA = /\b(\d+ ?(h|hr|hrs|hour|hours|hora|horas)|non ?stop|mega ?mix|full album|album completo|playlist|best of|greatest hits|lo mejor de|mix \d+|enganchados?|jukebox|1 hora)\b/;
// ¿Es un éxito? vistas (y fecha p, en ms, si se sabe) contra el umbral de arriba
export function radioHit(c, now = Date.now()){
  const v = +c?.vistas || 0, nuevo = +c?.p > 0 && now - c.p <= RADIO_NEW_DAYS * 86400e3 && now >= c.p;
  return v >= (nuevo ? RADIO_NEW_VIEWS : RADIO_HIT_VIEWS);
}
// ¿Sirve para la radio? éxito, no vetada, sin versiones ni mezclas largas
export function radioPasa(c, now = Date.now()){
  if (!radioHit(c, now) || radioNever(c)) return false;
  const t = norm(c.t);
  if (RADIO_SKIP.test(t) || RADIO_LARGA.test(t) || (+c.s > RADIO_MAX_SECS)) return false;
  return !RADIO_VERS.test(t) || (+c.vistas || 0) >= RADIO_VERSION_VIEWS;
}
// Un video tal como lo da la API (videos.list con snippet, contentDetails y statistics) → candidata de la radio. `dec` decodifica HTML.
export const radioCand = (it, dec = x => x) => ({t: dec(it.snippet.title), a: dec(it.snippet.channelTitle), y: it.id, k: "yt:" + it.id, rad: 1,
  vistas: +it.statistics?.viewCount || 0, likes: it.statistics?.likeCount == null ? null : +it.statistics.likeCount,
  p: Date.parse(it.snippet?.publishedAt || "") || 0, s: isoSecs(it.contentDetails?.duration)});
export function queridaScore(views, likes){
  const v = Math.max(0, +views || 0); if (!v) return 0;
  const l = likes == null || likes === "" || !isFinite(+likes) ? null : Math.max(0, +likes);
  const tasa = l == null ? RADIO_P0 : (l + RADIO_K * RADIO_P0) / (v + RADIO_K);
  return Math.sqrt(tasa) * Math.log10(v) ** 2;
}
// Solo lo que sirve (radioPasa), de la más querida a la menos. Sin completar con otras: si hay pocas, hay pocas.
export function radioRank(list, now = Date.now()){
  // entre la oficial y un video con la letra de la misma canción se prefiere la oficial (la de letra entra solo si es la que hay)
  const sc = c => queridaScore(c.vistas, c.likes) * (/\b(letra|lyrics?)\b/.test(norm(c.t)) ? 0.8 : 1), vi = c => +c.vistas || 0;
  return list.filter(c => radioPasa(c, now)).sort((a, b) => sc(b) - sc(a) || vi(b) - vi(a));
}
// Cantante de un resultado de YouTube (canal sin «VEVO» ni «- Topic»), para no llenar la radio de uno solo
export const chanArtist = c => clean(String(c?.a || "").split(",")[0].replace(/\s*-\s*topic$/i, "").replace(/vevo$/i, ""));
// La cola de la radio: de las candidatas, las mejores por «más queridas»; fuera la misma canción y sus versiones
// (en vivo, letra, remix, karaoke, cover…), una sola subida por tema, lo que `skip` rechace (ya escuchado, bloqueado),
// y como mucho `seedCap` del mismo cantante y `otherCap` de cada otro. Si los topes la dejan corta, se completa sin ellos.
export function radioBuild(seed, cands, o = {}){
  const {max = 25, skip = () => false, seedCap = 8, otherCap = 3, now = Date.now()} = o;
  const ranked = radioRank(cands.filter(c => !skip(c)), now);
  const pool = radioPick(seed, ranked, ranked.length || 1); // las candidatas traen rad: 1 (de YouTube): también cae lo que no es la canción de estudio
  const cnt = new Map(), out = [];
  for (const c of pool){
    if (out.length >= max) break;
    const g = sameArtist(c, seed) ? "\0seed" : chanArtist(c), n = cnt.get(g) || 0;
    if (n >= (g === "\0seed" ? seedCap : otherCap)) continue;
    cnt.set(g, n + 1); out.push(c);
  }
  for (const c of pool){ if (out.length >= max) break; if (!out.includes(c)) out.push(c); }
  return out;
}
export const radioTitle = x => "Radio · " + String(x?.t || "").replace(/\s+/g, " ").trim().slice(0, 60);
// Con qué se busca al cantante de la canción (sin «- Topic» ni «VEVO»)
export function radioArtistQuery(x){
  const a = String(x?.a || "").split(",")[0].replace(/\s*-\s*topic$/i, "").replace(/vevo$/i, "").trim();
  return a.length >= 2 && !/^archivo de audio$/i.test(a) ? a : String(x?.t || "").split(/\s+[-–—|]\s+/)[0].trim();
}
const RADIO_GENERO = {lat: "éxitos música latina", hip: "éxitos reggaeton urbano", pop: "pop éxitos", ele: "electronic dance hits", reg: "reggae éxitos", cri: "música cristiana éxitos", roc: "rock éxitos", rnb: "r&b hits", sou: "soul clásicos", asi: "asian pop hits", cou: "country hits", jaz: "jazz clásicos", cla: "música clásica popular", ind: "indie hits"};
export const radioGenreQuery = codes => { const c = (codes || []).find(k => RADIO_GENERO[k]); return c ? RADIO_GENERO[c] : ""; };
// Caché por canción (texto JSON en localStorage): {clave: {at, l: [{t, a, y, v, l, p, s}]}}. Caduca a los 3 días; tope de 40 canciones.
export const RADIO_TTL = 3 * 86400e3, RADIO_CACHE_MAX = 40, RADIO_GUARDA = 80;
const radioParse = raw => { try { const m = JSON.parse(raw || "{}"); return m && typeof m === "object" && !Array.isArray(m) ? m : {}; } catch { return {}; } };
export function radioCacheGet(raw, key, now = Date.now(), ttl = RADIO_TTL){ // ttl Infinity: lo guardado aunque esté viejo
  const e = radioParse(raw)[key];
  if (!e || !Array.isArray(e.l) || !e.l.length || !(now - e.at <= ttl)) return null;
  return e.l.filter(c => c && c.y).map(c => ({t: String(c.t || ""), a: String(c.a || ""), y: String(c.y), k: "yt:" + c.y, rad: 1, vistas: +c.v || 0, likes: c.l == null ? null : +c.l, p: +c.p || 0, s: +c.s || 0}));
}
export function radioCachePut(raw, key, list, now = Date.now()){
  const m = radioParse(raw);
  m[key] = {at: now, l: list.slice(0, RADIO_GUARDA).map(c => ({t: c.t, a: c.a, y: c.y, v: c.vistas || 0, l: c.likes == null ? null : c.likes, p: c.p || 0, s: c.s || 0}))};
  const ks = Object.keys(m);
  for (const k of ks) if (!m[k] || !(now - m[k].at <= 14 * 86400e3)) delete m[k];
  const rest = Object.keys(m);
  if (rest.length > RADIO_CACHE_MAX) rest.sort((a, b) => m[a].at - m[b].at).slice(0, rest.length - RADIO_CACHE_MAX).forEach(k => delete m[k]);
  return JSON.stringify(m);
}
// Cupo de YouTube: se renueva a medianoche de California (08:00 UTC en invierno; 03:00 en Panamá). Tras un error de cuota no se
// gastan más búsquedas hasta entonces.
export const isQuotaErr = why => /quota/i.test(String(why ?? ""));
export function quotaUntil(now = Date.now()){
  const d = new Date(now); let t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 8);
  if (t <= now) t += 86400e3;
  return t;
}
export const quotaIsOut = (raw, now = Date.now()) => (+raw || 0) > now;
