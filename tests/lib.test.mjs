// Pruebas de las funciones puras (lib.js). Correr: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import * as L from "../lib.js";

test("parseId reconoce enlaces de YouTube", () => {
  assert.equal(L.parseId("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10"), "dQw4w9WgXcQ");
  assert.equal(L.parseId("https://youtu.be/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(L.parseId("https://youtube.com/shorts/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(L.parseId("dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(L.parseId("hola mundo"), null);
});

test("la misma canción con otra clave se reconoce; remix y en vivo no", () => {
  const cat = {k: "Bad Bunny - Tití Me Preguntó", a: "Bad Bunny", t: "Tití Me Preguntó", y: "aaaaaaaaaaa"};
  const yt = {k: "yt:bbbbbbbbbbb", a: "Bad Bunny", t: "Bad Bunny - Tití Me Preguntó (Official Video) | Un Verano Sin Ti".split(" | ")[0], y: "bbbbbbbbbbb"};
  const topic = {k: "yt:ccccccccccc", a: "Bad Bunny - Topic", t: "Tití Me Preguntó", y: "ccccccccccc"};
  const same = {k: "yt:aaaaaaaaaaa", a: "Canal cualquiera", t: "otro nombre", y: "aaaaaaaaaaa"};
  const remix = {k: "yt:ddddddddddd", a: "Bad Bunny", t: "Tití Me Preguntó (Remix)", y: "ddddddddddd"};
  const vivo = {k: "yt:eeeeeeeeeee", a: "Bad Bunny", t: "Bad Bunny - Tití Me Preguntó (En Vivo)", y: "eeeeeeeeeee"};
  const otra = {k: "Bad Bunny - Efecto", a: "Bad Bunny", t: "Efecto", y: "fffffffffff"};
  assert.ok(L.sameSong(cat, yt)); assert.ok(L.sameSong(cat, topic)); assert.ok(L.sameSong(cat, same));
  assert.ok(!L.sameSong(cat, remix)); assert.ok(!L.sameSong(cat, vivo)); assert.ok(!L.sameSong(cat, otra));
  const all = [cat, yt, topic, otra, remix, same];
  assert.deepEqual(L.uniqueSongs(all), [cat, otra, remix]);
  assert.deepEqual(L.uniqueSongs(all, topic), [topic, otra, remix]);
  const tw = L.twinKeys(all);
  assert.deepEqual([...tw.get(cat.k)].sort(), [cat.k, yt.k, topic.k, same.k].sort());
  assert.equal(tw.get(otra.k), undefined);
  assert.ok(!L.sameSong({k: "1", a: "", t: "Intro"}, {k: "2", a: "", t: "Intro"}));
});

test("scParse acepta canciones y rechaza listas", () => {
  assert.equal(L.scParse("https://soundcloud.com/Artista/Cancion?si=1"), "https://soundcloud.com/artista/cancion");
  assert.equal(L.scParse("soundcloud.com/a/b/s-XyZ"), "https://soundcloud.com/a/b/s-XyZ");
  assert.equal(L.scParse("https://soundcloud.com/a/sets/lista"), null);
  assert.equal(L.scParse("https://on.soundcloud.com/abc123"), "https://on.soundcloud.com/abc123");
  assert.equal(L.scKey("https://soundcloud.com/a/b"), "sc:soundcloud.com/a/b");
});

test("norm, clean y claves de título y artista", () => {
  assert.equal(L.norm("Canción ÁÉ"), "cancion ae");
  assert.equal(L.clean("Marc Anthony - Vivir Mi Vida (Official Video).mp3"), "marc anthony vivir mi vida");
  assert.equal(L.titleKey({t: "Vivir Mi Vida (Remix)"}), "vivir mi vida");
  assert.equal(L.artistKey({a: "Daddy Yankee, Don Omar"}), "daddy yankee");
  assert.equal(L.esc('<a href="x">&'), "&lt;a href=&quot;x&quot;&gt;&amp;");
});

test("guess y fmt", () => {
  assert.deepEqual(L.guess("Marc Anthony - Vivir mi vida.mp3"), {a: "Marc Anthony", t: "Vivir mi vida"});
  assert.equal(L.guess("cancion_suelta.mp3").a, "Archivo de audio");
  assert.equal(L.fmt(125.9), "2:05");
  assert.equal(L.fmt(-3), "0:00");
});

test("ytKind y musicRank", () => {
  assert.equal(L.ytKind({t: "Tema (Video Oficial)", a: "Artista"}), "video");
  assert.equal(L.ytKind({t: "Tema", a: "Artista - Topic"}), "audio");
  assert.equal(L.musicRank({t: "Entrevista con el artista", a: "Canal"}), -1);
  assert.ok(L.musicRank({t: "Artista - Tema (Official Audio)", a: "ArtistaVEVO"}) >= 3);
  assert.deepEqual(L.onlyMusic([{t: "reaccion a tema", a: "x"}, {t: "A - B", a: "y"}]).map(x => x.t), ["A - B"]);
});

test("searchVariants y autoQueries", () => {
  assert.deepEqual(L.searchVariants("el cantante de la noche"), ["el cantante de la noche", "cantante noche"]);
  assert.equal(L.searchVariants("q", {t: "La Noche", a: "Joe Arroyo, Otro"})[1], "Joe Arroyo Noche");
  assert.deepEqual(L.autoQueries({t: "Ángel", a: "Elefante"}), ["Elefante Ángel", "Elefante Ángel audio", "Elefante Ángel letra"]);
  // con invitados: segunda consulta con el título sin paréntesis y los invitados (así salen las subidas que no nombran al primer artista)
  assert.equal(L.autoQueries({t: "El Conejito (feat. Jhoan & Oneil)", a: "Perreke, Jhoan, O'neil"})[1], "El Conejito Jhoan Oneil");
  assert.equal(L.autoQueries({t: "Danza Kuduro", a: "Don Omar, Lucenzo"})[1], "Danza Kuduro Lucenzo");
  assert.equal(L.autoQueries({t: "Gasolina (Remix)", a: "Daddy Yankee"})[1], "Daddy Yankee Gasolina");
  assert.equal(L.autoQueries({t: "El Conejito (feat. Jhoan & Oneil)", a: "Perreke"}).length, 4);
});

test("isoSecs y autoMatch", () => {
  assert.equal(L.isoSecs("PT1H2M3S"), 3723);
  assert.equal(L.isoSecs("PT4M"), 240);
  const x = {t: "Ángel", a: "Elefante"};
  assert.equal(L.autoMatch(x, {t: "Elefante - Ángel (Letra)", a: "7clouds"}, 290, 280), true);
  assert.equal(L.autoMatch(x, {t: "Elefante - Ángel (Cover)", a: "x"}, 290, 280), false, "cover que la canción no es");
  assert.equal(L.autoMatch(x, {t: "Elefante - Ángel", a: "x"}, 600, 280), false, "dura mucho más");
  assert.equal(L.autoMatch(x, {t: "Otra canción", a: "x"}, 280, 280), false, "otro título");
});

test("setWhere pone y quita campos por clave", () => {
  const l = [{k: "a", y: "1", e: "dudoso"}, {k: "b"}];
  assert.equal(L.setWhere(l, "a", {y: "2", e: null}), true);
  assert.deepEqual(l[0], {k: "a", y: "2"});
  assert.equal(L.setWhere(l, "zz", {y: "3"}), false);
});

test("plToggle no duplica ni falla si ya no está", () => {
  const s = [{k: "a"}];
  assert.equal(L.plToggle(s, {k: "b"}, true), true);
  assert.equal(L.plToggle(s, {k: "b"}, true), false, "ya estaba");
  assert.equal(L.plToggle(s, {k: "a"}, false), true);
  assert.equal(L.plToggle(s, {k: "a"}, false), false, "ya la quitó el otro");
  assert.deepEqual(s.map(x => x.k), ["b"]);
});

test("plAdd y plRemove", () => {
  const s = [{k: "a"}, {k: "b"}];
  assert.equal(L.plAdd(s, [{k: "b"}, {k: "c"}, {k: "c"}]), 1);
  assert.equal(L.plRemove(s, ["a", "zz"]), 1);
  assert.deepEqual(s.map(x => x.k), ["b", "c"]);
});

test("plMove mueve por clave aunque la lista haya cambiado", () => {
  const s = [{k: "a"}, {k: "b"}, {k: "c"}];
  assert.equal(L.plMove(s, "c", 0), true);
  assert.deepEqual(s.map(x => x.k), ["c", "a", "b"]);
  assert.equal(L.plMove(s, "zz", 0), false);
  L.plMove(s, "c", 99);
  assert.deepEqual(s.map(x => x.k), ["a", "b", "c"]);
});

test("cambios de los dos a la vez no se pisan", () => {
  // Servidor con la playlist [a]. A agrega b y B agrega c, cada uno desde su copia: la transacción vuelve a aplicar
  // cada cambio sobre lo último del servidor, así que quedan las dos.
  const server = [{k: "a"}];
  L.plToggle(server, {k: "b"}, true); // cambio de A
  L.plToggle(server, {k: "c"}, true); // cambio de B, sobre lo que ya guardó A
  assert.deepEqual(server.map(x => x.k), ["a", "b", "c"]);
});

test("addIfMissing", () => {
  const l = [{k: "a"}];
  assert.equal(L.addIfMissing(l, {k: "a"}), false);
  assert.equal(L.addIfMissing(l, {k: "b"}), true);
});

test("copias: dayId y oldCopies", () => {
  assert.equal(L.dayId(new Date(2026, 0, 5)), "2026-01-05");
  const ids = ["2026-01-01", "2026-01-03", "_indice", "2026-01-02", "antes-de-restaurar"];
  assert.deepEqual(L.oldCopies(ids, 2), ["2026-01-01"]);
  assert.deepEqual(L.oldCopies(ids, 14), []);
});

test("autoLoad/autoDump recuerdan 7 días y luego olvidan", () => {
  const now = 1e12;
  const m = new Map([["k1", {ids: ["x"], q: 3, tries: 3, used: ["x"], ref: 200, t: now}]]);
  const raw = L.autoDump(m, now);
  assert.equal(L.autoLoad(raw, now + 86400e3).get("k1").tries, 3);
  assert.equal(L.autoLoad(raw, now + 8 * 86400e3).has("k1"), false);
  assert.equal(L.autoLoad("no es json", now).size, 0);
});

test("Sin reproducir: agregar sin duplicados y quitar", () => {
  const l = [];
  assert.equal(L.blkAdd(l, {k: "a", t: "Uno", a: "X", f: "2026-11-20", c: 150}), true);
  assert.equal(L.blkAdd(l, {k: "a", t: "Uno", a: "X", f: "2026-11-21", c: 150}), false, "la misma canción no se repite");
  assert.equal(L.blkAdd(l, {k: "a", t: "Uno", a: "X", f: "2026-11-21", c: 100}), true, "cambia el motivo");
  assert.deepEqual(l, [{k: "a", t: "Uno", a: "X", f: "2026-11-20", c: 100}], "se queda la primera fecha");
  L.blkAdd(l, {k: "b", t: "Dos", a: "Y", f: "2026-11-20", c: 101});
  assert.equal(L.blkDrop(l, "a"), true); assert.equal(L.blkDrop(l, "a"), false);
  assert.deepEqual(l.map(s => s.k), ["b"]);
});

test("Sin reproducir: motivo, búsqueda web y archivos de audio", () => {
  assert.match(L.blkWhy(150), /fuera de su sitio/); assert.match(L.blkWhy(100), /no está disponible/); assert.match(L.blkWhy(5), /error 5/);
  assert.equal(L.blkSearch({t: "Vivir mi vida", a: "Marc Anthony, Otro"}), "https://www.google.com/search?q=Vivir%20mi%20vida%20Marc%20Anthony");
  for (const n of ["a.mp3", "a.M4A", "a.aac", "a.ogg", "a.wav", "a.opus", "a.webm"]) assert.equal(L.isAudioFile({name: n, type: ""}), true, n);
  assert.equal(L.isAudioFile({name: "x", type: "audio/mpeg"}), true);
  assert.equal(L.isAudioFile({name: "foto.jpg", type: "image/jpeg"}), false);
  assert.equal(L.isAudioFile({name: "clip.mp4", type: "video/mp4"}), false);
});

test("plRestore devuelve las quitadas a su puesto, sin repetir", () => {
  const mk = k => ({k, t: k, a: "x"});
  const l = [mk("a"), mk("b"), mk("c"), mk("d"), mk("e")];
  const quitadas = [{it: l[1], i: 1}, {it: l[3], i: 3}];
  L.plRemove(l, ["b", "d"]);
  assert.deepEqual(l.map(s => s.k), ["a", "c", "e"]);
  assert.equal(L.plRestore(l, quitadas), 2);
  assert.deepEqual(l.map(s => s.k), ["a", "b", "c", "d", "e"]);
  assert.equal(L.plRestore(l, quitadas), 0, "ya están: no se repiten");
  const m = [mk("a")]; // la lista cambió: queda lo más cerca posible
  assert.equal(L.plRestore(m, [{it: mk("z"), i: 9}, {it: mk("y"), i: -2}]), 2);
  assert.deepEqual(m.map(s => s.k), ["y", "a", "z"]);
});

test("failDecision: sigue hasta 5 fallos seguidos o el tamaño de la cola; sin conexión para", () => {
  const d = o => L.failDecision({fails: 1, size: 20, online: true, nextLocal: false, ...o});
  assert.equal(d({}).stop, false);
  assert.equal(d({fails: 4}).stop, false);
  assert.deepEqual(d({fails: 5}), {stop: true, why: "fails"});
  assert.equal(d({fails: 3, size: 3}).stop, true, "cola de 3: para a los 3");
  assert.equal(d({fails: 1, size: 1}).stop, true);
  assert.deepEqual(d({online: false}), {stop: true, why: "offline"});
  assert.equal(d({online: false, nextLocal: true}).stop, false, "sin señal pero la siguiente tiene archivo");
});

test("plFilter filtra por título o artista sin mayúsculas ni tildes", () => {
  const l = [{k: "1", t: "Vivir mi vida", a: "Marc Anthony"}, {k: "2", t: "Bailando", a: "Enrique Iglesias"}, {k: "3", t: "Ámame", a: "Ñengo"}];
  assert.deepEqual(L.plFilter(l, L.norm("ANTHONY")).map(s => s.k), ["1"]);
  assert.deepEqual(L.plFilter(l, L.norm("amame")).map(s => s.k), ["3"]);
  assert.deepEqual(L.plFilter(l, L.norm("zzz")), []);
  assert.equal(L.plFilter(l, ""), l);
});

test("queueNext deja la canción justo después de la actual (la mueve o la inserta)", () => {
  const o = [0, 1, 2, 3, 4];
  let r = L.queueNext(o, 1, 4); // estaba más adelante
  assert.deepEqual(r, {order: [0, 1, 4, 2, 3], at: 1, moved: true});
  r = L.queueNext(o, 3, 0); // estaba antes: la posición actual baja
  assert.deepEqual(r, {order: [1, 2, 3, 0, 4], at: 2, moved: true});
  r = L.queueNext(o, 1, 9); // no estaba en la cola
  assert.deepEqual(r, {order: [0, 1, 9, 2, 3, 4], at: 1, moved: true});
  assert.equal(L.queueNext(o, 1, 2).moved, false, "ya es la siguiente");
  assert.equal(L.queueNext(o, 1, 1).moved, false, "es la que suena");
  assert.deepEqual(L.queueNext([0, 1], 1, 0), {order: [1, 0], at: 0, moved: true}, "al final: da la vuelta, queda detrás de la actual");
  assert.deepEqual(o, [0, 1, 2, 3, 4], "no cambia la lista original");
});

test("temporizador: sleepSet, sleepDue y sleepLeft", () => {
  const t = 1_000_000;
  assert.deepEqual(L.sleepSet("30", t), {until: t + 30 * 60000});
  assert.deepEqual(L.sleepSet("song", t), {song: true});
  assert.equal(L.sleepSet("off", t), null);
  const s = L.sleepSet(15, t);
  assert.equal(L.sleepDue(s, t + 15 * 60000 - 1), false);
  assert.equal(L.sleepDue(s, t + 15 * 60000), true, "vence justo a la hora");
  assert.equal(L.sleepDue(s, t + 20 * 60000), true, "con la pantalla bloqueada se mira tarde: igual vence");
  assert.equal(L.sleepDue(s, t + 60000, true), false, "terminar una canción no vence uno por hora");
  assert.equal(L.sleepDue({song: true}, t, false), false);
  assert.equal(L.sleepDue({song: true}, t, true), true);
  assert.equal(L.sleepDue(null, t, true), false);
  assert.equal(L.sleepLeft(s, t), 15);
  assert.equal(L.sleepLeft(s, t + 60000 + 1), 14, "redondea hacia arriba");
  assert.equal(L.sleepLeft(s, t + 99 * 60000), 0);
  assert.equal(L.sleepLeft({song: true}, t), 0);
  assert.equal(L.sleepLeft(null, t), 0);
});

test("envClass distingue Safari y navegadores de iPhone de los que van dentro de otra app", () => {
  const base = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ";
  for (const [tail, browser] of [["Version/18.0 Mobile/15E148 Safari/604.1", "safari"], ["CriOS/130.0 Mobile/15E148 Safari/604.1", "chrome"], ["FxiOS/130.0 Mobile/15E148 Safari/605.1.15", "firefox"], ["EdgiOS/130.0 Mobile/15E148 Safari/605.1.15", "edge"]]){
    const e = L.envClass(base + tail, "iPhone", 5, false);
    assert.equal(e.ios, true); assert.equal(e.app, false, tail); assert.equal(e.browser, browser);
  }
  for (const tail of ["Mobile/15E148", "Mobile/15E148 [FBAN/FBIOS;FBAV/450.0]", "Mobile/15E148 Instagram 300.0", "Mobile/15E148 Safari Line/13.0", "GSA/300.0 Mobile/15E148 Safari/604.1"])
    assert.equal(L.envClass(base + tail, "iPhone", 5, false).app, true, tail);
  const alone = L.envClass(base + "Mobile/15E148", "iPhone", 5, true);
  assert.equal(alone.app, false, "la app instalada no es «dentro de otra app»"); assert.equal(alone.standalone, true);
  assert.equal(L.envClass("Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36", "Linux armv8l", 5, false).ios, false);
  assert.equal(L.envClass("Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15", "MacIntel", 0, false).ios, false);
  assert.equal(L.envClass("Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15", "MacIntel", 5, false).ios, true);
  assert.equal(L.envClass(undefined).app, false);
});
test("loginHelp da pasos de iPhone, el código y el entorno", () => {
  const ios = L.loginHelp("sin respuesta", {ios: true, standalone: true, label: "iPhone · app instalada"});
  assert.match(ios, /icono de la pantalla de inicio/); assert.match(ios, /sin respuesta · iPhone · app instalada$/);
  const and = L.loginHelp("auth/popup-blocked", {ios: false, standalone: false, label: "Android · chrome"});
  assert.match(and, /bloqueó la ventana/); assert.doesNotMatch(and, /Safari/);
});

test("en iPhone con Brave (o que se ve como Safari) la ayuda empieza por los escudos", () => {
  const ua = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
  for (const extra of ["", " Brave"]) assert.ok(L.loginHelp("sin respuesta", L.envClass(ua + extra, "iPhone", 5, false)).includes("1. " + L.BRAVE_TIP), extra);
  assert.equal(L.envClass(ua + " Brave", "iPhone", 5, false).brave, true);
  assert.ok(!L.loginHelp("sin respuesta", L.envClass("Mozilla/5.0 (Linux; Android 14) Chrome/130.0 Mobile Safari/537.36", "Linux armv8l", 5, false)).includes(L.BRAVE_TIP));
});

test("radio: no sigue con otra subida del mismo tema; sí con otras del artista o del género", () => {
  const seed = {k: "yt:aaaaaaaaaaa", y: "aaaaaaaaaaa", t: "Luis Fonsi - Despacito ft. Daddy Yankee", a: "LuisFonsiVEVO"};
  assert.equal(L.temaKey(seed), "despacito");
  assert.equal(L.temaKey({t: "Despacito", a: "Luis Fonsi - Topic"}), "despacito");
  assert.equal(L.temaKey({t: "Despacito - Luis Fonsi (Letra)", a: "Luis Fonsi"}), "despacito");
  assert.equal(L.temaKey({t: "Bad Bunny - Tití Me Preguntó (Official Video) | Un Verano Sin Ti", a: "Bad Bunny"}), "titi me pregunto");
  const letra = {k: "yt:bbbbbbbbbbb", y: "bbbbbbbbbbb", t: "Luis Fonsi, Daddy Yankee - Despacito (Letra/Lyrics)", a: "Letras Latinas"};
  const remix = {k: "yt:ccccccccccc", y: "ccccccccccc", t: "Luis Fonsi - Despacito (Remix) ft. Justin Bieber", a: "LuisFonsiVEVO"};
  const vivo = {k: "yt:ddddddddddd", y: "ddddddddddd", t: "Despacito (En Vivo) - Luis Fonsi", a: "Conciertos HD"};
  const suelta = {k: "yt:eeeeeeeeeee", y: "eeeeeeeeeee", t: "Despacito Luis Fonsi letra", a: "Canal X"};
  const otra = {k: "yt:fffffffffff", y: "fffffffffff", t: "Luis Fonsi - Échame La Culpa ft. Demi Lovato", a: "LuisFonsiVEVO"};
  const otra2 = {k: "yt:ggggggggggg", y: "ggggggggggg", t: "Échame La Culpa (Letra)", a: "Luis Fonsi - Topic"};
  const genero = {k: "yt:hhhhhhhhhhh", y: "hhhhhhhhhhh", t: "Daddy Yankee - Gasolina", a: "Daddy Yankee"};
  const corta = {k: "yt:iiiiiiiiiii", y: "iiiiiiiiiii", t: "Shakira - Tú", a: "Shakira"};
  for (const v of [letra, remix, vivo, suelta]) assert.ok(L.sameTema(seed, v), v.t);
  for (const v of [otra, genero, corta]) assert.ok(!L.sameTema(seed, v), v.t);
  assert.ok(!L.sameTema({t: "Tú", a: "Shakira"}, {t: "Carlos Vives - Volví a Nacer", a: "Carlos Vives"}));
  assert.deepEqual(L.radioPick(seed, [letra, otra, remix, seed, otra2, vivo, genero, suelta, corta]), [otra, genero, corta]);
  assert.deepEqual(L.radioPick(seed, [otra, genero, corta], 2), [otra, genero]);
  const yt = (t, a, y) => ({k: "yt:" + y, y, t, a, rad: 1});
  const dai = yt("Shakira, Burna Boy - Dai Dai (Official Video)", "shakiraVEVO", "jjjjjjjjjjj");
  const lista = [dai, yt("Shakira and Burna Boy perform Dai Dai at FIFA World Cup 2026 Opening Match!", "FIFA", "kkkkkkkkkkk"),
    yt("Shakira & Ghetto Kids - Dai Dai (Live from LMYNL World Tour)", "Shakira", "lllllllllll"), yt("Shakira - The Making of 'Soltera' | Vevo Footnotes", "shakiraVEVO", "mmmmmmmmmmm"),
    yt("KAROL G - AMARGURA (En Vivo)", "KarolGVEVO", "nnnnnnnnnnn"), yt("Pedro Capó, Farruko - Calma (Remix - Official Video)", "capoVEVO", "ooooooooooo"),
    {k: "Karol G - Amargura (En Vivo)", t: "Amargura (En Vivo)", a: "Karol G", y: "ppppppppppp"}];
  assert.deepEqual(L.radioPick(seed, lista).map(x => x.y), ["jjjjjjjjjjj", "ooooooooooo", "ppppppppppp"]); // lo tuyo entra aunque sea en vivo
  const v = (y, vistas) => ({k: "yt:" + y, y, t: "Tema " + y, a: "Canal", rad: 1, vistas});
  const mia = {k: "Mía", t: "Mía", a: "Yo", y: "m"};
  const muchas = [v("a", 9e6), v("b", 100), v("c", 5e6), mia, v("d", 4e6)];
  assert.deepEqual(L.popularFirst(muchas).map(x => x.y), ["a", "c", "m"]);                 // las de pocas vistas se saltan; lo tuyo entra
  assert.deepEqual(L.popularFirst([v("b", 100), mia, v("d", 4e6), v("e", 9)], 5e6, 2).map(x => x.y), ["m", "d", "b"]); // ninguna pasa: las más vistas
  assert.deepEqual(L.popularFirst([mia]).map(x => x.y), ["m"]);
  assert.ok(L.isPop(v("a", 5e6))); assert.ok(!L.isPop(v("a", 4999999))); assert.ok(!L.isPop(mia));
});

test("la vuelta: no se olvida nada hasta que sonaron todas; la última abre otra", () => {
  const g = [["a"], ["b", "b2"], ["c"]];
  let v = L.vueltaMark({}, "a", g, 1);
  v = L.vueltaMark(v, "b2", g, 2);          // una copia cuenta como la canción
  assert.deepEqual(v, {a: 1, b2: 2});
  assert.doesNotThrow(() => L.vueltaMark({}, "a", [new Set(["a", "a2"]), new Set(["b"])], 1)); // las copias vienen como Set (twinKeys)
  v = L.vueltaMark({...v, x: 9}, "c", g, 3); // era la última: vuelta nueva, sin tocar las de otras listas
  assert.deepEqual(v, {c: 3, x: 9});
});

test("la vuelta: una canción sola no la cierra y tiene tope", () => {
  assert.deepEqual(L.vueltaMark({z: 1}, "a", [["a"]], 2), {z: 1, a: 2});
  const lleno = Object.fromEntries(Array.from({length: L.VUELTA_MAX}, (_, i) => ["k" + i, i + 1]));
  const v = L.vueltaMark(lleno, "nueva", [], 99999);
  assert.equal(Object.keys(v).length, L.VUELTA_MAX);
  assert.ok(!v.k0 && v.nueva);
});

test("géneros de YouTube: códigos, perfil y si encaja", () => {
  const W = "https://en.wikipedia.org/wiki/";
  assert.deepEqual(L.topicCodes([W + "Music", W + "Hip_hop_music", W + "Music_of_Latin_America", W + "Hip_hop_music"]), ["hip", "lat"]);
  assert.deepEqual(L.topicCodes(undefined), []);
  const urbano = L.genreProfile([["hip", "lat", "pop"], ["hip", "lat"], ["hip", "lat", "pop"], ["hip", "lat", "ele"], []]);
  assert.equal(urbano.hip, 1); assert.equal(urbano.pop, 0.5);
  assert.deepEqual(L.genreNow(urbano), ["hip", "lat", "pop"]);
  assert.ok(L.genreFit(urbano, ["hip", "lat", "pop"]) >= L.GENRE_FIT);       // reguetón nuevo: sí
  assert.ok(L.genreFit(urbano, ["cri", "hip", "lat", "pop"]) >= L.GENRE_FIT); // mal etiquetado como cristiana: igual pasa
  assert.equal(L.genreFit(urbano, ["lat"]), 0);                               // vallenato: no (le falta lo urbano)
  assert.ok(L.genreFit(urbano, ["asi", "pop"]) < L.GENRE_FIT);                // k-pop: no
  assert.equal(L.genreFit(urbano, []), 0);
  const vallenato = L.genreProfile([["lat"], ["lat"], ["lat", "pop"]]);
  assert.ok(L.genreFit(vallenato, ["lat"]) >= L.GENRE_FIT);
  assert.ok(L.genreFit(vallenato, ["hip", "lat", "pop"]) < L.GENRE_FIT);
});

test("estrenos: nuevos con muchas vistas para su edad, más vistas por día primero", () => {
  const now = Date.UTC(2026, 11, 8), d = n => now - n * 864e5;
  const l = L.freshList([
    {y: "viejo", vistas: 9e8, pub: d(900)},
    {y: "lento", vistas: 4e5, pub: d(50)},    // 8 mil por día: no
    {y: "poco", vistas: 2e5, pub: d(1)},      // menos de 300 mil: no
    {y: "a", vistas: 12e6, pub: d(6)},        // 2 M por día
    {y: "b", vistas: 37e6, pub: d(18)},       // 2,05 M por día
    {y: "c", vistas: 1e6, pub: d(10)},
    {y: "sin", vistas: 5e6}
  ], now);
  assert.deepEqual(l.map(c => c.y), ["b", "a", "c"]);
  assert.equal(Math.round(L.perDay(12e6, d(6), now)), 2e6);
});

test("vistas en corto", () => {
  assert.equal(L.fmtViews(950), "950");
  assert.equal(L.fmtViews(350400), "350 mil");
  assert.equal(L.fmtViews(1500000), "1,5 M");
  assert.equal(L.fmtViews(1000000), "1 M");
  assert.equal(L.fmtViews(12345678), "12 M");
  assert.equal(L.fmtViews(2345000000), "2.345 M");
  assert.equal(L.fmtViews(undefined), "0");
  assert.equal(L.fmtViews(999600), "1 M");
  assert.equal(L.fmtViews(999999600), "1.000 M");
  assert.equal(L.fmtViews(9960000), "10 M");
});

test("Lo nuestro: suma las dos cuentas, junta copias y lo saltado resta", () => {
  const yo = {c: {a: 3, b: 1, "b-copia": 2, z: 5}, s: {c: 2}, u: {a: 10, b: 30}};
  const ella = {c: {a: 2, c: 1, d: 1}, s: {d: 4, a: 1}, u: {a: 20, c: 5}};
  const canon = k => k === "z" ? null : k === "b-copia" ? "b" : k;
  const top = L.ourTop([yo, ella, null], canon);
  assert.deepEqual(top.map(e => [e.k, e.plays, e.skips]), [["a", 5, 1], ["b", 3, 0]]); // c y d: saltadas más de lo que sonaron
  assert.deepEqual(top[1].keys, ["b", "b-copia"]);
  assert.equal(top[0].last, 20);
  assert.equal(L.ourTop([yo], k => k, 1).length, 1);
});

// ---------- Radio ----------
const yt = (id, t, a, v, l) => ({t, a, y: id, k: "yt:" + id, rad: 1, vistas: v, likes: l});

test("radio: «más queridas» = me gusta suavizados por vistas, con premio a muchas vistas y mínimo", () => {
  // muchas vistas con tasa normal le gana a pocas vistas con tasa enorme
  assert.ok(L.queridaScore(50e6, 1e6) > L.queridaScore(3000, 300));
  // a igual tasa, más vistas es mejor
  assert.ok(L.queridaScore(100e6, 2e6) > L.queridaScore(1e6, 2e4));
  // a iguales vistas, más me gusta es mejor
  assert.ok(L.queridaScore(10e6, 400e3) > L.queridaScore(10e6, 100e3));
  // sin me gusta (null) cuenta como tasa neutra: manda solo las vistas
  assert.ok(L.queridaScore(80e6, null) > L.queridaScore(2e6, null));
  // un éxito enorme (0,6–1 % de me gusta) no pierde contra un video chico con 12 %
  assert.ok(L.queridaScore(8.6e9, 55e6) > L.queridaScore(150e3, 18e3));
  assert.ok(L.queridaScore(1e9, 1e7) > L.queridaScore(1e6, 5e4));
  assert.equal(L.queridaScore(0, 5), 0);
  // de una misma canción queda la oficial aunque la de letra tenga mejor proporción; si solo hay la de letra, entra
  const of = {t: "Bad Bunny - Dákiti", a: "Bad Bunny", y: "o", k: "yt:o", rad: 1, vistas: 1e9, likes: 8e6}, le = {t: "Bad Bunny - Dákiti (Letra)", a: "Bad Bunny", y: "l", k: "yt:l", rad: 1, vistas: 1.1e9, likes: 12e6};
  const sem = {t: "Efecto", a: "Bad Bunny", y: "s", k: "s"};
  assert.deepEqual(L.radioBuild(sem, [le, of]).map(c => c.y), ["o"]);
  assert.deepEqual(L.radioBuild(sem, [le]).map(c => c.y), ["l"]);
  assert.equal(L.queridaScore(10e6, undefined), L.queridaScore(10e6, null));
  // con «me gusta» ocultos no gana por tasa 0: una con likes ocultos no queda debajo de una con tasa normal pero pocas vistas
  assert.ok(L.queridaScore(90e6, null) > L.queridaScore(150e3, 3e3));
  const lista = [yt("a", "A", "x", 3000, 600), yt("b", "B", "x", 80e6, 1.6e6), yt("c", "C", "x", 90e3, 9e3), yt("d", "D", "x", 60e6, 1.8e6)];
  assert.deepEqual(L.radioRank(lista).map(c => c.y), ["d", "b"]);   // d: 3 % de 60 M le gana a b: 2 % de 80 M; bajo el umbral no entran ni se completan con otras
});

test("radio: la cola quita versiones, mismo tema, lo ya escuchado y limita por cantante", () => {
  const seed = {t: "Despacito", a: "Luis Fonsi", k: "k1", y: "seedseedsee"};
  const base = [
    yt("v1", "Luis Fonsi - Despacito (Letra)", "Luis Fonsi", 8e9, 4e7),                 // el mismo tema
    yt("v2", "Luis Fonsi - Despacito (Remix)", "Luis Fonsi", 1e9, 1e7),
    yt("c1", "Luis Fonsi - Échame La Culpa", "Luis Fonsi", 1.5e9, 1.2e7),
    yt("c1b", "Luis Fonsi - Échame La Culpa (Official Audio)", "Luis Fonsi", 90e6, 8e5), // otra subida del mismo tema
    yt("c2", "Luis Fonsi - Date La Vuelta (En Vivo)", "Luis Fonsi", 5e8, 4e6),          // en vivo
    yt("c3", "Karaoke Despacito", "KaraokeCanal", 3e8, 1e6),                            // karaoke
    yt("c4", "Marc Anthony - Vivir Mi Vida (Cover)", "Fulano", 9e8, 9e6),               // cover
    yt("o1", "Daddy Yankee - Gasolina", "Daddy Yankee", 1.3e9, 8e6),
    yt("o2", "Wisin - Adrenalina", "WisinVEVO", 7e8, 5e6),
    yt("o3", "Pocas vistas", "Nadie", 900, 800),
  ];
  const out = L.radioBuild(seed, base, {max: 25});
  assert.deepEqual(out.map(c => c.y).sort(), ["c1", "o1", "o2"].sort());
  assert.ok(!out.some(c => /despacito|karaoke|cover|vivo|remix/i.test(c.t)));
  assert.equal(out.filter(c => c.y === "c1" || c.y === "c1b").length, 1);
  assert.ok(L.queridaScore(out[0].vistas, out[0].likes) >= L.queridaScore(out[1].vistas, out[1].likes));
  // lo ya escuchado queda fuera
  const sin = L.radioBuild(seed, base, {skip: c => c.y === "o1"});
  assert.ok(!sin.some(c => c.y === "o1"));
  // tope de cantantes: 3 por cada otro; 8 del mismo (se completa sin topes si queda corta)
  const muchas = Array.from({length: 40}, (_, i) => yt("m" + String(i).padStart(8, "0"), "Tema" + i + " - Otro " + i, "Mismo Canal", 60e6 + i, 1e6));
  assert.equal(L.radioBuild(seed, muchas, {max: 25, otherCap: 3}).length, 25);
  const mezcla = muchas.slice(0, 10).concat(Array.from({length: 12}, (_, i) => yt("n" + String(i).padStart(8, "0"), "Cancion" + i + " - Dist " + i, "Cantante" + i, 60e6 + i, 1e6)));
  const topes = L.radioBuild(seed, mezcla, {max: 12});
  assert.ok(topes.filter(c => c.a === "Mismo Canal").length <= 3);
  // texto ajeno: la lib no lo toca, pero el título de la radio sale recortado y en una línea
  assert.equal(L.radioTitle({t: "  A\n  B  "}), "Radio · A B");
  assert.ok(L.radioTitle({t: "x".repeat(200)}).length <= 70);
  assert.equal(L.radioTitle({t: "<b>x</b>"}), "Radio · <b>x</b>"); // se muestra con textContent, nunca como HTML
});

test("radio: solo éxitos comerciales (umbral de vistas, versiones, mezclas largas y vetadas) - h70", () => {
  const NOW = Date.UTC(2026, 11, 13), dias = n => NOW - n * 86400e3, seed = {t: "Canción semilla", a: "Alguien", k: "s", y: "semillasemi"};
  const c = (id, t, v, o = {}) => ({...yt(id, t, "Canal " + id, v, v / 80), p: dias(2000), s: 210, ...o});
  // umbral: un solo lugar (RADIO_HIT_VIEWS); los éxitos viejos entran por vistas, no por fecha
  assert.equal(L.RADIO_HIT_VIEWS, 50e6);
  assert.ok(L.radioHit(c("a", "X - Vieja", L.RADIO_HIT_VIEWS, {p: dias(9000)}), NOW));      // un éxito de hace 25 años entra
  assert.ok(!L.radioHit(c("b", "X - Casi", L.RADIO_HIT_VIEWS - 1), NOW));
  assert.ok(!L.radioHit(c("c", "X - Sin dato", 0), NOW) && !L.radioHit({}, NOW));
  // un lanzamiento reciente entra con menos, pero no con poco
  assert.ok(L.radioHit(c("d", "X - Nueva", L.RADIO_NEW_VIEWS, {p: dias(30)}), NOW));
  assert.ok(!L.radioHit(c("e", "X - Nueva chica", L.RADIO_NEW_VIEWS - 1, {p: dias(30)}), NOW));
  assert.ok(!L.radioHit(c("f", "X - No tan nueva", L.RADIO_NEW_VIEWS, {p: dias(400)}), NOW));
  assert.ok(!L.radioHit(c("g", "X - Fecha futura", L.RADIO_NEW_VIEWS, {p: NOW + 86400e3}), NOW));
  // subir el listón deja fuera lo que antes pasaba (el umbral manda: la lista sale de él, no de una lista fija)
  const casi = c("h", "A - Éxito justo", 70e6);
  assert.deepEqual(L.radioBuild(seed, [casi], {now: NOW}).map(x => x.y), ["h"]);
  // versiones y mezclas
  const malas = [
    c("m1", "Fulano - Tema (Cover)", 900e6), c("m2", "Tema - Karaoke Version", 900e6), c("m3", "Fulano - Tema (Slowed + Reverb)", 900e6),
    c("m4", "Fulano - Tema (Sped Up)", 900e6), c("m5", "Fulano - Tema (Remix) DJ Nadie", 90e6), c("m6", "Fulano - Tema (Acoustic Version)", 120e6),
    c("m7", "Los mejores éxitos 2 horas non stop", 900e6), c("m8", "Fulano - Tema largo", 900e6, {s: 1500}), c("m9", "Fulano - Tema en vivo", 900e6),
    c("m10", "Fulano - Tema nightcore", 900e6), c("m11", "Fulano - Tema (Mashup)", 900e6),
  ];
  for (const m of malas) assert.ok(!L.radioPasa(m, NOW), m.t);
  assert.ok(L.radioPasa(c("r1", "Pedro Capó, Farruko - Calma (Remix - Official Video)", 3.2e9), NOW));   // la versión que es el éxito
  assert.ok(L.radioPasa(c("r2", "Fulano - Tema (Official Video)", 900e6), NOW));
  assert.equal(L.radioBuild(seed, malas.concat(c("r3", "Mengano - Éxito real", 400e6)), {now: NOW}).map(x => x.y).join(), "r3");
  // vetadas: «Pokito» no sale aunque sea un éxito reciente con muchas vistas, en ninguna de sus subidas; las demás de ese artista sí
  const pk = [c("p1", "Daddy Yankee and Diljit Dosanjh - POKITO (Official Music Video)", 66e6, {p: dias(30)}), c("p2", "POKITO | Daddy Yankee - Topic", 90e6), c("p3", "Daddy Yankee - Gasolina (Video Oficial)", 1.3e9)];
  assert.ok(L.radioNever(pk[0]) && L.radioNever(pk[1]) && !L.radioNever(pk[2]));
  assert.deepEqual(L.radioBuild(seed, pk, {now: NOW}).map(x => x.y), ["p3"]);
  assert.deepEqual(L.radioPick(seed, pk).map(x => x.y), ["p3"]);               // también la usa el «seguir con parecidas»
  // sin completar con desconocidas: si nada pasa, la lista queda vacía
  assert.deepEqual(L.radioBuild(seed, [c("z1", "Nadie - Poco oída", 3e6), c("z2", "Otro - Menos", 9e5)], {now: NOW}), []);
  // radioCand: la fecha y la duración de YouTube llegan a la candidata (y a la caché)
  const it = {id: "abc", snippet: {title: "A &amp; B", channelTitle: "Canal", publishedAt: "2026-10-30T00:00:00Z"}, contentDetails: {duration: "PT4M8S"}, statistics: {viewCount: "66701345", likeCount: "736154"}};
  const cand = L.radioCand(it, x => x.replace("&amp;", "&"));
  assert.deepEqual([cand.t, cand.vistas, cand.likes, cand.s, cand.p, cand.k], ["A & B", 66701345, 736154, 248, Date.parse("2026-10-30T00:00:00Z"), "yt:abc"]);
  const back = L.radioCacheGet(L.radioCachePut("", "v:1", [cand], NOW), "v:1", NOW)[0];
  assert.deepEqual([back.p, back.s], [cand.p, cand.s]);
});

test("radio: consultas del cantante y del género", () => {
  assert.equal(L.radioArtistQuery({a: "Bad Bunny - Topic", t: "x"}), "Bad Bunny");
  assert.equal(L.radioArtistQuery({a: "LuisFonsiVEVO", t: "x"}), "LuisFonsi");
  assert.equal(L.radioArtistQuery({a: "Archivo de audio", t: "Juan - Canción"}), "Juan");
  assert.ok(L.radioGenreQuery(["lat", "pop"]).includes("latina"));
  assert.equal(L.radioGenreQuery([]), "");
  assert.equal(L.radioGenreQuery(["zzz"]), "");
});

test("radio: caché por canción con caducidad, tope y texto dañado", () => {
  const T = 1e12, list = [yt("a", "A", "x", 5e6, 1e5), yt("b", "B", "y", 3e6, null)];
  let raw = L.radioCachePut("", "v:1", list, T);
  const got = L.radioCacheGet(raw, "v:1", T + 1000);
  assert.deepEqual(got.map(c => [c.y, c.vistas, c.likes, c.rad, c.k]), [["a", 5e6, 1e5, 1, "yt:a"], ["b", 3e6, null, 1, "yt:b"]]);
  assert.equal(L.radioCacheGet(raw, "v:1", T + L.RADIO_TTL + 1), null);                  // caducó
  assert.ok(L.radioCacheGet(raw, "v:1", T + L.RADIO_TTL + 1, Infinity));                  // pero se puede usar sin cuota
  assert.equal(L.radioCacheGet(raw, "v:2", T), null);
  for (const mal of [null, "", "no es json", "[1,2]", '{"v:1":5}', '{"v:1":{"at":1,"l":"x"}}']) assert.equal(L.radioCacheGet(mal, "v:1", T), null);
  assert.ok(JSON.parse(L.radioCachePut("no es json", "v:9", list, T))["v:9"]);            // sobre texto dañado: parte de cero
  // tope: se queda con las 40 más nuevas
  let r = "";
  for (let i = 0; i < 55; i++) r = L.radioCachePut(r, "v:" + i, list, T + i);
  const m = JSON.parse(r); assert.equal(Object.keys(m).length, L.RADIO_CACHE_MAX); assert.ok(m["v:54"] && !m["v:0"]);
  // lo de más de 14 días se limpia solo
  assert.ok(!JSON.parse(L.radioCachePut(L.radioCachePut("", "viejo", list, T), "nuevo", list, T + 15 * 86400e3)).viejo);
  // no guarda más de RADIO_GUARDA
  const gran = Array.from({length: 200}, (_, i) => yt("g" + i, "t" + i, "a", 1e6, 1));
  assert.equal(L.radioCacheGet(L.radioCachePut("", "k", gran, T), "k", T).length, L.RADIO_GUARDA);
});

test("radio: freno de cupo hasta la renovación (08:00 UTC)", () => {
  assert.ok(L.isQuotaErr("quotaExceeded")); assert.ok(L.isQuotaErr("dailyLimitExceeded") === false); assert.ok(!L.isQuotaErr(403)); assert.ok(!L.isQuotaErr(undefined));
  const t = Date.UTC(2026, 11, 12, 20, 0, 0), u = L.quotaUntil(t);
  assert.equal(u, Date.UTC(2026, 11, 13, 8, 0, 0));
  assert.equal(L.quotaUntil(Date.UTC(2026, 11, 12, 3, 0, 0)), Date.UTC(2026, 11, 12, 8, 0, 0));
  assert.ok(L.quotaIsOut(String(u), t)); assert.ok(!L.quotaIsOut(String(u), u + 1)); assert.ok(!L.quotaIsOut(null, t)); assert.ok(!L.quotaIsOut("abc", t));
});
