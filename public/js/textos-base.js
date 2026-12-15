// Textos, fotos y colores de la página que se editan desde el panel («Textos y fotos» y «Colores»).
// Aquí está el valor original de cada uno: la página lo usa si en el panel no se cambió, y el panel lo muestra como punto de partida.
// En index.html cada texto lleva data-t="clave" y cada foto data-f="clave".

export const SECCIONES = [
  {
    titulo: 'Servicios', ancla: '#servicios', textos: [
      { clave: 'servTitulo', etiqueta: 'Título', texto: 'Tu carro y tu licencia al día, en un solo lugar' },
      { clave: 'servTexto', etiqueta: 'Texto', texto: 'Tecnomecánica en CDA aliados, examen médico en centros de reconocimiento y cursos en escuelas de conducción.', largo: true },
    ],
  },
  {
    titulo: 'Consulta por placa', ancla: '#placa', textos: [
      { clave: 'placaTitulo', etiqueta: 'Título', texto: '¿Cuándo te toca la revisión?' },
      { clave: 'placaTexto', etiqueta: 'Texto', texto: 'Escribe tu placa y la fecha de matrícula. Te decimos cuándo vence, cuánto cuesta y qué CDA te queda mejor.', largo: true },
    ],
  },
  {
    titulo: 'Precios', ancla: '#precios', textos: [
      { clave: 'precioTitulo', etiqueta: 'Título', texto: 'Precio claro, sin sorpresas' },
      { clave: 'precioLista', etiqueta: 'Lo que incluye (uno por línea)', texto: 'Certificado cargado al RUNT el mismo día\nSegunda revisión sin costo si algo no aprueba (15 días)\nPaga en línea, en el CDA o a cuotas', lista: true },
    ],
  },
  {
    titulo: 'Pagos', ancla: '#pagos', textos: [
      { clave: 'pagosTitulo', etiqueta: 'Título', texto: 'Paga como quieras, incluso a cuotas' },
      { clave: 'pagosTexto', etiqueta: 'Texto', texto: 'Sin tarjeta de crédito: con Sistecrédito o Addi solo necesitas tu cédula.', largo: true },
    ],
    fotos: [{ clave: 'pagoCentroFoto', etiqueta: 'Foto de «En el centro»', foto: '/img/fotos/cda-sala.webp' }],
  },
  {
    titulo: 'CDA aliados', ancla: '#sedes', textos: [
      { clave: 'sedesTexto', etiqueta: 'Texto bajo el título', texto: 'Todos atienden motos, carros y pesados. Con tu ubicación te mostramos el más cercano.', largo: true },
    ],
  },
  {
    titulo: 'Examen médico', ancla: '#crc', textos: [
      { clave: 'crcTitulo', etiqueta: 'Título', texto: 'Examen médico para tu licencia' },
      { clave: 'crcTexto', etiqueta: 'Texto', texto: 'El certificado de aptitud física, mental y de coordinación que pide el tránsito para sacar o renovar la licencia se hace en un CRC (Centro de Reconocimiento de Conductores). Estos son nuestros centros aliados: en el mapa ves los más cercanos a ti.', largo: true },
    ],
    fotos: [
      { clave: 'crcFoto1', etiqueta: 'Foto 1', foto: '/img/fotos/crc-foroptero.webp' },
      { clave: 'crcFoto2', etiqueta: 'Foto 2', foto: '/img/fotos/crc-examen.webp' },
    ],
  },
  {
    titulo: 'Escuelas', ancla: '#escuelas', textos: [
      { clave: 'escuelasTitulo', etiqueta: 'Título', texto: 'Escuelas de conducción aliadas' },
      { clave: 'escuelasTexto', etiqueta: 'Texto', texto: 'Saca tu licencia por primera vez o sube de categoría: moto (A2), carro (B1) y servicio público (C1).', largo: true },
    ],
  },
  {
    titulo: 'Tu trámite en 3 pasos', ancla: '#pasos', textos: [
      { clave: 'pasosTitulo', etiqueta: 'Título', texto: 'Tu trámite en 3 pasos' },
      { clave: 'pasosTexto', etiqueta: 'Texto', texto: 'Sin filas y sin vueltas: así de fácil es tener tu carro y tu licencia al día.', largo: true },
      { clave: 'paso1Titulo', etiqueta: 'Paso 1 · título', texto: 'Consulta tu placa' },
      { clave: 'paso1Texto', etiqueta: 'Paso 1 · texto', texto: 'Mira cuándo vence tu revisión y cuánto cuesta, en segundos.' },
      { clave: 'paso2Titulo', etiqueta: 'Paso 2 · título', texto: 'Elige tu centro' },
      { clave: 'paso2Texto', etiqueta: 'Paso 2 · texto', texto: 'El CDA, el centro médico o la escuela que te quede más cerca.' },
      { clave: 'paso3Titulo', etiqueta: 'Paso 3 · título', texto: 'Agenda y llega' },
      { clave: 'paso3Texto', etiqueta: 'Paso 3 · texto', texto: 'Déjanos tus datos y te confirmamos la hora por WhatsApp.' },
      { clave: 'llevarTitulo', etiqueta: 'Cuadro «Qué llevar» · título', texto: 'Qué llevar el día de tu cita' },
      { clave: 'llevarLista', etiqueta: 'Cuadro «Qué llevar» · lista (uno por línea)', texto: 'Licencia de tránsito (tarjeta de propiedad) del vehículo\nSOAT vigente\nDocumento de identidad de quien presenta el vehículo\nPara el examen médico: tu cédula y gafas o lentes si los usas', lista: true },
    ],
    fotos: [
      { clave: 'paso1Foto', etiqueta: 'Foto paso 1', foto: '/img/fotos/soat-bogota.webp' },
      { clave: 'paso2Foto', etiqueta: 'Foto paso 2', foto: '/img/fotos/cda-linea.webp' },
      { clave: 'paso3Foto', etiqueta: 'Foto paso 3', foto: '/img/fotos/crc-examen.webp' },
    ],
  },
  {
    titulo: 'Preguntas frecuentes', ancla: '#preguntas', textos: [
      { clave: 'faqTitulo', etiqueta: 'Título', texto: 'Lo que más nos preguntan' },
      { clave: 'faqTexto', etiqueta: 'Texto', texto: '¿Tienes otra duda? Escríbenos por WhatsApp y te respondemos.' },
    ],
  },
  {
    titulo: 'Agendar', ancla: '#agendar', textos: [
      { clave: 'agendarTitulo', etiqueta: 'Título', texto: 'Agenda y llega sin filas' },
      { clave: 'agendarTexto', etiqueta: 'Texto', texto: 'Déjanos tus datos y te confirmamos la hora por WhatsApp. Si eliges pago en línea, pagas apenas termines.', largo: true },
    ],
  },
  {
    titulo: 'Isla flotante de WhatsApp y pie de página', ancla: '#inicio', textos: [
      { clave: 'islaTitulo', etiqueta: 'Isla · texto grande', texto: '¿Tienes dudas?' },
      { clave: 'islaTexto', etiqueta: 'Isla · texto pequeño', texto: 'Escríbenos por WhatsApp' },
      { clave: 'pieLema', etiqueta: 'Frase del pie de página', texto: 'Tecnomecánica, examen médico y cursos de conducción con aliados en Bogotá y la Sabana.', largo: true },
    ],
  },
];

