# Reproductor

Nuestras playlists con YouTube, para dos cuentas: <https://sting3r987.github.io/reproductor/>

Es una sola página (`index.html`) en GitHub Pages. Los datos (catálogo, playlists, historial) viven en Firebase (Firestore) y se entra con Google. Lo que uno guarda, el otro lo ve al instante.

## Archivos

| Archivo | Qué es |
|---|---|
| `index.html` | La app: pantalla, estilos y lógica |
| `lib.js` | Funciones puras (búsquedas, filtros, cambios de listas). Las usa la app y las prueban los tests |
| `sw.js` | Modo sin conexión: guarda la app para que abra sin señal |
| `manifest.webmanifest`, `icons/` | Para instalarla como app en el celular |
| `config.js` | Configuración pública de Firebase y clave de YouTube (restringida al dominio) |
| `firestore.rules` | Quién puede leer y escribir. **Se publican a mano** en la consola de Firebase |
| `player.html` | Reproductor anterior, sin cuenta: recibe la lista en el enlace (`#d=…`) y no guarda nada |
| `tests/` | Pruebas (ver «Desarrollo») |

## Instalar como app

En Android (Chrome o Brave): menú ⋮ → **Instalar app** o **Agregar a pantalla de inicio**. En iPhone (Safari): Compartir → **Agregar a inicio**. Abre a pantalla completa, sin barra de direcciones.

## Sin conexión

- La app abre sin señal con lo último que vio (la guarda `sw.js`; los datos, la caché de Firestore).
- Lo que cambies sin señal queda en cola, aunque cierres la app, y se sube solo al volver. Abajo aparece un aviso mientras no hay conexión.
- Sin señal solo suenan los **archivos de audio** guardados en el teléfono (YouTube necesita internet).

## Guardado sin pisarse

Cada cambio (agregar, quitar, mover, renombrar, cambiar video) se vuelve a aplicar sobre lo último que hay en el servidor (transacción de Firestore). Si los dos editan casi a la vez, quedan los dos cambios.

## Copias de seguridad

- **Automática**: una vez al día, la primera vez que alguno abre la app con conexión, se guarda una copia del catálogo y las playlists en `copias/<fecha>`, más el historial de escuchadas de cada cuenta. Quedan las últimas 14.
- **Restaurar**: menú de la cuenta → **Restaurar…** (o abrir con `?restaurar`). Antes de restaurar se guarda cómo estaba todo en `copias/antes-de-restaurar`. Las playlists creadas después de la copia se conservan.
- **Manual**: menú de la cuenta → **Descargar copia** (archivo .json con catálogo, playlists e historial). Se carga con `?restaurar`.

## Acceso

Entran las cuentas de Google de la lista `config/acceso` (campo `emails`) en Firestore. La lista no está en `firestore.rules` porque el repositorio es público.

Cada cuenta que ya tiene acceso se anota sola en esa lista al abrir la app. Para cambiar a las reglas nuevas:

1. Que las dos cuentas abran la app una vez con la versión nueva.
2. En la consola de Firebase → Firestore → Datos, revisar que `config/acceso` tenga los dos correos en `emails`.
3. Firestore → Reglas: pegar el contenido de `firestore.rules` y **Publicar**.

Para dar acceso a otra cuenta: agregar su correo (en minúsculas) a `emails` en `config/acceso`.

## Avisos en este aparato

