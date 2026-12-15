# renueva.com: qué se hizo

> **13 de diciembre de 2026: la página pasó de CDA Auto Más a renueva.com.** Logo y colores nuevos (azul, verde, turquesa y naranja del logo),
> y los datos de los tres Excel del cliente: 4 CDA aliados (`CENTROS DIAGNOSTICO AUTOMOTRIZ.xlsx`), 5 centros médicos con su valor sencillo y combo
> (`CENTROS MEDICOS.xlsx`) y 3 escuelas de conducción (`CENTROS DE ENSEÑANZAS.xlsx`). Nueva sección y pestaña del panel **Escuelas**; al agendar,
> el examen médico se pide en un centro médico y el curso en una escuela (con la categoría A2, B1 o C1). La versión de Auto Más quedó guardada en la etiqueta git `cda-auto-mas-v1`.
>
> **15 de diciembre de 2026: todo editable desde el panel.** Pestañas nuevas **Textos y fotos** (títulos, textos, listas y fotos de cada sección, con «Volver al original»)
> y **Colores** (los 4 colores del logo, con vista previa; se aplican a la página y al panel). En **Servicios** ahora se agregan, eliminan y llevan foto; en CDA, escuelas y
> secciones hay botón «Quitar foto». Botón **Ver la página** en el menú del panel y «Ver en la página» en cada pestaña. En la página, el botón redondo de WhatsApp pasó a
> ser una **isla flotante** (aparece al bajar, se esconde en el pie; su texto se cambia en «Textos y fotos»). Los valores originales están en `public/js/textos-base.js`.
>
> **Entrada al panel desde la web.** Botón **Ingresar** arriba a la derecha (en celular, el ícono de persona) → pantalla de ingreso con la marca.
> El servidor ya no entrega el panel (`/admin`) sin una sesión válida: lleva a `/ingresar`. Cada intento fallido tarda un poco más en responder
> (frena a quien pruebe contraseñas). Se mantiene todo lo de seguridad tipo CENFIA: bloqueo de 1 minuto tras 5 intentos, sesión de 8 h que se cierra al cerrar
> el navegador, roles, clave para Usuarios, registro de actividad, cabeceras anti-marco y rechazo de peticiones de otros sitios.
>
> **WhatsApp con código QR, igual que CENFIA.** En *Bot de WhatsApp* la primera opción es **WhatsApp con código QR**: la pantalla
> «Conexión de WhatsApp» muestra la foto con el punto de estado, el QR para escanear, el número conectado y los botones **Reconectar** y
> **Vincular de nuevo** (pide la contraseña); en el menú hay una pastilla «WhatsApp conectado / desconectado». El celular se vincula con el
> **conector** (carpeta `conector-whatsapp/`, ver su `LEEME.md`), que corre en un computador encendido y habla con la página por
> `/api/conector` con su clave. Los chats se responden desde el panel. Al salir del panel la sesión se cierra (20 s) y el bloqueo dura 1 minuto.
> Botones del panel con el degradado del logo, y animaciones cortas al cambiar de pestaña, en avisos y opciones.
> Lo que sigue describe la página; donde dice «sedes» hoy son los CDA aliados.

Página web de **renueva.com** (tecnomecánica en 4 CDA aliados, examen médico para la licencia en 5 centros de reconocimiento y cursos en 3 escuelas de conducción, en Bogotá y la Sabana), con
**panel de administración** para cambiar el contenido sin tocar código. Hecha por CENFIA entre el 1 y el 10 de noviembre de 2026.

- **Web publicada:** https://cda-auto-mas.vercel.app
- **Panel:** https://cda-auto-mas.vercel.app/admin (usuario y contraseña en `docs/ACCESOS.md`; cámbiala en «Mi cuenta»)
- **Código:** repositorio privado propio `renueva-web` (GitHub), rama `main`. En el computador: `C:\Users\felip\renueva-web`. (Antes estuvo en `trabajos-de-cenfia/cda/cda-web`; su historial se conservó.)

---

## 1. La página pública

