// Datos iniciales de CDA Auto Más. Todo lo de aquí se puede cambiar desde el panel (/admin).
// Las sedes, direcciones y fotos vienen del Excel del cliente (CDA.xlsx). Las coordenadas son aproximadas
// y los precios, horarios y centros médicos son de EJEMPLO: hay que confirmarlos con el cliente.
import { hashClave } from './auth.js';

const id = (() => { let n = 0; return (p) => `${p}${(++n).toString(36).padStart(3, '0')}`; })();

export function crearSemilla() {
  return {
    config: {
      nombre: 'CDA Auto Más',
      heroTitulo: 'Tu revisión técnico-mecánica, sin vueltas',
      heroLinea1: 'Auto',
      heroLinea2: 'Más',
      heroTexto: 'Revisión técnico-mecánica, peritajes y SOAT en nueve sedes de Bogotá y la Sabana. Paga en línea o a cuotas.',
      region: 'Bogotá, Cajicá y Cota',
      telefono: '(601) 626 3583',
      whatsapp: '573000000000',
      correo: 'contacto@cdaautomas.com',
      horario: 'Lunes a viernes de 7:00 a. m. a 6:00 p. m. · Sábados de 7:00 a. m. a 2:00 p. m.',
      instagram: 'https://www.instagram.com/automascda/',
      facebook: 'https://www.facebook.com/AUTOMASCDA',
      tiktok: 'https://www.tiktok.com/@cda_automas',
      youtube: 'https://www.youtube.com/channel/UC_Qvvtdbc2GXSb1sE3vQyww',
      pagos: {
        enLinea: { activo: true, nombre: 'Pago en línea', texto: 'Tarjeta débito, crédito o PSE desde tu celular, antes de llegar a la sede.', enlace: '',
          pasos: ['Agenda tu revisión en esta página', 'Elige «Pago en línea» y paga con tarjeta o PSE', 'Llega a la sede con tu código: ya quedó pago'] },
        sistecredito: { activo: true, nombre: 'Sistecrédito', texto: 'Divide el pago en cuotas con tu cédula, sin tarjeta de crédito. Se aprueba en minutos en la sede.', enlace: '',
          pasos: ['Dile en la sede que pagas con Sistecrédito', 'Te validan solo con tu cédula, en minutos', 'Pagas en cuotas, sin tarjeta de crédito'] },
        addi: { activo: true, nombre: 'Addi', texto: 'Paga en cuotas con Addi: te registras con tu cédula y WhatsApp y apruebas al instante.', enlace: '',
          pasos: ['Elige Addi al momento de pagar', 'Regístrate con tu cédula y tu WhatsApp', 'Te aprueban al instante y pagas a cuotas'] },
        enSede: { activo: true, nombre: 'En la sede', texto: 'Efectivo, tarjeta o transferencia el día de la revisión.', enlace: '',
          pasos: ['Llega a la sede con tu vehículo y documentos', 'Paga en efectivo, tarjeta o transferencia', 'Sales con el certificado cargado al RUNT'] },
      },
      soat: {
        texto: 'Compra o renueva el SOAT de tu carro o moto con nosotros y sal de la sede con todo al día.',
        enlace: '',
      },
    },

    servicios: [
      {
        id: 'tecnomecanica', nombre: 'Revisión técnico-mecánica', corto: 'Tecnomecánica', visible: true, orden: 1,
        resumen: 'La revisión obligatoria de gases y estado mecánico, cargada al RUNT el mismo día.',
        incluye: ['Frenos y suspensión', 'Luces y direccionales', 'Llantas y rines', 'Emisión de gases', 'Dirección y alineación', 'Vidrios, espejos y pito', 'Cinturones y sillas', 'Certificado en el RUNT'],
        precios: [
          { categoria: 'moto', etiqueta: 'Moto', valor: 235000 },
          { categoria: 'liviano', etiqueta: 'Carro particular', valor: 390000 },
          { categoria: 'pesado', etiqueta: 'Vehículo pesado', valor: 560000 },
        ],
      },
      {
        id: 'peritaje', nombre: 'Peritaje', corto: 'Peritaje', visible: true, orden: 2,
        resumen: 'Revisión completa antes de comprar o vender un vehículo usado, con informe escrito.',
        incluye: ['Estructura y chasis', 'Pintura y latonería', 'Motor y caja', 'Improntas', 'Historial en el RUNT', 'Informe con fotos'],
        precios: [
          { categoria: 'moto', etiqueta: 'Moto', valor: 120000 },
          { categoria: 'liviano', etiqueta: 'Carro', valor: 250000 },
        ],
      },
      {
        id: 'soat', nombre: 'SOAT', corto: 'SOAT', visible: true, orden: 3,
        resumen: 'El seguro obligatorio, emitido en la sede o en línea. El valor lo fija la ley según el vehículo.',
        incluye: ['Carros y camionetas', 'Motos de todo cilindraje', 'Taxis y servicio público', 'Póliza digital al instante'],
        precios: [],
      },
      {
        id: 'crc', nombre: 'Certificado de conductor (CRC)', corto: 'CRC', visible: true, orden: 4,
        resumen: 'El examen médico para sacar o renovar la licencia se hace en un centro de reconocimiento. Te decimos cuál te queda más cerca.',
        incluye: ['Visión y audición', 'Coordinación motriz', 'Evaluación psicológica', 'Examen médico general', 'Certificado al RUNT'],
        precios: [],
      },
    ],

    sedes: [
      { id: id('s'), nombre: 'Cajicá', zona: 'Cajicá', direccion: 'Kilómetro 1.1 vía Cajicá–Chía, autopista central, junto al Makro', categorias: ['moto', 'liviano', 'pesado'], lat: 4.8990, lng: -74.0290, foto: '/fotos/cajica.jpg', telefono: '', visible: true },
      { id: id('s'), nombre: 'Suba · CC Bima', zona: 'Bogotá norte', direccion: 'CC Bima, Autopista Norte # 232-35', categorias: ['moto', 'liviano', 'pesado'], lat: 4.7955, lng: -74.0435, foto: '/fotos/suba-bima.jpg', telefono: '', visible: true },
      { id: id('s'), nombre: 'Morato', zona: 'Bogotá norte', direccion: 'Av. de la Constitución # 98-36', categorias: ['moto', 'liviano'], lat: 4.6905, lng: -74.0740, foto: '/fotos/morato.jpg', telefono: '', visible: true },
      { id: id('s'), nombre: 'Alcalá', zona: 'Bogotá norte', direccion: 'Carrera 46 # 134-55', categorias: ['moto', 'liviano'], lat: 4.7175, lng: -74.0530, foto: '/fotos/alcala.jpg', telefono: '', visible: true },
      { id: id('s'), nombre: 'Cota', zona: 'Cota', direccion: 'Kilómetro 1 vía Cota–Siberia', categorias: ['moto', 'liviano', 'pesado'], lat: 4.7985, lng: -74.1040, foto: '/fotos/cota.jpg', telefono: '', visible: true },
      { id: id('s'), nombre: 'Calle 63', zona: 'Bogotá centro', direccion: 'Avenida Calle 63 # 27-44', categorias: ['moto', 'liviano'], lat: 4.6560, lng: -74.0745, foto: '/fotos/calle-63.jpg', telefono: '', visible: true },
      { id: id('s'), nombre: 'Antonio Nariño', zona: 'Bogotá sur', direccion: 'Av. Primera de Mayo, Calle 22 sur # 29-32', categorias: ['moto', 'liviano'], lat: 4.5850, lng: -74.1105, foto: '/fotos/antonio-narino.jpg', telefono: '', visible: true },
      { id: id('s'), nombre: 'Fontibón', zona: 'Bogotá occidente', direccion: 'Carrera 116 # 17-20', categorias: ['moto', 'liviano', 'pesado'], lat: 4.6780, lng: -74.1460, foto: '/fotos/fontibon.jpg', telefono: '', visible: true },
      // OJO: en el Excel esta sede tiene la misma dirección que Alcalá; hay que pedir la correcta.
      { id: id('s'), nombre: 'Puente Aranda · Montevideo', zona: 'Bogotá occidente', direccion: 'Carrera 46 # 134-55 (por confirmar)', categorias: ['moto', 'liviano', 'pesado'], lat: 4.6445, lng: -74.1105, foto: '/fotos/montevideo.jpg', telefono: '', visible: true },
    ],

    // Centros de reconocimiento de conductores aliados: de EJEMPLO, el cliente debe poner los reales.
    centros: [
      { id: id('c'), nombre: 'Centro médico aliado Norte (ejemplo)', direccion: 'Calle 140 # 19-30, Bogotá', telefono: '', lat: 4.7225, lng: -74.0470, nota: 'Lleva tu cédula y gafas o lentes si los usas.', visible: true },
      { id: id('c'), nombre: 'Centro médico aliado Chapinero (ejemplo)', direccion: 'Calle 63 # 24-15, Bogotá', telefono: '', lat: 4.6555, lng: -74.0700, nota: 'Lleva tu cédula y gafas o lentes si los usas.', visible: true },
      { id: id('c'), nombre: 'Centro médico aliado Sur (ejemplo)', direccion: 'Calle 22 sur # 27-10, Bogotá', telefono: '', lat: 4.5860, lng: -74.1080, nota: 'Lleva tu cédula y gafas o lentes si los usas.', visible: true },
      { id: id('c'), nombre: 'Centro médico aliado Occidente (ejemplo)', direccion: 'Carrera 100 # 17-40, Bogotá', telefono: '', lat: 4.6720, lng: -74.1350, nota: 'Lleva tu cédula y gafas o lentes si los usas.', visible: true },
      { id: id('c'), nombre: 'Centro médico aliado Sabana (ejemplo)', direccion: 'Calle 3 # 5-20, Chía', telefono: '', lat: 4.8620, lng: -74.0580, nota: 'Lleva tu cédula y gafas o lentes si los usas.', visible: true },
    ],

    preguntas: [
      { id: id('p'), pregunta: '¿Cuándo le toca la tecnomecánica a mi carro?', respuesta: 'Los carros particulares nuevos hacen la primera revisión al cumplir cinco años de matriculados; las motos y los vehículos de servicio público, a los dos años. Después, cada año antes de la fecha en que venció la anterior.', visible: true, orden: 1 },
      { id: id('p'), pregunta: '¿Qué documentos debo llevar?', respuesta: 'La licencia de tránsito (tarjeta de propiedad) y el SOAT vigente. Si no tienes SOAT, lo puedes comprar en la misma sede antes de la revisión.', visible: true, orden: 2 },
      { id: id('p'), pregunta: '¿Cuánto se demora la revisión?', respuesta: 'Entre 30 y 45 minutos para carros y motos cuando llegas con cita. El certificado queda cargado en el RUNT ese mismo día.', visible: true, orden: 3 },
      { id: id('p'), pregunta: '¿Qué pasa si el vehículo no aprueba?', respuesta: 'Te entregamos el informe con los defectos. Tienes quince días calendario para repararlos y volver a la misma sede: la segunda revisión no tiene costo.', visible: true, orden: 4 },
      { id: id('p'), pregunta: '¿Puedo pagar a cuotas?', respuesta: 'Sí. Con Sistecrédito o con Addi divides el pago en cuotas usando solo tu cédula. También puedes pagar en línea con tarjeta o PSE, o en la sede.', visible: true, orden: 5 },
      { id: id('p'), pregunta: '¿Ustedes hacen el examen para la licencia (CRC)?', respuesta: 'El examen médico se hace en un centro de reconocimiento de conductores. En esta página te mostramos el centro aliado más cercano a ti para que lo hagas el mismo día.', visible: true, orden: 6 },
    ],

    usuarios: [
      { id: 'u001', nombre: 'Administrador', email: 'admin@cdaautomas.com', clave: hashClave('automas2026'), rol: 'admin', activo: true },
    ],
    solicitudes: [],
    fotos: [],
  };
}