Un enlace `#avisos=<tema>` deja ese aparato escuchando en vivo un tema de [ntfy](https://ntfy.sh). El tema se guarda solo en ese aparato (no en la cuenta ni en Firestore); `#avisos=no` lo quita. Cada aviso que llega suena con un tono corto sobre la música, se muestra abajo y, unos segundos, en la pantalla de bloqueo en lugar de la canción; después la app contesta «recibido» en `<tema>-ok`. Llega al momento mientras la app está sonando (así sigue viva en segundo plano). Prueba: `node tests/avisos.mjs`.

## Con la pantalla bloqueada

YouTube pausa sus videos al bloquear la pantalla o cambiar de app. En la pestaña **Archivos** se agregan archivos de audio (MP3, M4A…) que quedan guardados solo en ese dispositivo. Esas canciones suenan como en Spotify: en segundo plano, con la pantalla bloqueada y con ⏮ ⏯ ⏭ en la pantalla de bloqueo. Si el nombre del archivo trae artista y título ("Artista - Canción.mp3"), se une sola a esa canción de la lista. Con la pantalla bloqueada, el reproductor salta a la siguiente canción que tenga archivo.

## Videos que YouTube no deja poner aquí (error 100/101/150)

Si una canción no tiene otra versión guardada que sirva: 1) si tiene enlace de SoundCloud guardado, suena desde ahí (sin gastar cuota); 2) si no, se busca otra subida que sí se deje insertar (`videoEmbeddable` y `videoSyndicated`, título que contenga el de la canción y duración parecida) y se prueba al momento, hasta 3 copias; la que suene queda guardada como el video de la canción; 3) si nada sirve, sigue la próxima con un aviso y la canción queda en la pestaña **Bloqueadas**.

**Sonda**: YouTube marca como «insertables» copias que luego bloquea aquí por los derechos de la canción (error 150). Antes de usar una copia, un tercer reproductor escondido y sin sonido la *carga* sin reproducirla: si está bloqueada, YouTube avisa en unas décimas de segundo y se descarta sin gastar un intento ni sonar. Así se revisan todas las candidatas de cada búsqueda (50 resultados) y no solo 3.

Consultas, en orden y solo si hacen falta: «artista título»; el título sin paréntesis con los invitados (`(feat. X & Y)` o los demás artistas), porque muchas subidas no nombran al primer artista; «… audio»; «… letra».

Cada búsqueda cuesta 100 unidades de cuota de la YouTube Data API (más 1 de los detalles). Lo buscado por cada canción se recuerda 7 días en el dispositivo (`np-auto2`): una canción que ya gastó sus búsquedas no vuelve a buscar cada vez que se abre la app (máximo 404 unidades por canción por semana).

En **Bloqueadas**, el botón **Buscar copias que sí suenen (todas)** hace esa búsqueda para las pendientes (hasta 15 por toque y 2 consultas por canción; lo ya buscado en los últimos 7 días no se repite) y guarda la primera copia que la sonda ve cargar bien.

## Bloqueadas

La pestaña **Bloqueadas** junta las canciones que llegaron al último paso (YouTube no deja ponerlas aquí y no hubo otra copia). La lista es de los dos y vive en el catálogo (`catalog/main`, campo `sinrep`: clave, título, artista, fecha y código de error de YouTube), se guarda sin pisarse como el resto y va en las copias diarias. Por cada canción:

- **Buscar**: abre una búsqueda web del título y el artista en otra pestaña (la app no descarga nada).
- **Poner archivo**: eliges un archivo de audio del aparato (MP3, M4A, AAC, OGG, WAV, OPUS o WEBM). Se guarda solo en ese aparato y ese navegador (IndexedDB `np-audio`, unido a la canción por su clave; nada sube a Firebase). Desde ese momento la canción suena desde el archivo en cualquier playlist, con los controles de siempre y la pantalla de bloqueo, y arriba dice «Desde tu archivo». También se pone, cambia o quita desde ⋯ en cualquier canción.
- **Pegar SoundCloud**: el mismo campo de ⋯ › Pegar enlace; con el enlace guardado sale de la lista para los dos.

Con archivo en un aparato deja de contar en ese aparato, pero sigue en la lista para el otro (que no tiene el archivo); en «Ver juntos» la otra persona tampoco lo tiene. Quitar el archivo la devuelve a la lista; si otro video llega a sonar, sale sola. Si el aparato no tiene espacio, la app lo avisa y no guarda nada.

## SoundCloud