| Sección | Qué hace |
|---|---|
| **Cabecera** | Logo real de Auto Más, menú (en celular se abre con el botón de tres rayas), botón **ES / EN** para el idioma, botón **sol / luna** para modo claro u oscuro y botón «Agendar». Se esconde al bajar y vuelve al subir. |
| **Portada** | Foto real de un Renault Logan sin fondo. Un carrusel muestra lo que se revisa: frenos, suspensión, llantas, luces, dirección y emisiones. En cada parte la cámara se acerca, la foto se vuelve transparente como una radiografía y aparece dibujado en naranja el componente (disco de freno, resorte, llanta, foco, timón y dirección, tubo de escape). Avanza solo cada 5 s, tiene pestañas, flechas, puntos tocables sobre el carro y se desliza con el dedo. |
| **Cinta naranja** | Servicios y formas de pago desplazándose. |
| **Todo para tu vehículo** | Tecnomecánica, peritaje, SOAT y CRC, con lo que incluye cada uno y el precio desde. |
| **¿Cuándo te toca la revisión?** | La persona escribe su placa sobre una placa amarilla colombiana y la fecha de matrícula. La página calcula cuándo vence la tecnomecánica (carros particulares a los 5 años, motos y servicio público a los 2, luego cada año; Decreto 019 de 2012), cuánto cuesta y qué sede le sirve. Si la placa es de moto (ABC12D) cambia sola a «Moto». |
| **Precio claro** | Tarifa de la tecnomecánica por tipo de vehículo, con lo que incluye. |
| **Paga como quieras** | Carrusel con pestañas: **Pago en línea** (logos oficiales de PSE, Visa y Mastercard), **Sistecrédito** (logo oficial, verde), **Addi** (logo oficial) y **En la sede** (foto real de la sede Calle 63). Cada una con sus 3 pasos y botón. Si el panel tiene un enlace de pago, sale el botón «Pagar ahora». |
| **Nueve sedes cerca de ti** | Las 9 sedes con la foto que mandó el cliente, dirección, vehículos que atiende, «Cómo llegar» (Google Maps) y «Agendar aquí». Filtro por moto / carro / pesado y botón para ordenarlas por cercanía con la ubicación del celular. |
| **Encuentra un CRC cerca de ti** | Mapa con los Centros de Reconocimiento de Conductores (CRC) numerados por cercanía, las sedes y la ubicación de la persona. Lista de los 3 más cercanos; al tocar uno el mapa vuela hasta él. Mapa de OpenStreetMap (modo claro) y Esri gris oscuro (modo oscuro), sin claves de pago. |
| **Tu revisión en 3 pasos** | Consulta tu placa → elige tu sede → agenda y llega. Al lado, **qué llevar el día de la cita** y enlace al RUNT. |
| **Preguntas frecuentes** | Editables desde el panel. |
| **Agenda y llega sin filas** | Formulario de cita: servicio, placa, tipo de vehículo, sede, día, nombre, celular y forma de pago. Queda guardada en el panel con un código; ofrece avisar por WhatsApp y, si hay enlace de pago, pagar. |
| **Pie** | Logo real de Auto Más, teléfono, WhatsApp, correo, enlaces, redes (Instagram, Facebook, TikTok, YouTube), acceso al panel y créditos de la foto. |
| **Botón flotante de WhatsApp** | Abajo a la derecha, en toda la página. |

**Además:**
- **Dos idiomas** (español e inglés) y **dos modos** (claro y oscuro); la página recuerda lo que elija cada persona.
- **Responsive** revisado en 320, 360, 390, 414, 600, 768, 1024, 1440 y 1920 px, sin nada que se salga por los lados. En celular, servicios y sedes van en listas compactas («Qué incluye» desplegable y «Ver las 9 sedes») y los pasos se deslizan de lado.
- **Animaciones** livianas (solo movimiento y opacidad): al bajar los elementos suben desde abajo y al subir bajan desde arriba; títulos palabra por palabra; botones con flecha, brillo e imán; barra naranja de progreso arriba. Se pausan fuera de pantalla y respetan la opción del equipo «reducir movimiento». Medido en Chrome: unos 105 cuadros por segundo al bajar la página.

## 2. El panel (`/admin`)

**Negocio** (administradores y asesores):