export const TEXTOS = Object.fromEntries(SECCIONES.flatMap((s) => s.textos.map((x) => [x.clave, x.texto])));
export const LISTAS = new Set(SECCIONES.flatMap((s) => s.textos.filter((x) => x.lista).map((x) => x.clave)));
export const FOTOS = Object.fromEntries(SECCIONES.flatMap((s) => (s.fotos || []).map((x) => [x.clave, x.foto])));

// Colores del logo de renueva.com
export const COLORES = [
  { clave: 'principal', etiqueta: 'Azul principal (botones, enlaces, títulos de color)', valor: '#1267c4' },
  { clave: 'turquesa', etiqueta: 'Turquesa (examen médico, mapa)', valor: '#14a3b5' },
  { clave: 'verde', etiqueta: 'Verde (SOAT, degradado)', valor: '#5fae3f' },
  { clave: 'naranja', etiqueta: 'Naranja (escuelas, detalles)', valor: '#f07a1d' },
];

// Aclara u oscurece un color #rrggbb (cantidad entre -1 y 1).
export function ajustar(hex, cantidad) {
  const n = parseInt(hex.slice(1), 16);
  const canal = (c) => Math.round(cantidad >= 0 ? c + (255 - c) * cantidad : c * (1 + cantidad));
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(canal);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

// Pone los colores elegidos en las variables CSS (las usan la página y el panel).
export function aplicarColores(colores = {}, raiz = document.documentElement) {
  const c = Object.fromEntries(COLORES.map((x) => [x.clave, /^#[0-9a-f]{6}$/i.test(colores[x.clave] || '') ? colores[x.clave] : x.valor]));
  raiz.style.setProperty('--naranja', c.principal);
  raiz.style.setProperty('--naranja-vivo', ajustar(c.principal, 0.15));
  raiz.style.setProperty('--teal', c.turquesa);
  raiz.style.setProperty('--verde', c.verde);
  raiz.style.setProperty('--acento', c.naranja);
  return c;
}
