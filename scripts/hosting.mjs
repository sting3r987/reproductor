// Se corre antes de «firebase deploy --only hosting»: arma .hosting/ solo con los archivos de la app y escribe sitio.json.
// listo=true (github.io ya manda el iPhone para acá) solo si la clave de YouTube acepta esta dirección.
import { rmSync, mkdirSync, cpSync, writeFileSync, readFileSync } from "node:fs";
const root = new URL("../", import.meta.url), out = new URL(".hosting/", root);
rmSync(out, {recursive: true, force: true}); mkdirSync(out);
for (const f of ["index.html", "config.js", "lib.js", "player.html", "sw.js", "manifest.webmanifest", "icons"]) cpSync(new URL(f, root), new URL(f, out), {recursive: true});
const cfg = readFileSync(new URL("config.js", root), "utf8");
const authDomain = /authDomain:\s*"([^"]+)"/.exec(cfg)[1], key = /youtubeKey:\s*"([^"]*)"/.exec(cfg)?.[1];
let listo = !key;
if (key){
  const r = await fetch("https://www.googleapis.com/youtube/v3/videos?part=id&id=dQw4w9WgXcQ&key=" + key, {headers: {Referer: "https://" + authDomain + "/"}});
  listo = r.ok;
  if (!listo) console.warn("\nAVISO: la clave de YouTube no acepta https://" + authDomain + "/ (" + r.status + ").\nAgrega https://" + authDomain + "/* a sus sitios web en Google Cloud > Credenciales y vuelve a publicar.\nMientras tanto github.io NO manda a nadie a la dirección nueva.\n");
}
writeFileSync(new URL("sitio.json", out), JSON.stringify({listo}));
console.log("hosting listo en .hosting/ · listo=" + listo);
