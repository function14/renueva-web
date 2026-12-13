// Datos iniciales de renueva.com. Todo lo de aquí se puede cambiar desde el panel (/admin).
// CDA, centros médicos (CRC) y escuelas de conducción vienen de los Excel del cliente (CENTROS DIAGNOSTICO AUTOMOTRIZ,
// CENTROS MEDICOS y CENTROS DE ENSEÑANZAS). Las coordenadas son APROXIMADAS (calculadas con la dirección):
// se corrigen desde el panel pegando las de Google Maps.
import { hashClave } from './auth.js';

// Cambia este número cuando la semilla cambie de forma que los datos guardados deban rehacerse (ver db.js).
export const VERSION_DATOS = 3;

const id = (() => { let n = 0; return (p) => `${p}${(++n).toString(36).padStart(3, '0')}`; })();
const TODAS = ['moto', 'liviano', 'pesado'];

export function crearSemilla() {
  return {
    version: VERSION_DATOS,
    config: {
      nombre: 'renueva.com',
      heroTitulo: 'Renueva tu tecnomecánica y tu licencia sin filas',
      heroTexto: 'Tecnomecánica en CDA aliados, examen médico para la licencia y cursos de conducción en Bogotá y la Sabana. Agenda en línea y paga como quieras.',
      region: 'Bogotá y la Sabana',
      telefono: '316 832 6535',
      whatsapp: '573168326535',
      correo: '',
      horario: 'Lunes a sábado. El horario de cada centro se confirma al agendar.',
      instagram: '', facebook: '', tiktok: '', youtube: '',
      pagos: {
        enLinea: { activo: true, nombre: 'Pago en línea', texto: 'Tarjeta débito, crédito o PSE desde tu celular, antes de llegar al centro.', enlace: '',
          pasos: ['Agenda tu servicio en esta página', 'Elige «Pago en línea» y paga con tarjeta o PSE', 'Llega al centro con tu código: ya quedó pago'] },
        sistecredito: { activo: true, nombre: 'Sistecrédito', texto: 'Divide el pago en cuotas con tu cédula, sin tarjeta de crédito. Se aprueba en minutos.', enlace: '',
          pasos: ['Elige Sistecrédito al agendar', 'Te validan solo con tu cédula, en minutos', 'Pagas en cuotas, sin tarjeta de crédito'] },
        addi: { activo: true, nombre: 'Addi', texto: 'Paga en cuotas con Addi: te registras con tu cédula y WhatsApp y apruebas al instante.', enlace: '',
          pasos: ['Elige Addi al momento de pagar', 'Regístrate con tu cédula y tu WhatsApp', 'Te aprueban al instante y pagas a cuotas'] },
        enSede: { activo: true, nombre: 'En el centro', texto: 'Efectivo, tarjeta o transferencia el día de tu cita, en el CDA, CRC o escuela.', enlace: '',
          pasos: ['Llega al centro con tus documentos', 'Paga en efectivo, tarjeta o transferencia', 'Sales con tu trámite cargado al RUNT'] },
      },
      soat: {
        texto: 'Compra o renueva el SOAT de tu carro o moto y deja todo al día antes de la revisión.',
        enlace: '',
      },
    },

    servicios: [
      {
        id: 'tecnomecanica', nombre: 'Revisión técnico-mecánica', corto: 'Tecnomecánica', visible: true, orden: 1,
        resumen: 'La revisión obligatoria de gases y estado mecánico en nuestros CDA aliados, cargada al RUNT el mismo día.',
        incluye: ['Frenos y suspensión', 'Luces y direccionales', 'Llantas y rines', 'Emisión de gases', 'Dirección y alineación', 'Certificado en el RUNT'],
        precios: [
          { categoria: 'moto', etiqueta: 'Moto', valor: 233890 },
          { categoria: 'liviano', etiqueta: 'Liviano (carro)', valor: 340090 },
          { categoria: 'pesado', etiqueta: 'Pesado', valor: 513090 },
        ],
      },
      {
        id: 'crc', nombre: 'Examen médico para la licencia (CRC)', corto: 'Examen médico', visible: true, orden: 2,
        resumen: 'El certificado de aptitud física y mental para sacar o renovar la licencia, en centros médicos aliados.',
        incluye: ['Visión y audición', 'Coordinación motriz', 'Evaluación psicológica', 'Examen médico general', 'Certificado al RUNT'],
        precios: [
          { categoria: 'sencillo', etiqueta: 'Sencillo', valor: 140000 },
          { categoria: 'combo', etiqueta: 'Combo', valor: 190000 },
        ],
      },
      {
        id: 'curso', nombre: 'Curso de conducción', corto: 'Curso de conducción', visible: true, orden: 3,
        resumen: 'Aprende o sube de categoría en escuelas de conducción aliadas: moto (A2), carro (B1) y servicio público (C1).',
        incluye: ['A2: motocicletas', 'B1: carros y camionetas', 'C1: servicio público', 'Clases teóricas y prácticas', 'Certificado al RUNT'],
        precios: [],
      },
      {
        id: 'soat', nombre: 'SOAT', corto: 'SOAT', visible: true, orden: 4,
        resumen: 'El seguro obligatorio para tu carro o moto. El valor lo fija la ley según el vehículo.',
        incluye: ['Carros y camionetas', 'Motos de todo cilindraje', 'Taxis y servicio público', 'Póliza digital al instante'],
        precios: [],
      },
    ],

    // CDA aliados (Excel «CENTROS DIAGNOSTICO AUTOMOTRIZ»). Todos atienden motos, livianos y pesados.
    sedes: [
      { id: id('s'), nombre: 'CDA Inteco', zona: 'Fontibón', direccion: 'Calle 17 # 115-55, Bogotá', categorias: TODAS, lat: 4.6795, lng: -74.1545, foto: '/img/fotos/cda-frenos.webp', telefono: '3168326535', visible: true },
      { id: id('s'), nombre: 'CDA 37', zona: 'Puente Aranda', direccion: 'Calle 12A # 36-61, Bogotá', categorias: TODAS, lat: 4.6160, lng: -74.0975, foto: '/img/fotos/cda-linea.webp', telefono: '3168326535', visible: true },
      { id: id('s'), nombre: 'CDA Unimilenio', zona: 'Santa Fe', direccion: 'Carrera 7 # 27-75, Bogotá', categorias: TODAS, lat: 4.6158, lng: -74.0688, foto: '/img/fotos/cda-rodillos.webp', telefono: '3168326535', visible: true },
      { id: id('s'), nombre: 'CDA Tecnosabana', zona: 'Sabana (Cota)', direccion: 'Calle 80, Autopista Medellín, Cota', categorias: TODAS, lat: 4.7290, lng: -74.1580, foto: '/img/fotos/cda-sala.webp', telefono: '3168326535', visible: true },
    ],

    // Centros de reconocimiento de conductores aliados (Excel «CENTROS MEDICOS»).
    centros: [
      { id: id('c'), nombre: 'Fontisalud', direccion: 'Carrera 99 # 16J-42, Bogotá', telefono: '', lat: 4.6705, lng: -74.1455, sencillo: 140000, combo: 190000, nota: 'Lleva tu cédula y gafas o lentes si los usas.', visible: true },
      { id: id('c'), nombre: 'Reconocer · Av. Carrera 86', direccion: 'Av. Carrera 86 # 55A-75, locales 061 y 065, Bogotá', telefono: '', lat: 4.6930, lng: -74.1185, sencillo: 140000, combo: 190000, nota: 'Lleva tu cédula y gafas o lentes si los usas.', visible: true },
      { id: id('c'), nombre: 'Reconocer · Terminal Salitre', direccion: 'Terminal de Transporte del Salitre, módulo 1, piso 2, local 135, Bogotá', telefono: '', lat: 4.6545, lng: -74.1155, sencillo: 140000, combo: 190000, nota: 'Lleva tu cédula y gafas o lentes si los usas.', visible: true },
      { id: id('c'), nombre: 'Reconocer · Autopista Norte', direccion: 'Autopista Norte # 106-09, esquina sentido norte-sur, Bogotá', telefono: '', lat: 4.6925, lng: -74.0560, sencillo: 140000, combo: 190000, nota: 'Lleva tu cédula y gafas o lentes si los usas.', visible: true },
      // OJO: en el Excel el combo (130.000) sale más barato que el sencillo (150.000); hay que confirmarlo.
      { id: id('c'), nombre: 'Guiar Salud', direccion: 'Carrera 27 # 13-39, Bogotá', telefono: '', lat: 4.6085, lng: -74.0900, sencillo: 150000, combo: 130000, nota: 'Lleva tu cédula y gafas o lentes si los usas.', visible: true },
    ],

    // Escuelas de conducción aliadas (Excel «CENTROS DE ENSEÑANZAS»).
    escuelas: [
      { id: id('e'), nombre: 'R y R', foto: '/img/fotos/curso-volante.webp', ciudad: 'Bogotá', direccion: 'Carrera 98 # 23H-26, Bogotá', categorias: ['A2', 'B1', 'C1'], telefono: '', lat: 4.6760, lng: -74.1395, visible: true },
      { id: id('e'), nombre: 'Ruta 72', foto: '/img/fotos/curso-bogota.webp', ciudad: 'Bogotá', direccion: 'Calle 72A # 86-69, Centro Empresarial Punto 72, local 3, Bogotá', categorias: ['A2', 'B1', 'C1'], telefono: '', lat: 4.7030, lng: -74.1080, visible: true },
      { id: id('e'), nombre: 'Capital de Conductores', foto: '/img/fotos/curso-pista.webp', ciudad: 'Bogotá', direccion: 'Avenida Caracas # 63-91, Bogotá', categorias: ['A2', 'B1', 'C1'], telefono: '', lat: 4.6478, lng: -74.0665, visible: true },
    ],

    preguntas: [
      { id: id('p'), pregunta: '¿Qué es renueva.com?', respuesta: 'Te ayudamos a tener tus papeles del carro y de la licencia al día: agendas la tecnomecánica en un CDA aliado, el examen médico en un centro de reconocimiento (CRC) o tu curso en una escuela de conducción, todo desde un solo lugar.', visible: true, orden: 1 },
      { id: id('p'), pregunta: '¿Cuándo le toca la tecnomecánica a mi carro?', respuesta: 'Los carros particulares nuevos hacen la primera revisión al cumplir cinco años de matriculados; las motos y los vehículos de servicio público, a los dos años. Después, cada año antes de la fecha en que venció la anterior.', visible: true, orden: 2 },
      { id: id('p'), pregunta: '¿Cuánto cuesta la tecnomecánica?', respuesta: 'En nuestros CDA aliados: moto $233.890, carro (liviano) $340.090 y pesado $513.090.', visible: true, orden: 3 },
      { id: id('p'), pregunta: '¿Dónde hago el examen médico para la licencia?', respuesta: 'En un centro de reconocimiento de conductores (CRC) aliado. En el mapa ves el más cercano a ti; el examen sencillo cuesta desde $140.000.', visible: true, orden: 4 },
      { id: id('p'), pregunta: '¿Qué categorías de licencia enseñan las escuelas?', respuesta: 'A2 (motos), B1 (carros y camionetas) y C1 (servicio público), en escuelas de conducción aliadas en Bogotá.', visible: true, orden: 5 },
      { id: id('p'), pregunta: '¿Puedo pagar a cuotas?', respuesta: 'Sí. Con Sistecrédito o con Addi divides el pago en cuotas usando solo tu cédula. También puedes pagar en línea con tarjeta o PSE, o en el centro.', visible: true, orden: 6 },
    ],

    usuarios: [
      { id: 'u001', nombre: 'Administrador', email: 'admin@renueva.com', clave: hashClave('renueva2026'), rol: 'admin', activo: true },
    ],
    solicitudes: [],
    fotos: [],
  };
}
