# HeliosApp · Barranquilla No Se Apaga

> **Datos de demostración.** Empresas, equipo y facturas son ficticios. Nada se conecta a Air-e ni a la Cámara de Comercio.

HeliosApp convierte la meta de consumo de la factura en un juego de equipo: retos semanales para empleados y un ranking de empresas por zona de ahorro, para empresas de Barranquilla que quieren evitar el recargo durante El Niño.

Hackathon FCA × EcoFest × Cámara de Comercio de Barranquilla · 24 de octubre de 2026.

## Cómo correrlo

Requiere Node.js 18 o superior. **Sin dependencias**: no hay `npm install`.

```bash
npm start                   # http://localhost:3000 (escucha en 0.0.0.0)
npm run reiniciar           # vuelve a los datos de muestra y arranca
node --test                 # pruebas de logic.js
```

Al arrancar, el servidor imprime la URL para abrirlo desde otros celulares de la misma red (`http://IP-del-portátil:3000`). Si la red bloquea conexiones entre equipos, usa un hotspot o un túnel HTTPS (cloudflared o ngrok) hacia el puerto 3000.

**Reiniciar los datos de muestra:** en la app, entra como administrador (PIN `1234`) → pestaña Admin → «Reiniciar datos de muestra». También: `npm run reiniciar`, o borrar `data/db.json` y arrancar de nuevo.

## Demostración (1 minuto)

1. **Empresas:** registra una empresa con su consumo y meta → ve el % de la meta y la zona → mira el ranking de su tamaño.
2. **Registrarse** con un nombre y el código `SOL-24` → **Retos** → «Marcar cumplido» abre la cámara → nota opcional → la evidencia suma puntos en **Equipo**.
3. **Equipo:** cualquier compañero puede reportar una evidencia; con 2 reportes de personas distintas pasa a revisión y deja de sumar.
4. **Admin** (PIN `1234`): «Agregar nuevo monitor» → «Elegir al azar» (sorteo en el servidor) → Confirmar. Al elegido le aparece «Tú eres el monitor» y la pestaña Monitor para aprobar o rechazar.

## Reglas de negocio

- Zonas (Resolución CREG 101 120 de 2026): `pct = consumo / meta`. Menos de 90 % → **Ahorro** (bono); de 90 % a 110 % → **Zona segura**; más de 110 % → **Recargo**. Las constantes están en `logic.js`.
- Ranking separado por tamaño (pequeña, mediana, grande): mayor ahorro primero; si empatan, más puntos del equipo.
- Evidencia: foto (reducida a 640 px, JPEG 0,6) + hora de captura + nota opcional. El servidor guarda además la hora de recepción.
- Reportes: no se reporta la propia evidencia; un reporte por persona; con 2 reportes (`UMBRAL_REPORTES`) pasa a `en_revision` y no suma.
- Monitor: sorteo con `crypto.randomInt` entre empleados (sin repetir al actual si hay más de uno). Los empleados solo ven «Hay un monitor activo»; el administrador ve el nombre y el historial.

## Arquitectura

| Archivo | Qué hace |
|---|---|
| `public/index.html`, `public/styles.css`, `public/js/main.js` | Interfaz mobile-first sin framework. En pantallas de 768 px o más se ve dentro de un marco de celular. Consulta `GET /api/db` cada 3 s. |
| `public/js/logic.js` | Lógica pura compartida por servidor y navegador: zonas, ranking, reportes, puntos, sorteo y todas las acciones. |
| `servidor/servidor.js` | Solo módulos nativos de Node. Sirve los estáticos de `public/`, `GET /api/db` (con ETag) y `POST /api/accion {tipo, payload}`. Las acciones van en cola y se guardan con escritura atómica (archivo temporal + `rename`). |
| `data/db.json` | Todo el estado: usuarios, equipos, empresas, retos, evidencias, monitor actual, historial y estadísticas. |
| `public/js/seed.js` | Datos de muestra (también los usa el modo sin servidor). |
| `public/assets/brand/` | Logo Helios (versión para fondo oscuro y para fondo claro) y símbolo. |
| `public/assets/muestras/` | Imágenes de muestra de las evidencias (sin rostros). |

**Plan B:** si `/api` no responde, la app pasa a modo demostración con `localStorage` sembrado desde `public/js/seed.js`. En ese modo el monitor no llega a otros celulares.

**Vercel:** `vercel.json` publica solo `public/` como sitio estático (sin funciones). Como allí no existe `/api`, la app abre directamente en modo demostración. El servidor de `servidor/` es para uso local o en red. No dejes en la raíz archivos `app.*`, `server.*` ni `index.js`: Vercel los ejecutaría como servidor Express.

## Qué le falta

- Validación automática de las evidencias (por ejemplo con IA).
- Conexión real a las facturas.
- Base de datos real en lugar de un archivo JSON; las fotos dentro del JSON sirven para la demo, no escalan.
- Autenticación real: el PIN `1234` es de demostración y `GET /api/db` expone todo el estado (incluido quién es el monitor) a cualquiera en la red.
- Visitas técnicas (Línea 3).

**Honestidad:** los puntos miden participación, no kWh ahorrados. La hora del celular se puede manipular; por eso el servidor guarda también la hora de recepción.

## Marca

Helios es el sol: energía que se mide y se cuida en equipo. Paleta: Sol `#EBC925`, Verde hoja `#6A951F` (texto y botones en `#3F5F10` / `#4A6E14` para cumplir 4,5:1), Celeste `#9FD1E0`, Turquesa `#7EC4D6`, Crema `#F1DCB2`, Salvia `#91B472`, Alerta `#C94C43` (solo Recargo y errores). Tipografía Nunito con respaldo `system-ui`.

> El logo de `public/assets/brand/` es provisional, hecho a partir de la descripción. Reemplazar por el archivo del equipo con los mismos nombres. No se verificó si ya existe otro producto llamado HeliosApp.

## Autores

- Jaime — interfaz y marca
- Jorman — servidor y datos
- [Integrante 4] — lógica, pruebas y pitch
- [Datasets] — datos de muestra y README

Licencia [MIT](LICENSE).

## Introducción y fuentes locales

- `public/intro.html` es una página aparte con la introducción animada (7 escenas, ~18 s). La primera vez que se abre `index.html` redirige a la intro; al pulsar «Comenzar» o «Saltar» se guarda `localStorage.heliosIntroVista` y no vuelve a salir. En la pantalla de registro hay un enlace «Ver introducción».
- Para volver a verla al abrir la app: borrar `heliosIntroVista` del almacenamiento del navegador.
- La tipografía Nunito está en `public/assets/fonts` (woff2, licencia OFL): la app no necesita internet.
