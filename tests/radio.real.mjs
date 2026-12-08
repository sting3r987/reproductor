// Prueba REAL de «seguir con parecidas» (no corre con npm test ni npm run e2e): la app completa en localhost con los
// emuladores de Firebase, pero con YouTube de verdad. Comprueba que una canción puesta desde la búsqueda (o sola en la cola)
// no se repite ni sigue con otra subida del mismo tema: sigue con canciones parecidas. Gasta ~210 unidades de cuota. Correr:
//   npx firebase emulators:exec --only firestore,auth --project demo-np "node tests/radio.real.mjs"
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { extname, join, normalize } from "node:path";
import assert from "node:assert/strict";
import { sameTema, sameSong } from "../lib.js";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const ROOT = fileURLToPath(new URL("..", import.meta.url)), PORT = 5175, P = "demo-np";
const FS = `http://127.0.0.1:8080/v1/projects/${P}/databases/(default)/documents`;
const ADMIN = {Authorization: "Bearer owner", "Content-Type": "application/json"};
const enc = v => v === null || v === undefined ? {nullValue: null} : Array.isArray(v) ? {arrayValue: {values: v.map(enc)}}
  : typeof v === "object" ? {mapValue: {fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)]))}}
  : typeof v === "number" ? (Number.isInteger(v) ? {integerValue: String(v)} : {doubleValue: v}) : typeof v === "boolean" ? {booleanValue: v} : {stringValue: String(v)};
const put = (path, data) => fetch(`${FS}/${path}`, {method: "PATCH", headers: ADMIN, body: JSON.stringify({fields: enc(data).mapValue.fields})}).then(r => { if (!r.ok) throw new Error("put " + path + " " + r.status); });
const setRules = text => fetch(`http://127.0.0.1:8080/emulator/v1/projects/${P}:securityRules`, {method: "PUT", headers: ADMIN, body: JSON.stringify({rules: {files: [{content: text}]}})}).then(r => { if (!r.ok) throw new Error("reglas " + r.status); });
const wipe = () => fetch(`http://127.0.0.1:8080/emulator/v1/projects/${P}/databases/(default)/documents`, {method: "DELETE"});

const TYPES = {".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png"};
const server = createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname); if (p.endsWith("/")) p += "index.html";
  const f = normalize(join(ROOT, p)); if (!f.startsWith(ROOT)){ res.writeHead(403).end(); return; }
  try { res.writeHead(200, {"Content-Type": TYPES[extname(f)] || "application/octet-stream", "Cache-Control": "no-store"}).end(await readFile(f)); }
  catch { res.writeHead(404).end(); }
}).listen(PORT);
const URL0 = `http://localhost:${PORT}/`;

