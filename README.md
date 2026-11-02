# CDA Auto Más · página web con panel de administración

Página de **CDA Auto Más** (centro de diagnóstico automotor con 9 sedes en Bogotá, Cajicá y Cota):
revisión técnico-mecánica, peritajes, SOAT, certificado de conductores (CRC), pagos en línea y a cuotas
(Sistecrédito y Addi) y recomendación del centro médico más cercano. Todo lo que se ve se cambia desde un panel con usuario y contraseña.

## Dónde está publicada

- Web: https://cda-auto-mas.vercel.app
- Panel: https://cda-auto-mas.vercel.app/admin
- Vercel: equipo `cenfia`, proyecto `cda-auto-mas`, conectado al repo con Root Directory `cda/cda-web` (solo se construye si esta carpeta cambia; producción = rama `main`).
- Datos en Vercel Blob (store `cda-auto-mas-blob`), cifrados con `SESSION_SECRET`. Son independientes de los del computador.
- Publicar a mano desde esta carpeta: quitar el Root Directory del proyecto, correr `npx vercel deploy --prod --scope cenfia` y volver a ponerlo (con el Root Directory puesto la CLI falla con «Root Directory does not exist»).

## Cómo abrirla en el computador

Doble clic en `INICIAR.bat`, o en una terminal dentro de esta carpeta:

```
npm install
npm start          # http://localhost:7095
npm run semilla    # vuelve a los datos de ejemplo (borra las solicitudes)
npm test           # 15 pruebas
```

Panel: http://localhost:7095/admin — usuario y contraseña en `ACCESOS.md`.

## Diseño

- Portada: el naranja de la marca con «AUTO MÁS» gigante; la «O» es la llanta del logo original (quieta, sin 3D).
- Botones arriba: **ES / EN** (idioma) y **sol / luna** (modo claro u oscuro). Ambos se recuerdan en el navegador.
- Animaciones suaves al bajar (GSAP); nada se mueve en bucle salvo la cinta de servicios.
- En el celular, servicios y sedes se deslizan de lado.
- Idioma: `public/js/idioma.js` tiene el diccionario inglés. Si en el panel se escribe un texto nuevo, en inglés sale en español hasta agregarlo ahí.

## Qué tiene la página

| Sección | Qué hace |
|---|---|
| Portada | El nombre en grande sobre el naranja de la marca, frase y botones. |
| ¿Cuándo te toca? | El visitante escribe su placa (sobre una placa amarilla) y la fecha de matrícula: le dice cuándo vence la tecnomecánica, cuánto vale y qué sede le sirve. Si la placa es de moto (ABC12D) cambia solo a «Moto». |
| Lo que hacemos | Tecnomecánica, peritaje, SOAT y CRC con lo que incluye cada uno. |
| Precios | La tarifa de la tecnomecánica por tipo de vehículo. |
| Paga como quieras | Carrusel con pestañas: Pago en línea, Sistecrédito, Addi y en la sede, cada uno con sus pasos y su dibujo. Avanza solo y se puede deslizar. En el panel se activa o apaga cada uno y se editan su texto, pasos y enlace de pago. |
| Sedes | Las 9 sedes con foto, dirección, tipos de vehículo, «Cómo llegar» (Google Maps) y botón para ordenarlas por cercanía con la ubicación del celular. |
| Examen médico cerca | Mapa (OpenStreetMap, sin clave) con los centros médicos numerados por cercanía, las sedes y la ubicación de la persona; lista de los 3 más cercanos con «Cómo llegar». |
| Preguntas frecuentes | Editables. |
| Agenda sin filas | Formulario de cita: queda en el panel con un código; si eligió pago en línea y hay enlace, sale el botón «Pagar ahora». |

## Panel de administración (`/admin`)

Solicitudes (cambiar estado: nueva, confirmada, atendida, cancelada) · Textos y contacto · Servicios y precios ·
Sedes (con subida de foto y ubicación) · Centros médicos · Pagos y SOAT · Preguntas · Cambiar contraseña.

## Pendiente de confirmar con el cliente

- **Precios** de tecnomecánica y peritaje: son de ejemplo.
- **Centros médicos (CRC)**: los que dicen «(ejemplo)» son inventados; hay que poner los aliados reales.
- **Teléfono, WhatsApp, correo y horario**: son de ejemplo.
- **Sede Puente Aranda · Montevideo**: en el Excel tiene la misma dirección que Alcalá (Carrera 46 # 134-55); falta la correcta.
- **Coordenadas** de las sedes: aproximadas a partir de la dirección; conviene corregirlas desde el panel con Google Maps.
- **Enlaces de pago** (Wompi/Bold/Mercado Pago, Addi, Sistecrédito) y enlace de SOAT: vacíos hasta que el cliente los dé.

## Técnico

- Node + Express 5, HTML/CSS/JS sin framework. Letra Archivo (Google Fonts). GSAP y Leaflet servidos desde `public/vendor`.
- Datos: `datos/db.json` en el computador (no se sube a GitHub). En Vercel, con `BLOB_READ_WRITE_TOKEN` y
  `SESSION_SECRET`, se guardan cifrados en Vercel Blob (mismo sistema que barberia-saas).
- Fotos de las sedes: `public/fotos/`, recortadas del Excel `CDA.xlsx` del cliente. Las que se suban desde el panel quedan en los datos.
- Cálculo de la revisión: `public/js/rtm.js` (Decreto 019 de 2012, art. 202: carros particulares a los 5 años, motos y servicio público a los 2, luego cada año).