| Pestaña | Qué hace |
|---|---|
| **Inicio** | Citas de hoy, mensajes sin leer, cotizaciones abiertas, clientes y próximas citas. Atajos para crear cita, cliente o cotización. |
| **Citas** | Todas las citas (de la página, del bot o creadas en el panel). Filtros por estado y día, búsqueda, día y hora, sede, nota interna y estado. Al confirmar, el bot le escribe al cliente. |
| **Clientes** | Se crean solos con cada cita o chat. Ficha con datos, placas, notas, historial de citas y cotizaciones, chat y botón de WhatsApp. |
| **Cotizaciones** | Editor con los precios del catálogo en un clic, líneas libres, descuento y total. Numeración COT-0001, estados (borrador, enviada, aceptada, rechazada), hoja para imprimir o guardar en PDF y envío por WhatsApp. |
| **Chats** | Conversaciones del WhatsApp oficial: leer, responder, «Atender yo» o devolver al bot. |
| **Mi cuenta** | Cambiar la contraseña (cierra las demás sesiones abiertas). |

**Página web** (solo administradores): Textos y contacto, Servicios y precios, Sedes, CRC cercanos, Pagos y SOAT, Preguntas frecuentes.

**Configuración** (solo administradores):

| Pestaña | Qué hace |
|---|---|
| **Bot de WhatsApp** | Encender o apagar el bot, elegir cómo se conecta, saludo, avisos y mensaje de prueba. |
| **Usuarios** | Crear usuarios administradores o asesores, cambiar rol, activar o desactivar, poner contraseña nueva, cerrar sus sesiones. Pide otra vez la contraseña y queda abierta 10 minutos. |
| **Seguridad** | Protecciones activas, sesiones abiertas (se pueden cerrar) y registro de actividad (quién hizo qué, cuándo y desde qué IP). |

### Seguridad (igual que el panel de CENFIA)

- Sesiones guardadas en el servidor: la cookie solo lleva un código al azar y en los datos queda su huella SHA-256. Se pueden cerrar desde Seguridad o Usuarios.
- La sesión vence tras 8 horas sin uso, al cerrar el navegador (cookie sin fecha) y 20 segundos después de cerrar la pestaña.
- 5 contraseñas equivocadas → bloqueo de 5 minutos por IP y por cuenta.
- Roles: los asesores no pueden cambiar la página, el bot ni los usuarios (el servidor lo impide, no solo el menú).
- Contraseñas con scrypt; datos cifrados (AES-256-GCM) en Vercel Blob; tokens del bot nunca se envían al navegador ni a la página pública.
- Cabeceras de seguridad (CSP, no se puede mostrar dentro de otra página, nosniff, HSTS) y rechazo de peticiones que vienen de otros sitios.
- Registro de actividad de ingresos, intentos fallidos, bloqueos y cada cambio.
- Opcional: la variable `PANEL_CLAVE` en Vercel pasa a ser la clave maestra que pide la sección Usuarios.

### Bot de WhatsApp: dos formas de conectarlo

1. **WhatsApp oficial (Meta Cloud API).** Meta envía cada mensaje a `/api/whatsapp/webhook` y la página contesta sola con un menú: precios, sedes, cuándo te toca la revisión (calcula la fecha si el cliente escribe la placa y la fecha de matrícula), agendar, CRC, pagos, horario y hablar con un asesor. Si el cliente pide un asesor, el bot deja de contestar y avisa al número del negocio; desde el panel se responde. Cuando entra una cita nueva avisa al negocio, y al marcar una cita como «confirmada» le escribe al cliente. Funciona en Vercel, sin servidor encendido. Hace falta una app en developers.facebook.com con el producto WhatsApp: los pasos están en el panel. Meta solo deja escribir primero a alguien con una **plantilla aprobada** (fuera de las 24 horas desde su último mensaje); su nombre se pone en el panel.
2. **Mi propio bot** (por ejemplo el bot de CENFIA). La página envía a la URL del bot cada cita nueva o cambio de estado (`POST` firmado con `X-CDA-Firma`), y el bot puede leer los datos en `GET /api/bot/info` y agendar en `POST /api/bot/solicitudes` con la clave compartida (`Authorization: Bearer …`).

Los tokens y claves del bot se guardan cifrados y nunca se envían completos al navegador ni a la página pública.

## 3. Cómo está hecho

