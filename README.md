# renueva.com · Página web y panel (CRM)

Página web de **renueva.com** (tecnomecánica en 4 CDA aliados, examen médico para la licencia en 5 centros de reconocimiento y cursos en 3 escuelas de conducción, en Bogotá y la Sabana) y su **panel**:
citas, clientes, cotizaciones, chats de WhatsApp con bot, contenido de la página, usuarios y seguridad. Hecho por CENFIA.

- **Página:** https://cda-auto-mas.vercel.app
- **Panel:** https://cda-auto-mas.vercel.app/admin (accesos en [`docs/ACCESOS.md`](docs/ACCESOS.md))

## Documentación

| Archivo | Para qué |
|---|---|
| [`docs/QUE-SE-HIZO.md`](docs/QUE-SE-HIZO.md) | Todo lo que tiene la página y el panel, cómo funciona la seguridad y el bot, créditos de imágenes y lo pendiente con el cliente. |
| [`docs/ACCESOS.md`](docs/ACCESOS.md) | Usuario y contraseña de prueba y roles. |
| Este README | Cómo abrirlo, probarlo, publicarlo y dónde está cada cosa. |

## Abrirlo en el computador

Necesita [Node.js](https://nodejs.org) 22 o más nuevo.

```
npm install          # solo la primera vez
npm start            # página en http://localhost:7095 y panel en http://localhost:7095/admin
npm run semilla      # vuelve a los datos de ejemplo (borra citas, clientes y cotizaciones locales)
npm test             # 32 pruebas automáticas
```

En Windows también sirve doble clic en `INICIAR.bat`. Los datos del computador quedan en `datos/` (se crea solo).

## Publicarlo (Vercel)

- Proyecto `cda-auto-mas` del equipo `cenfia`. Variables: `SESSION_SECRET` (cifra los datos) y `BLOB_READ_WRITE_TOKEN` (Vercel Blob, donde viven los datos en internet). Opcional: `PANEL_CLAVE`, la clave maestra para abrir la sección Usuarios.
- Con la sesión de Vercel iniciada (`npx vercel login`): `bash publicar.sh`.
- Código: repositorio privado propio **`renueva-web`** en GitHub (rama `main`). Antes vivía en `trabajos-de-cenfia/cda/cda-web`; el historial se conservó.
- Los datos de internet son independientes de los del computador.

## Dónde está cada cosa

```
renueva-web/
├── README.md               ← este archivo
├── docs/                   ← documentación (qué se hizo, accesos)
├── package.json            ← dependencias y comandos (npm start, npm test…)
├── vercel.json             ← rutas y cabeceras de seguridad en Vercel
├── publicar.sh             ← publicar en Vercel
├── INICIAR.bat             ← abrir en Windows con doble clic
├── conector-whatsapp/      ← programa que vincula WhatsApp con código QR (ver su LEEME.md)
├── herramientas/           ← solo-web.mjs: arma la versión de solo la página, sin panel
│
├── src/                    ← SERVIDOR (Node + Express)
│   ├── index.js            ← arranque local (puerto 7095)
│   ├── app.js              ← arma el servidor: cabeceras, CSRF, rutas
│   ├── db.js               ← datos: archivo local o Vercel Blob cifrado
│   ├── semilla.js          ← datos de ejemplo (sedes, precios, preguntas…)
│   ├── auth.js             ← seguridad: sesiones, bloqueos, roles, registro de actividad
│   ├── negocio.js          ← validaciones comunes
│   ├── clientes.js         ← fichas de clientes automáticas
│   ├── bot.js              ← bot de WhatsApp: respuestas, conexión con QR, Meta Cloud API, avisos
│   ├── paginas/            ← admin.html (panel) e ingresar.html: solo se entregan pasando por la revisión de sesión
│   └── rutas/
│       ├── publico.js      ← lo que usa la página: contenido y agendar
│       ├── sesion.js       ← ingresar, salir, desbloquear secciones
│       ├── admin.js        ← contenido de la página (solo admin)
│       ├── crm.js          ← citas, clientes, cotizaciones, usuarios, seguridad
│       └── bot.js          ← conector QR, webhook de Meta, API del bot propio, chats
│
├── public/                 ← NAVEGADOR
│   ├── index.html          ← la página
│   ├── cotizacion.html     ← hoja imprimible de una cotización
│   ├── css/                ← sitio.css (página) y admin.css (panel)
│   ├── js/
│   │   ├── sitio.js        ← arma la página con los datos del panel
│   │   ├── textos-base.js  ← textos, fotos y colores originales que se editan en el panel
│   │   ├── heroe.js        ← portada: carro con vista de radiografía
│   │   ├── efectos.js      ← tema claro/oscuro, menú, animaciones
│   │   ├── idioma.js       ← español / inglés
│   │   ├── rtm.js          ← cálculo de la fecha de la tecnomecánica
│   │   ├── admin.js        ← panel: navegación y pestañas de la página web
│   │   ├── panel-crm.js    ← panel: inicio, citas, clientes, cotizaciones, usuarios, seguridad
│   │   └── admin-bot.js    ← panel: bot de WhatsApp y chats
│   ├── img/                ← logo, foto del carro, logos de pago, fotos/ de las secciones
│   └── vendor/             ← GSAP y Leaflet (sin depender de otros servidores)
│
└── pruebas/                ← pruebas automáticas (npm test)
```
