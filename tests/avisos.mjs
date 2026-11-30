// Prueba de «Avisos en este aparato» con un ntfy falso (no toca Firebase ni ntfy.sh).
// Correr: node tests/avisos.mjs   (sirve la app en localhost y la maneja con Chromium o el Chrome instalado)
import http from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const TIPOS = {".html": "text/html; charset=utf-8", ".js": "text/javascript", ".webmanifest": "application/manifest+json", ".svg": "image/svg+xml", ".png": "image/png"};
const app = http.createServer((q, s) => {
  const p = decodeURIComponent(new URL(q.url, "http://x").pathname), f = join(ROOT, p === "/" ? "index.html" : p);
  if (!f.startsWith(ROOT) || !existsSync(f)){ s.writeHead(404); return s.end(); }
  s.writeHead(200, {"Content-Type": TIPOS[extname(f)] || "application/octet-stream"}); s.end(readFileSync(f));
});
// ntfy falso: /<tema>/sse deja la conexión abierta; POST /<tema>-ok guarda la respuesta
const TEMA = "prueba-avisos-0123456789", oyentes = [], acks = [];
const CORS = {"Access-Control-Allow-Origin": "*"};
const ntfy = http.createServer((q, s) => {
  if (q.method === "GET" && q.url === "/" + TEMA + "/sse"){
    s.writeHead(200, {...CORS, "Content-Type": "text/event-stream", "Cache-Control": "no-cache"});
    s.write("event: open\ndata: {\"event\":\"open\"}\n\n"); oyentes.push(s); return;
  }
  if (q.method === "POST" && q.url === "/" + TEMA + "-ok"){ let b = ""; q.on("data", c => b += c); q.on("end", () => { acks.push(b); s.writeHead(200, CORS); s.end("{}"); }); return; }
  s.writeHead(404, CORS); s.end();
});
const escucha = srv => new Promise(ok => srv.listen(0, "127.0.0.1", () => ok(srv.address().port)));
const [PA, PN] = [await escucha(app), await escucha(ntfy)];
const manda = m => oyentes.forEach(s => s.write("data: " + JSON.stringify({event: "message", topic: TEMA, time: Math.floor(Date.now() / 1000), ...m}) + "\n\n"));
const espera = ms => new Promise(r => setTimeout(r, ms));
async function hasta(fn, ms = 8000){ const t0 = Date.now(); while (Date.now() - t0 < ms){ if (await fn()) return true; await espera(100); } return false; }

let fallos = 0;
const caso = (n, ok, extra) => { console.log((ok ? "✓ " : "✗ ") + n + (ok || extra === undefined ? "" : " → " + JSON.stringify(extra))); if (!ok) fallos++; };
let browser;
try { browser = await chromium.launch(); }
catch { browser = await chromium.launch({channel: "chrome"}); }
const ctx = await browser.newContext({viewport: {width: 390, height: 844}});
const page = await ctx.newPage();
const errores = []; page.on("pageerror", e => errores.push(e.message));
await page.addInitScript(() => {
  window.__son = []; const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function(){ window.__son.push({src: String(this.src).slice(0, 5), vol: this.volume}); return play.call(this).catch(() => {}); };
});
const URL0 = "http://localhost:" + PA + "/";

await page.goto(URL0 + "?emu"); await espera(1500);
caso("sin activar no escucha nada", oyentes.length === 0 && await page.evaluate(() => localStorage.getItem("np-avisos")) === null);

await page.goto(URL0 + "?emu#avisos=" + TEMA + "&avisos-srv=" + encodeURIComponent("http://127.0.0.1:" + PN));
caso("el enlace activa los avisos y abre la conexión", await hasta(() => oyentes.length === 1));
caso("el tema queda guardado solo en el aparato y el enlace sale de la barra", await page.evaluate(() => localStorage.getItem("np-avisos")) === TEMA && !page.url().includes("avisos"), page.url());
caso("dice «Avisos activados»", /Avisos activados/.test(await page.textContent("#msg")));

manda({id: "a1", title: "✓✓ Mensaje entregado", message: "Chat de prueba · 10:15"});
caso("el aviso se muestra abajo", await hasta(async () => /Mensaje entregado · Chat de prueba · 10:15/.test(await page.textContent("#msg"))), await page.textContent("#msg"));
const son = await page.evaluate(() => window.__son);
caso("suena el tono (audio propio, a buen volumen)", son.some(x => x.src === "blob:" && x.vol >= .5), son);
const meta = await page.evaluate(() => { const m = navigator.mediaSession.metadata; return m && [m.title, m.artist, m.album]; });
caso("pantalla de bloqueo: el aviso en lugar de la canción", !!meta && meta[0] === "✓✓ Mensaje entregado" && meta[1] === "Chat de prueba · 10:15", meta);
caso("contesta «recibido» con el id", await hasta(() => acks.includes("a1")), acks);

const n0 = (await page.evaluate(() => window.__son)).length;
manda({id: "a1", title: "repetido", message: "x"});
manda({id: "a2", title: "viejo", message: "x", time: Math.floor(Date.now() / 1000) - 600});
await espera(500);
caso("un aviso repetido o viejo no suena ni contesta", (await page.evaluate(() => window.__son)).length === n0 && acks.length === 1, acks);

await page.reload();
caso("al volver a abrir sigue escuchando", await hasta(() => oyentes.length === 2));
await page.goto(URL0 + "?emu#avisos=no"); await espera(800);
caso("«#avisos=no» lo quita", await page.evaluate(() => localStorage.getItem("np-avisos")) === null && /Avisos quitados/.test(await page.textContent("#msg")));
caso("sin errores de la página", errores.length === 0, errores);

await browser.close(); app.close(); ntfy.close(); oyentes.forEach(s => s.destroy());
console.log(fallos ? "✗ " + fallos + " fallos" : "✓ avisos: todo bien");
process.exit(fallos ? 1 : 0);
