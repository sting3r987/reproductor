// Prueba REAL de «Lo nuestro», las vistas y «Estrenos» (no corre con npm test ni npm run e2e): la app completa en localhost
// con los emuladores de Firebase, pero con YouTube de verdad. Gasta ~15 unidades de cuota de la YouTube Data API. Correr:
//   npx firebase emulators:exec --only firestore,auth --project demo-np "node tests/descubrir.real.mjs"
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { extname, join, normalize } from "node:path";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const ROOT = fileURLToPath(new URL("..", import.meta.url)), PORT = 5175, P = "demo-np";
const FS = `http://127.0.0.1:8080/v1/projects/${P}/databases/(default)/documents`;
const ADMIN = {Authorization: "Bearer owner", "Content-Type": "application/json"};
const enc = v => v === null || v === undefined ? {nullValue: null} : Array.isArray(v) ? {arrayValue: {values: v.map(enc)}}
  : typeof v === "object" ? {mapValue: {fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)]))}}
  : typeof v === "number" ? (Number.isInteger(v) ? {integerValue: String(v)} : {doubleValue: v}) : typeof v === "boolean" ? {booleanValue: v} : {stringValue: String(v)};
const dec = v => !v ? v : "mapValue" in v ? Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, dec(x)])) : "integerValue" in v ? +v.integerValue : "arrayValue" in v ? (v.arrayValue.values || []).map(dec) : Object.values(v)[0];
const put = (path, data) => fetch(`${FS}/${path}`, {method: "PATCH", headers: ADMIN, body: JSON.stringify({fields: enc(data).mapValue.fields})}).then(r => { if (!r.ok) throw new Error("put " + path + " " + r.status); });
const get = path => fetch(`${FS}/${path}`, {headers: ADMIN}).then(r => r.ok ? r.json() : null).then(d => d && dec({mapValue: d}));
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

const S = [
  {t: "Despacito", a: "Luis Fonsi, Daddy Yankee", k: "k-despacito", y: "kJQP7kiw5Fk", pl: ["Rodar"]},
  {t: "Gasolina", a: "Daddy Yankee", k: "k-gasolina", y: "CCF1_jI8Prk", pl: ["Rodar"]},
  {t: "DÁKITI", a: "Bad Bunny, Jhay Cortez", k: "k-dakiti", y: "TmKh7lAwnBI", pl: ["Rodar"]}
];
const RULES = readFileSync(join(ROOT, "firestore.rules"), "utf8").replace(/&& request\.auth\.token\.email\.lower\(\) in get\([^;]*;/, "&& request.auth.token.email in ['a@test.com', 'b@test.com'];");
const seed = async () => {
  await wipe(); await setRules(RULES);
  await put("catalog/main", {all: S, pls: ["Rodar"], rep: [], sinrep: []});
  await put("playlists/p1", {name: "Rodar", orden: 1, oculta: false, songs: S});
  // lo que contó la otra cuenta: Gasolina 5, Despacito 2, DÁKITI sonó 1 pero la saltó 3 veces
  await put("escuchas/otra", {c: {"k-gasolina": 5, "k-despacito": 2, "k-dakiti": 1}, s: {"k-dakiti": 3}, seed: 1});
};
const LOCAL = [process.env.PROGRAMFILES, process.env["PROGRAMFILES(X86)"], process.env.LOCALAPPDATA].filter(Boolean).flatMap(d => [join(d, "Google", "Chrome", "Application", "chrome.exe"), join(d, "Microsoft", "Edge", "Application", "msedge.exe")]);
const exe = process.env.CHROMIUM || LOCAL.find(f => existsSync(f));
const browser = await chromium.launch({executablePath: exe, args: ["--autoplay-policy=no-user-gesture-required"]});
const OUT = process.env.SHOTS || join(ROOT, "test-results"); mkdirSync(OUT, {recursive: true});
let quota = 0;
const errors = [];
async function open(w = 1100){
  const ctx = await browser.newContext({viewport: {width: w, height: 900}});
  await ctx.route(/googleapis\.com\/youtube\//, async r => { // la clave solo acepta la dirección de la app publicada
    quota += /\/search\?/.test(r.request().url()) ? 100 : 1;
    const res = await fetch(r.request().url(), {headers: {Referer: "https://sting3r987.github.io/reproductor/"}});
    await r.fulfill({status: res.status, contentType: "application/json", headers: {"Access-Control-Allow-Origin": "*"}, body: await res.text()});
  });
  const page = await ctx.newPage();
  page.on("pageerror", e => { errors.push(e.message); console.error("  error de página:", e.message); });
  await page.goto(URL0 + "?emu&debug&as=a@test.com");
  await page.waitForFunction(() => window.__npt?.loaded && window.__npt.mis.length > 0 && window.__npt.CAT.all.length > 0, null, {timeout: 30000});
  return {ctx, page};
}
const tail = async page => (await page.evaluate(() => document.querySelector("#dbg")?.textContent || "")).split("\n").slice(0, 25).reverse().join("\n   ");
let fails = 0;
async function step(name, fn){ try { await fn(); console.log("ok   " + name); } catch (e) { fails++; console.error("MAL  " + name + ": " + e.message); } }
const rows = page => page.$$eval("#list .row", rs => rs.map(r => ({t: r.querySelector(".t b")?.textContent, tags: [...r.querySelectorAll(".meta .tag")].map(t => t.textContent)})));