Suena con el reproductor oficial de SoundCloud (Widget API). Buscar en SoundCloud pide un `client_id` y SoundCloud no da nuevos, así que no se busca allí: se pega el enlace de una canción en el buscador (sale como resultado; ＋ la guarda en una playlist) o en ⋯ › Pegar enlace de una canción, que lo deja guardado para ella (campo `sc`).

## 👥 Ver juntos

Comparte un enlace (`?juntos=<id>`); lo que suena en un teléfono suena en el otro al mismo tiempo. Viajan hasta 300 canciones de la cola (las que siguen, en el orden en que van a sonar). Las sesiones vencidas de cada cuenta se borran solas una vez al día.

## Repetir canciÃ³n

BotÃ³n âŸ² con un 1 en la fila de abajo del reproductor (junto a Volumen): al terminar la canciÃ³n vuelve a empezar la misma, en YouTube, archivo o SoundCloud. Se recuerda en el aparato (`np-repeat`). Apagado, la cola ya da la vuelta sola al llegar al final. Con repetir encendido no hay fundido cruzado con la siguiente. No cuenta escuchas de mÃ¡s (no recarga la canciÃ³n). En Â«Ver juntosÂ» estÃ¡ apagado (no debe repetir en un solo telÃ©fono).

## Reproducir despuÃ©s

En â‹¯ de cualquier canciÃ³n (pestaÃ±a Todas): **â–¶ Reproducir despuÃ©s** la pone justo detrÃ¡s de la que suena, estÃ© o no en la cola (si no estaba, se agrega al final y se sube). Aviso Â«Suena despuÃ©s: Â«tÃ­tuloÂ»Â». Sin nada sonando, la reproduce. No cambia con Â«No repetir lo ya escuchadoÂ» (`fixNext` respeta la que se puso a mano). En Â«Ver juntosÂ» no se cambia la cola. La inserciÃ³n es `queueNext` en `lib.js`.

## Seguir con parecidas (radio)

Una canción sola en la cola —un resultado de la búsqueda de YouTube, un enlace pegado o una que quedó sola en su lista— ya no vuelve a sonar al terminar ni sigue con otra subida del mismo tema. Al tocar un resultado de la búsqueda la cola es solo esa canción (antes eran los demás resultados, casi siempre el mismo tema), y la app le pide a YouTube su «Mix» (lista `RD<video>`: mismo cantante y género). No gasta búsquedas: el reproductor escondido carga la lista sin sonar y entrega los videos; sus datos cuestan 1 unidad de cuota. De ahí quedan hasta 25: fuera las otras versiones del mismo tema (`sameTema`), lo que no es la canción de estudio (en vivo, covers, presentaciones, «making of»: `RADIO_SKIP`), lo que no se deja insertar y **lo que tiene menos de 5 millones de vistas** (`POP_MIN`). Si quedan menos de 8 con muchas vistas, se pasa a otro cantante parecido que sí las tenga: se pide también la lista de la parecida más vista (1 unidad más). Lo que ya está en tu música entra con su ficha de allí, tenga las vistas que tenga. Si YouTube no da nada (sin señal, sin clave), sigue con tu música: primero lo del mismo artista. Las que trae la radio se guardan en Todas solo si de verdad las escuchas (30 s o la mitad). No se usa en «Ver juntos» ni al comparar versiones; «Repetir canción» sigue mandando. Prueba con YouTube de verdad: `npx firebase emulators:exec --only firestore,auth --project demo-np "node tests/radio.real.mjs"` (~210 unidades de cuota).

## Lo nuestro, vistas y Estrenos

Arriba en **Playlists** hay dos listas que se arman solas (no son playlists guardadas: no se renombran, borran ni reordenan; sí se reproducen, se agregan a otra playlist y se retoman al volver a abrir).