const S = (a, t, y) => ({t, a, k: a + " - " + t, y, pl: ["Rodar"]});
const DESPACITO = S("Luis Fonsi, Daddy Yankee", "Despacito", "kJQP7kiw5Fk");
const MIA = [DESPACITO, S("Luis Fonsi", "Canción de prueba uno", "vid00000001"), S("Otro Artista", "Canción de prueba dos", "vid00000002"), S("Luis Fonsi", "Despacito (Remix)", "vid00000003")];
const RULES = readFileSync(join(ROOT, "firestore.rules"), "utf8").replace(/&& request\.auth\.token\.email\.lower\(\) in get\([^;]*;/, "&& request.auth.token.email in ['a@test.com', 'b@test.com'];");
const seed = async all => {
  await wipe(); await setRules(RULES);
  await put("catalog/main", {all, pls: ["Rodar"], rep: [], sinrep: []});
  await put("playlists/p1", {name: "Rodar", orden: 1, oculta: false, songs: [all[0]]});
};
const LOCAL = [process.env.PROGRAMFILES, process.env["PROGRAMFILES(X86)"], process.env.LOCALAPPDATA].filter(Boolean).flatMap(d => [join(d, "Google", "Chrome", "Application", "chrome.exe"), join(d, "Microsoft", "Edge", "Application", "msedge.exe")]);
const exe = process.env.CHROMIUM || LOCAL.find(f => existsSync(f));
const browser = await chromium.launch({executablePath: exe, args: ["--autoplay-policy=no-user-gesture-required"]});
const OUT = process.env.SHOTS || join(ROOT, "test-results"); mkdirSync(OUT, {recursive: true});
let quota = 0, pocasHecho = false;
async function open(sinDatos){
  const ctx = await browser.newContext({viewport: {width: 1100, height: 900}});
  // La clave de YouTube solo acepta peticiones de la app publicada: se piden desde aquí con su dirección
  await ctx.route(/googleapis\.com\/youtube\//, async r => {
    if (sinDatos === true) return r.fulfill({contentType: "application/json", headers: {"Access-Control-Allow-Origin": "*"}, body: JSON.stringify({items: []})});
    quota += /\/search\?/.test(r.request().url()) ? 100 : 1;
    const res = await fetch(r.request().url(), {headers: {Referer: "https://sting3r987.github.io/reproductor/"}});
    let body = await res.text();
    // "pocas": en la primera lista de parecidas todo sale con pocas vistas (como un cantante poco visto); la segunda llega tal cual
    if (sinDatos === "pocas" && /statistics/.test(r.request().url()) && !pocasHecho){ pocasHecho = true; const d = JSON.parse(body); (d.items || []).forEach((it, n) => { it.statistics = {viewCount: String(1000 + n)}; }); body = JSON.stringify(d); }
    await r.fulfill({status: res.status, contentType: "application/json", headers: {"Access-Control-Allow-Origin": "*"}, body});
  });
  const page = await ctx.newPage();
  page.on("pageerror", e => console.error("  error de página:", e.message));
  await page.goto(URL0 + "?emu&debug&as=a@test.com");
  await page.waitForFunction(() => window.__npt?.loaded && window.__npt.mis.length > 0 && window.__npt.CAT.all.length > 0, null, {timeout: 30000});
  return {ctx, page};
}
const cola = page => page.evaluate(() => window.__npt.order.map(x => ({t: x.t, a: x.a, k: x.k, y: x.y, rad: x.rad || 0, vistas: x.vistas || 0})));
const suena = page => page.evaluate(() => ({t: document.querySelector("#nt").textContent, playing: document.body.classList.contains("playing"), pos: document.querySelector("#pos").textContent, next: document.querySelector("#next-t").textContent}));
const tail = async page => (await page.evaluate(() => document.querySelector("#dbg")?.textContent || "")).split("\n").slice(0, 25).reverse().join("\n   ");
const lista = q => q.map((x, n) => "     " + (n ? n + ". " : "▶ ") + x.t + " · " + x.a + (x.rad ? "  (" + Math.round(x.vistas / 1e6) + " M de vistas)" : n ? "  [de tu música]" : "")).join("\n");
function revisar(q){
  assert.ok(q.length >= 6, "deben llegar parecidas (llegaron " + (q.length - 1) + ")");
  for (const x of q.slice(1)){ assert.ok(!sameTema(q[0], x) && !sameSong(q[0], x), "mismo tema en la cola: " + x.t); }
  for (const x of q.slice(1)) if (x.rad) assert.ok(x.vistas >= 5e6, "pocas vistas: " + x.t + " (" + x.vistas + ")");
  for (let i = 1; i < q.length; i++) for (let j = i + 1; j < q.length; j++) assert.ok(!sameSong(q[i], q[j]), "repetida en la cola: " + q[j].t);
}
let fails = 0;
async function step(name, fn){ try { await fn(); console.log("ok   " + name); } catch (e) { fails++; console.error("MAL  " + name + ": " + e.message); } }