- **Servidor:** Node.js + Express 5 (`src/`). Sesión con cookie firmada, contraseñas con scrypt, límite de intentos de inicio de sesión.
- **Datos:** en el computador, `datos/db.json` (no se sube a GitHub). En Vercel, cifrados (AES-256-GCM) en Vercel Blob. Los datos del computador y los de internet son independientes.
- **Página:** HTML, CSS y JavaScript sin framework (`public/`). Letra Archivo. Leaflet para el mapa y GSAP solo para el imán de los botones y la inclinación de tarjetas (en `public/vendor/`).
- **Pruebas:** `npm test` (25 pruebas: cálculo de la revisión, citas, panel, sedes, fotos, contraseña, bot de WhatsApp, seguridad, roles, clientes y cotizaciones).
- **Archivos principales:**
  - `public/index.html`, `public/css/sitio.css`: la página.
  - `public/js/sitio.js`: arma cada sección con los datos del panel; carrusel de pagos; mapa; agenda.
  - `public/js/heroe.js`: carrusel del carro con la vista de radiografía.
  - `public/js/efectos.js`: tema, menú, botones, apariciones al hacer scroll.
  - `public/js/idioma.js`: diccionario inglés.
  - `public/js/rtm.js`: cálculo de la fecha de la tecnomecánica y distancias.
  - `src/paginas/admin.html`, `public/js/admin.js`, `public/css/admin.css`: el panel; `public/js/admin-bot.js`: su pestaña del bot.
  - `src/bot.js` y `src/rutas/bot.js`: el bot de WhatsApp (respuestas, webhook de Meta, API para bot propio).
  - `src/auth.js` y `src/rutas/sesion.js`: seguridad y sesiones. `src/rutas/crm.js` y `src/clientes.js`: citas, clientes, cotizaciones, usuarios y actividad.
  - `public/js/panel-crm.js`: pestañas Inicio, Citas, Clientes, Cotizaciones, Usuarios y Seguridad. `public/cotizacion.html`: hoja imprimible.
  - `src/rutas/`: rutas públicas, de sesión y del panel. `src/semilla.js`: datos iniciales.

### Cómo abrirla y publicarla

```
npm install
npm start            # http://localhost:7095  (o doble clic en INICIAR.bat)
npm run semilla      # vuelve a los datos de ejemplo
npm test             # pruebas
bash publicar.sh     # publica en Vercel (pide la sesión de Vercel iniciada)
```

## 4. Imágenes y créditos

- **Logo de renueva.com:** imagen que mandó el cliente (fondo quitado y versión en blanco para el modo oscuro, hechas por CENFIA).
- **Fotos de referencia** (public/img/fotos, 13-dic-2026): los Excel no traen fotos, así que se usaron fotos de uso libre de Wikimedia Commons y Flickr (revisión técnica, examen de visión, clases de conducción y calles de Bogotá), con crédito en el pie de la página: Roman Zázvorka, Jorgebarrios, AJH1975, Tal Glick, Issa not y Felipe Restrepo Acosta (CC BY-SA), y Tony Webster, Eric, robertpaulyoung y Reg Natarajan (CC BY 2.0). No son fotos de los aliados: cuando el cliente mande las reales se cambian desde el panel (CDA y escuelas).
- La página abre en **modo claro**; el visitante puede pasar a oscuro con el botón de la luna.
- **Foto del carro:** «2020 Renault Logan Intens (Colombia) side view», de Autosdeprimera, licencia CC BY 3.0, Wikimedia Commons; fondo recortado por CENFIA. El crédito está en el pie de la página.
- **Logos de pago:** PSE (pse.com.co), Visa y Mastercard (Wikimedia Commons), Addi (co.addi.com), Sistecrédito (su app oficial). Son marcas de sus dueños.
- **Mapas:** © OpenStreetMap y © Esri (atribución en el mapa).

## 5. Pendiente de confirmar con el cliente

- **Guiar Salud:** en el Excel el combo ($130.000) vale menos que el sencillo ($150.000); confirmar si está al revés.
- **Qué incluye el «combo»** del examen médico, para explicarlo en la página.
- **Precios de las escuelas** (el Excel no los trae) y teléfono de cada escuela.
- **Correo, horario y redes** (el teléfono y WhatsApp son 316 832 6535, del Excel).
- **Fotos** de los CDA y las escuelas (opcional).
- **Ubicación exacta** de cada lugar en el mapa (hoy es aproximada; se corrige en el panel).
- **Enlaces de pago** (pasarela, Addi, Sistecrédito) y enlace del SOAT.
- **Contraseña del panel:** cambiarla antes de entregarlo.
- **Bot de WhatsApp:** crear la app en Meta y un número de WhatsApp Business para el negocio (o decidir conectar el bot de CENFIA).