**⭐ Lo nuestro**: lo que más han escuchado los dos, venga de donde venga (playlists, búsquedas de YouTube, radio, estrenos). Cada cuenta guarda sus números en `escuchas/<uid>`: `c` veces que la canción sonó de verdad (30 s o la mitad, lo mismo que «ya escuchada») y `s` veces que la saltaste tocando Siguiente (botón, pantalla bloqueada, casco o teclado) entre los 3 y los 30 s. La lista suma las dos cuentas, junta las copias de la misma canción y ordena por veces que sonó menos la mitad de las saltadas (hasta 100). La primera vez cada cuenta arranca con lo ya escuchado de 60 días (1 vez cada una). Con más de 2500 canciones se borran las de una sola vez que ya no están en lo escuchado de 60 días.

**Vistas**: cada canción muestra sus vistas de YouTube (👁; al pasar el dedo o el ratón, también los «me gusta») y en el orden hay «Más vistas». Se piden solo para lo que se ve en pantalla, 50 por unidad de cuota, y se guardan una semana en el aparato (`np-pop`). La búsqueda de YouTube, la radio y los estrenos las dejan de paso sin gastar más.

**🔥 Estrenos**: temas publicados hace 60 días o menos con 300 mil vistas o más y 30 mil o más por día (`freshList`), primero los de más vistas por día. Salen de lo más visto de música hoy en **Panamá, Venezuela y Colombia** (`chart=mostPopular`, 1 unidad por país, una vez al día por aparato: `np-trend`) y del Mix de YouTube de las 2 últimas canciones que sonaron (1 unidad cada uno). **Del género** deja los que encajan con los géneros que YouTube le pone a lo que sonó en las últimas 2 horas en ese aparato (si no sonó nada, con lo más escuchado de Lo nuestro): si casi todo lo reciente es urbano, un estreno sin «Urbano» no entra (`genreFit`); los del Mix siempre entran. **Todos** los muestra sin filtrar. Suenan como los de la radio: si YouTube bloquea uno, sigue el próximo sin gastar cuota, y quedan en Todas solo si de verdad los escuchas. Los géneros de YouTube son gruesos (Urbano, Latina, Pop, Electrónica, Reggae, Cristiana…): distinguen reguetón de vallenato o salsa, pero no reguetón de dembow. Todo junto gasta unas 10 unidades al día.

Prueba con YouTube de verdad: `npx firebase emulators:exec --only firestore,auth --project demo-np "node tests/descubrir.real.mjs"` (~7 unidades).

## Dormir (temporizador)

En el menÃº de la cuenta (el avatar) â€º **Dormir**: 15, 30, 60 min, Â«Al terminar esta canciÃ³nÂ» y Â«ApagarÂ». Guarda la hora de fin y la mira cada 2 s y al terminar cada canciÃ³n (no usa un `setTimeout` largo, que se frena con la pantalla bloqueada). Al vencer baja el volumen (~2,5 s) y pausa, sin reintentos que la reanuden, y avisa Â«Temporizador: pausadoÂ». Con Â«Al terminar esta canciÃ³nÂ» no hay fundido cruzado y la siguiente queda cargada sin sonar. Mientras estÃ¡ activo el avatar muestra los minutos que faltan (ðŸ’¤ si es por canciÃ³n). Es por aparato: no se sincroniza en Â«Ver juntosÂ». La decisiÃ³n es `sleepDue` en `lib.js`.

## Favoritos

En â‹¯ de cada canciÃ³n (pestaÃ±a Todas): **â™¡ Agregar a Favoritos** / **â™¥ Quitar de Favoritos**. Favoritos es una playlist normal llamada Â«FavoritosÂ»: se crea sola la primera vez (si ya hay una con ese nombre, sin importar mayÃºsculas ni tildes, usa esa), asÃ­ que se ordena, se le quita, se usa en Ver juntos y va en las copias como cualquier otra. No cambia el esquema de Firestore ni las reglas.

Pendiente: Â«lo mÃ¡s escuchadoÂ» (contar escuchas) cambiarÃ­a el esquema del historial y no se hizo; tampoco hay corazÃ³n en la fila de la canciÃ³n que suena ni â‹¯ en las filas de una playlist abierta.

## Atajos de teclado (computadora)

No actúan con el cursor en un campo de texto, ni con una hoja o diálogo abierto.