try {
  await step("1) Buscar en YouTube, tocar un resultado: suena solo y después siguen parecidas, no el mismo tema", async () => {
    await seed([DESPACITO]); const {ctx, page} = await open();
    try {
      await page.fill("#q", "shakira waka waka"); await page.click('[data-act="yt-go"]');
      await page.waitForSelector("#ytlist .play", {timeout: 30000});
      const res = await page.$$eval("#ytlist .row .t b", els => els.map(e => e.textContent));
      console.log("   resultados de la búsqueda:\n" + res.map(t => "     - " + t).join("\n"));
      await page.click("#ytlist .play");
      await page.waitForFunction(() => window.__npt.queue.length > 1, null, {timeout: 40000});
      const q = await cola(page); console.log("   cola:\n" + lista(q));
      assert.equal(q[0].t, res[0]); revisar(q);
      await page.waitForFunction(() => document.body.classList.contains("playing"), null, {timeout: 40000});
      const antes = await suena(page);
      await page.evaluate(() => window.__npt.endTrack()); // como si la canción terminara sola
      await page.waitForFunction(t => document.querySelector("#nt").textContent !== t && document.body.classList.contains("playing"), antes.t, {timeout: 40000});
      await page.waitForTimeout(3000);
      const s = await suena(page); console.log("   antes:", JSON.stringify(antes), "\n   al terminar:", JSON.stringify(s));
      assert.equal(s.t, q[1].t); assert.equal(s.playing, true);
      const rep = await page.evaluate(() => (window.__npt.CAT.rep || []).map(x => x.t));
      console.log("   guardadas en Todas por haber sonado:", JSON.stringify(rep));
      assert.deepEqual(rep, [q[0].t], "la parecida aún no se guarda (no lleva 30 s)");
      await page.screenshot({path: join(OUT, "radio-1.png")});
    } finally { console.log("   " + await tail(page)); await ctx.close(); }
  });
  await step("2) Una canción de tu música sola en la cola: al terminar no se repite, sigue con parecidas", async () => {
    await seed(MIA); const {ctx, page} = await open();
    try {
      await page.evaluate(() => { const n = window.__npt; n.playFrom(0, [n.CAT.all[0]], "Todas", null, true); });
      await page.waitForFunction(() => window.__npt.queue.length > 1, null, {timeout: 40000});
      const q = await cola(page); console.log("   cola:\n" + lista(q)); revisar(q);
      await page.waitForFunction(() => document.body.classList.contains("playing"), null, {timeout: 40000});
      await page.evaluate(() => window.__npt.endTrack());
      await page.waitForFunction(() => document.querySelector("#nt").textContent !== "Despacito", null, {timeout: 20000});
      const s = await suena(page); console.log("   al terminar:", JSON.stringify(s));
      assert.equal(s.t, q[1].t);
    } finally { console.log("   " + await tail(page)); await ctx.close(); }
  });
  await step("3) Si YouTube no da parecidas: sigue con tu música, primero el mismo artista y sin otra versión del tema", async () => {
    await seed(MIA); const {ctx, page} = await open(true);
    try {
      await page.evaluate(() => { const n = window.__npt; n.playFrom(0, [n.CAT.all[0]], "Todas", null, true); });
      await page.waitForFunction(() => window.__npt.queue.length > 1, null, {timeout: 40000});
      const q = await cola(page); console.log("   cola:\n" + lista(q));
      assert.deepEqual(q.map(x => x.t), ["Despacito", "Canción de prueba uno", "Canción de prueba dos"]);
    } finally { console.log("   " + await tail(page)); await ctx.close(); }
  });
  await step("4) Cantante con pocas vistas: las de pocas vistas se saltan y se pasa a parecidos con muchas vistas", async () => {
    await seed([DESPACITO]); const {ctx, page} = await open();
    try {
      await page.fill("#q", process.env.RADIO_Q || "ulpiano vergara"); await page.click('[data-act="yt-go"]');
      await page.waitForSelector("#ytlist .play", {timeout: 30000});
      await page.click("#ytlist .play");
      await page.waitForFunction(() => window.__npt.queue.length > 1, null, {timeout: 60000});
      const q = await cola(page); console.log("   cola:" + String.fromCharCode(10) + lista(q)); revisar(q);
    } finally { console.log("   " + await tail(page)); await ctx.close(); }
  });
  await step("5) Casi nada con muchas vistas en la primera lista: salta a la parecida más vista y sigue con las de su lista", async () => {
    await seed(MIA); const {ctx, page} = await open("pocas");
    try {
      await page.evaluate(() => { const n = window.__npt; n.playFrom(0, [n.CAT.all[0]], "Todas", null, true); });
      await page.waitForFunction(() => window.__npt.queue.length > 1, null, {timeout: 60000});
      const q = await cola(page); console.log("   cola:" + String.fromCharCode(10) + lista(q)); revisar(q);
      assert.match(await tail(page), /pocas con muchas vistas: sumé las parecidas a/);
    } finally { console.log("   " + await tail(page)); await ctx.close(); }
  });
} finally { await browser.close(); server.close(); }
console.log("cuota gastada: ~" + quota + " unidades");
if (fails){ console.error(fails + " fallo(s)"); process.exit(1); }
console.log("todo bien");
