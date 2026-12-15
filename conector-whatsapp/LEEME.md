# Conector de WhatsApp (renueva.com)

Vincula el WhatsApp del negocio **con código QR**, igual que el bot de CENFIA, y lo conecta con la página:
el bot contesta solo, los chats se ven en el panel (pestaña **Chats**) y desde ahí se responde.

Necesita un computador **que quede encendido** con Node.js instalado (la página en Vercel no puede mantener
abierto un WhatsApp vinculado por sí sola).

## Pasos (una sola vez)

1. **Panel** → *Bot de WhatsApp* → elige **WhatsApp con código QR**, enciende el bot y pulsa **Guardar**.
2. En *Preparar el computador del bot* copia la **dirección de la página** y la **clave del conector**.
3. **Computador:** copia `.env.ejemplo` como `.env` y pega los dos datos.
4. **Computador:** doble clic en `INICIAR-CONECTOR.bat` (la primera vez instala lo necesario; tarda unos minutos).
5. **Panel:** aparece el código QR. **Celular del negocio:** WhatsApp → ⋮ → *Dispositivos vinculados* →
   *Vincular un dispositivo* → escanea el código.
6. El panel muestra **Conectado** con el número. Deja la ventana negra abierta.

## Botones del panel

- **Reconectar:** reinicia la conexión con la misma sesión (si se trabó o dice «desconectado»).
- **Vincular de nuevo:** cierra la sesión y muestra un QR nuevo (si el celular se desvinculó o cambias de celular). Pide la contraseña.

Si el computador se apaga, el panel lo muestra como **Desconectado**; al volver a abrir el conector se conecta solo.
Los mensajes que se respondan mientras tanto se envían cuando vuelva.