| Tecla | Hace |
|---|---|
| Espacio | Reproducir / pausar |
| ← / → | Anterior / siguiente |
| m | Silenciar / quitar silencio |
| ↑ / ↓ | Volumen ±5 (solo con una canción cargada; si no, la página se desplaza) |
| j / l, o Mayús+← / Mayús+→ | Retroceder / adelantar 10 s |
| / | Ir al buscador |
| r | Repetir canción |
| ? | Mostrar esta lista en un aviso |

## Modo Automático y salir de la app

Si YouTube pausa justo al cambiar de app, el reproductor insiste unos 30 s; si no lo logra, sigue solo al volver (hasta 10 min después). No reanuda lo que pausaste tú, el temporizador, la otra persona en «Ver juntos» ni una pausa por perder el audio. En modo Automático no se cambia de video con la app oculta: la versión de audio empieza en la canción siguiente. YouTube puede seguir sin dejar sonar en segundo plano; para eso están los archivos de la pestaña **Archivos**.

## Entrar desde iPhone

Se entra mejor desde Safari. En Brave la página avisa: apagar los escudos para el sitio o abrir en Safari (la app está en github.io y el acceso de Google vive en firebaseapp.com; un navegador que separa esos dos puede dejar la ventana sin respuesta). Si el enlace se abre dentro de otra app, la pantalla de entrada ofrece **Copiar enlace**. Si la ventana de Google no responde, el botón se libera solo y muestra los pasos, con un código y el entorno para mandar captura. En github.io no se usa `signInWithRedirect` (el navegador bloquea ese flujo entre dominios).

**Copia en la dirección del acceso** (`https://playlist-4ffa7.firebaseapp.com`): ahí el iPhone entra yendo a Google en la misma pestaña. Publicar: agregar `https://playlist-4ffa7.firebaseapp.com/*` a los sitios web de la clave de YouTube (Google Cloud › Credenciales), `npx firebase login` una vez y `npx firebase deploy --only hosting --project playlist-4ffa7`. github.io manda a un iPhone sin sesión para allá solo si `sitio.json` dice `listo` (lo escribe `scripts/hosting.mjs`). Cada cambio de la app se publica en los dos lados.

## Opciones en la dirección

| Agregar a la dirección | Para qué |
|---|---|
| `?debug` | Muestra el registro de lo que pasa (útil con la pantalla bloqueada, el Bluetooth o YouTube) |
| `?restaurar` | Restaurar una copia (automática o archivo descargado) |
| `?importar-audio` | Cargar versiones solo audio desde `audio_import.json` |
| `?juntos=<id>` | Entrar a una sesión de Ver juntos |

## Desarrollo

```bash
npm run check   # sintaxis de los scripts y que lo importado de lib.js exista (no instala nada)
npm test        # pruebas de lib.js (no instala nada)
npm install && npx playwright install chromium
npm run e2e     # prueba completa con los emuladores de Firebase (necesita Java 21)
```

La prueba completa abre la app en `localhost` con `?emu`: usa los emuladores con un proyecto de prueba y nunca los datos reales. Prueba dos cuentas editando a la vez, la copia diaria y su limpieza, restaurar, las reglas nuevas, borrar sesiones vencidas de Ver juntos, el modo sin conexión y Bloqueadas (anotar una canción bloqueada, ponerle un archivo de audio y que suene desde él, quitarlo, ⋯ › Poner archivo, SoundCloud). Sin el Chromium de Playwright usa el Chrome o Edge instalado (o `CHROMIUM=/ruta`); con `SHOTS=<carpeta>` guarda capturas de Bloqueadas a 390, 1400 y 320 px. En Windows el emulador de Firestore puede quedar abierto al terminar (puerto 8080): ciérralo antes de volver a correrla.

GitHub Actions corre todo en cada cambio (`.github/workflows/pruebas.yml`). Si se cambia la versión de `lib.js` (`?v=`) o de Firebase en `index.html`, hay que cambiarla también en `sw.js` (`npm run check` lo avisa).