try {
  await seed();
  const {ctx, page} = await open();
  const me = await page.evaluate(() => window.__npt.escRef);
  await step("1) Lo nuestro: al entrar la cuenta arranca su conteo (escuchas/<uid>)", async () => {
    await page.waitForFunction(() => window.__npt.ESC.size === 2, null, {timeout: 15000});
    const d = await get(me); assert.ok(d && d.seed, "falta el documento propio con seed");
  });
  await step("2) Lo nuestro: suma las dos cuentas y lo saltado resta (Despacito 2+4 pasa a Gasolina 5; DÁKITI no sale)", async () => {
    await page.evaluate(() => { const n = window.__npt; for (let i = 0; i < 4; i++) n.escAdd(n.CAT.all[0], "c"); });
    await page.waitForFunction(() => (window.__npt.ESC.get(window.__npt.escRef.split("/")[1])?.c?.["k-despacito"] || 0) === 4, null, {timeout: 15000});
    await page.click("#tab-pls");
    await page.waitForSelector(".vpl [data-id='__nuestro']");
    await page.screenshot({path: join(OUT, "descubrir-1-playlists.png")});
    await page.click(".vpl .cv[data-id='__nuestro']");
    await page.waitForSelector("#list .row");
    const r = await rows(page); console.log("   ", JSON.stringify(r));
    assert.deepEqual(r.map(x => x.t), ["Despacito", "Gasolina"]);
    assert.ok(r[0].tags.includes("🔁 6") && r[1].tags.includes("🔁 5"), "faltan las etiquetas 🔁");
    await page.screenshot({path: join(OUT, "descubrir-2-lo-nuestro.png")});
  });
  await step("3) Vistas de YouTube en cada canción y orden «Más vistas»", async () => {
    await page.click("#tab-all");
    await page.waitForFunction(() => [...document.querySelectorAll("#list .row .tag.vis")].length === 3, null, {timeout: 20000});
    await page.selectOption("#sort", "v");
    const r = await rows(page); console.log("   ", JSON.stringify(r.map(x => [x.t, x.tags.find(t => t.startsWith("👁"))])));
    assert.deepEqual(r.map(x => x.t), ["Despacito", "DÁKITI", "Gasolina"]);
    await page.screenshot({path: join(OUT, "descubrir-3-vistas.png")});
    await page.selectOption("#sort", "");
  });
  await step("4) Saltar antes de 30 s cuenta como saltada", async () => {
    await page.evaluate(() => { const n = window.__npt; n.playFrom(1, n.CAT.all, "Todas", null, true); }); // Gasolina
    await page.waitForFunction(() => document.body.classList.contains("playing"), null, {timeout: 40000});
    await page.waitForTimeout(5000);
    await page.click("#next");
    await page.waitForFunction(() => (window.__npt.ESC.get(window.__npt.escRef.split("/")[1])?.s?.["k-gasolina"] || 0) === 1, null, {timeout: 15000});
  });
  await step("5) Estrenos: del género de lo que suena (urbano), con tendencias de PA, VE y CO, y suenan", async () => {
    await page.click("#tab-pls");
    await page.click(".vpl .cv[data-id='__estrenos']");
    try { await page.waitForFunction(() => window.__npt.EST && !document.querySelector("[data-act='estnew']")?.disabled, null, {timeout: 60000}); }
    finally { console.log("   " + await tail(page)); }
    const est = await page.evaluate(() => { const E = window.__npt.EST; return {err: E.err, n: E.list.length, fit: E.list.filter(e => e.fit >= 0.45).length, prof: E.prof, mix: E.list.filter(e => e.c.mix).length, rc: E.list.filter(e => e.c.rc?.length).length}; });
    console.log("   ", JSON.stringify(est));
    assert.ok(!est.err, est.err); assert.ok(est.n > 0, "sin estrenos"); assert.ok(est.prof.hip > 0.5, "el perfil debería ser urbano");
    const chips = await page.$$eval(".genre-now .tag", ts => ts.map(t => t.textContent)); console.log("   géneros:", chips.join(", "));
    assert.ok(chips.includes("Urbano"));
    const r = await rows(page); console.log("   ", JSON.stringify(r.slice(0, 6)));
    assert.ok(r.length > 0 && r.every(x => x.tags.some(t => t.startsWith("🆕"))), "cada estreno lleva 🆕");
    await page.screenshot({path: join(OUT, "descubrir-4-estrenos.png")});
    await page.click("[data-act='estall']");
    const all = (await rows(page)).length; assert.ok(all >= r.length, "Todos debe tener al menos los del género");
    await page.click("[data-act='estfit']");
    await page.click("[data-act='playall']");
    await page.waitForFunction(() => document.body.classList.contains("playing") && window.__npt.queue.length > 1, null, {timeout: 40000});
    await page.waitForTimeout(3000);
    await page.screenshot({path: join(OUT, "descubrir-5-estreno-suena.png")});
  });
  await ctx.close();
  await step("6) En el teléfono (390 px) las tarjetas y la cabecera de Estrenos se ven bien", async () => {
    const {ctx, page} = await open(390);
    await page.click("#tab-pls"); await page.waitForSelector(".vpl");
    await page.screenshot({path: join(OUT, "descubrir-6-movil.png"), fullPage: true});
    const over = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    assert.equal(over, false, "la página se sale de ancho");
    await ctx.close();
  });
  await step("sin errores de página", async () => assert.deepEqual(errors, []));
} finally { await browser.close(); server.close(); }
console.log("cuota gastada: ~" + quota + " unidades");
if (fails){ console.error(fails + " fallo(s)"); process.exit(1); }
console.log("todo bien");
