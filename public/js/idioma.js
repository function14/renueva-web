// Idioma de la página pública: español (por defecto) o inglés.
// - Los textos fijos y los que vienen del panel con su valor inicial se traducen solos: cualquier texto
//   que aparezca en la página y esté en el diccionario EN se cambia (también lo que se pinta después).
// - Los textos armados con datos (fechas, distancias, nombres) usan t('… {x} …', { x }).
// - Si en el panel se escribe un texto nuevo, en inglés se muestra en español hasta agregarlo aquí.
export const idioma = localStorage.getItem('idioma') === 'en' ? 'en' : 'es';
export const enIngles = idioma === 'en';
export const locale = enIngles ? 'en-US' : 'es-CO';

export function t(texto, vars = {}) {
  const base = enIngles ? EN[texto] ?? texto : texto;
  return base.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
}

export function fechaLarga(iso) {
  const [a, m, d] = String(iso).split('-').map(Number);
  if (!a) return '';
  return new Date(Date.UTC(a, m - 1, d)).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

// Recorre los textos y atributos visibles y los cambia si están en el diccionario.
const ATRIBUTOS = ['placeholder', 'aria-label', 'title', 'alt'];
const hechos = new WeakSet();
function traducirNodo(raiz) {
  if (!enIngles) return;
  const caminante = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
  const textos = [];
  for (let n = raiz.nodeType === 3 ? raiz : caminante.nextNode(); n; n = caminante.nextNode()) textos.push(n);
  for (const n of textos) {
    if (hechos.has(n)) continue;
    const limpio = n.nodeValue.trim();
    if (limpio && EN[limpio] !== undefined) {
      n.nodeValue = n.nodeValue.replace(limpio, EN[limpio]);
      hechos.add(n);
    }
  }
  if (raiz.nodeType !== 1) return;
  for (const el of [raiz, ...raiz.querySelectorAll('[placeholder], [aria-label], [title], [alt]')]) {
    for (const a of ATRIBUTOS) {
      const v = el.getAttribute?.(a);
      if (v && EN[v.trim()] !== undefined) el.setAttribute(a, EN[v.trim()]);
    }
  }
}

export function iniciarIdioma() {
  document.documentElement.lang = enIngles ? 'en' : 'es-CO';
  const boton = document.getElementById('idioma-boton');
  if (boton) {
    const nombre = document.getElementById('idioma-nombre');
    if (nombre) nombre.textContent = enIngles ? ' Cambiar a español' : ' Switch to English';
    boton.addEventListener('click', () => {
      localStorage.setItem('idioma', enIngles ? 'es' : 'en');
      // Al recargar se vuelve al mismo punto de la página.
      sessionStorage.setItem('volver-a', String(scrollY));
      location.reload();
    });
  }
  if (!enIngles) return;
  document.title = 'renueva.com · Vehicle inspection, driver medical exam and driving lessons in Bogotá';
  const meta = document.querySelector('meta[name=description]');
  if (meta) meta.content = 'Renew your vehicle inspection at partner centers, take the driver’s license medical exam and learn to drive at partner schools in Bogotá. Book online and pay your way.';
  traducirNodo(document.body);
  // Lo que se pinte después (servicios, sedes, resultados, mapa) también se traduce.
  new MutationObserver((cambios) => {
    for (const c of cambios) {
      for (const n of c.addedNodes) if (n.nodeType === 1 || n.nodeType === 3) traducirNodo(n);
    }
  }).observe(document.body, { childList: true, subtree: true });
}

export function volverAlPunto() {
  const y = sessionStorage.getItem('volver-a');
  if (y == null) return;
  sessionStorage.removeItem('volver-a');
  document.documentElement.style.scrollBehavior = 'auto';
  scrollTo(0, Number(y));
  document.documentElement.style.scrollBehavior = '';
}

const EN = {
  'Qué incluye': 'What’s included',
  'Ver las {n} sedes': 'See all {n} locations',
  'Ver menos sedes': 'Show fewer locations',
  'Paga en cualquiera de nuestras sedes': 'Pay at any of our locations',
  'Sede Calle 63 de CDA Auto Más': 'CDA Auto Más Calle 63 location',
  // CRC cercanos y pie
  'CRC cercanos': 'Nearby CRCs',
  'Encuentra un CRC cerca de ti': 'Find a CRC near you',
  'Los CRC (Centros de Reconocimiento de Conductores) expiden el certificado de aptitud física, mental y de coordinación que pide el tránsito para sacar o renovar la licencia. En el mapa ves los más cercanos a ti o a nuestras sedes.': 'CRCs (Driver Assessment Centers) issue the physical, mental and coordination fitness certificate required to get or renew your driver’s license. The map shows the ones closest to you or to our locations.',
  'Mapa de CRC cercanos y sedes de Auto Más': 'Map of nearby CRCs and Auto Más locations',
  'CRC': 'CRC',
  'Revisión, peritaje y SOAT, y te ayudamos a encontrar el CRC más cercano para tu licencia.': 'Inspection, appraisal and SOAT, plus help finding the closest CRC for your license.',
  'El certificado para sacar o renovar la licencia lo expide un CRC. En el mapa te mostramos los más cercanos.': 'The certificate to get or renew your license is issued by a CRC. The map shows the closest ones.',
  'Ver CRC cercanos': 'See nearby CRCs',
  'Aún no hay CRC registrados.': 'No CRCs registered yet.',
  'Revisión técnico-mecánica y de emisiones en nueve sedes de Bogotá y la Sabana.': 'Technical-mechanical and emissions inspection at nine locations in Bogotá and the Sabana.',
  'Agendar mi revisión': 'Book my inspection',
  // Tres pasos y qué llevar
  'Tu revisión en 3 pasos': 'Your inspection in 3 steps',
  'Sin filas y sin vueltas: así de fácil es tener tu tecnomecánica al día.': 'No lines, no hassle: that’s how easy it is to keep your inspection up to date.',
  'Consulta tu placa': 'Check your plate',
  'Mira cuándo vence tu revisión y cuánto cuesta, en segundos.': 'See when your inspection is due and what it costs, in seconds.',
  'Consultar ahora': 'Check now',
  'Elige tu sede': 'Choose your location',
  'Busca la sede que te quede más cerca y que atienda tu tipo de vehículo.': 'Find the closest location that serves your vehicle type.',
  'Ver sedes': 'See locations',
  'Agenda y llega': 'Book and show up',
  'Déjanos tus datos y te confirmamos la hora por WhatsApp.': 'Leave your details and we’ll confirm the time on WhatsApp.',
  'Qué llevar el día de tu cita': 'What to bring on the day',
  'Licencia de tránsito (tarjeta de propiedad) del vehículo': 'The vehicle’s registration card',
  'SOAT vigente': 'Valid SOAT insurance',
  'Documento de identidad de quien presenta el vehículo': 'ID of the person bringing the vehicle',
  'Consulta tu vehículo en el RUNT': 'Look up your vehicle in RUNT',
  'Escribir por WhatsApp': 'Message us on WhatsApp',
  'Entrada de la sede Suba · CC Bima': 'Entrance of the Suba · CC Bima location',
  'Sede Fontibón': 'Fontibón location',
  'Línea de revisión de la sede Alcalá': 'Inspection line at the Alcalá location',
  'Qué revisamos': 'What we check',
  'Todo': 'Overview',
  'A cuotas': 'Installments',
  // Portada (carrusel del carro)
  'Tu tecnomecánica sin filas': 'Your inspection, no lines',
  'Qué revisamos': 'What we check',
  'Frenos': 'Brakes',
  'Suspensión': 'Suspension',
  'Llantas': 'Tires',
  'Luces': 'Lights',
  'Dirección': 'Steering',
  'Emisiones': 'Emissions',
  'Medimos la eficacia y el equilibrio del frenado en cada eje.': 'We measure braking power and balance on each axle.',
  'Comprobamos que los amortiguadores mantengan estable tu vehículo.': 'We check that the shock absorbers keep your vehicle stable.',
  'Revisamos el labrado y el estado de cada llanta.': 'We check the tread and condition of every tire.',
  'Verificamos la intensidad y la alineación de las luces.': 'We verify headlight intensity and alignment.',
  'Detectamos holguras en la dirección y revisamos la alineación.': 'We detect steering play and check the alignment.',
  'Medimos los gases del escape con el analizador.': 'We measure exhaust gases with the analyzer.',
  'Agendar cita': 'Book appointment',
  'Anterior': 'Previous',
  'Siguiente': 'Next',
  'Revisión técnico-mecánica': 'Technical-mechanical inspection',
  // Cabecera y portada
  'Saltar al contenido': 'Skip to content',
  'CDA Auto Más, inicio': 'CDA Auto Más, home',
  'Principal': 'Main',
  'Servicios': 'Services',
  'Mi placa': 'My plate',
  'Precios': 'Prices',
  'Pagos': 'Payments',
  'Sedes': 'Locations',
  'Examen médico': 'Medical exam',
  'Preguntas': 'FAQ',
  'Agendar': 'Book',
  'Cambiar a modo claro': 'Switch to light mode',
  'Cambiar a modo oscuro': 'Switch to dark mode',
  'Menú': 'Menu',
  'sedes en': 'locations in',
  'Bogotá, Cajicá y Cota': 'Bogotá, Cajicá and Cota',
  'Tu revisión técnico-mecánica, sin vueltas': 'Your vehicle inspection, hassle-free',
  'Revisión técnico-mecánica, peritajes y SOAT en nueve sedes de Bogotá y la Sabana. Paga en línea o a cuotas.': 'Vehicle inspection, appraisals and SOAT at nine locations in Bogotá and the Sabana. Pay online or in installments.',
  'Consultar mi placa': 'Check my plate',
  'Agendar una cita': 'Book an appointment',
  'Motos, carros y pesados': 'Motorcycles, cars and trucks',
  'según la sede': 'depending on the location',
  'Certificado al RUNT': 'Certificate filed in RUNT',
  'el mismo día': 'the same day',
  'Paga a cuotas': 'Pay in installments',
  'Sistecrédito y Addi': 'Sistecrédito and Addi',
  'Llanta en 3D que gira; puedes arrastrarla': 'Spinning 3D tire; you can drag it',
  'Arrástrala para girarla': 'Drag it to spin',
  'Tecnomecánica': 'Inspection',
  'Peritajes': 'Appraisals',
  'Examen médico CRC': 'CRC medical exam',
  'Pago en línea': 'Online payment',

  // Servicios
  'Todo para tu vehículo en un solo lugar': 'Everything for your vehicle in one place',
  'Revisión, peritaje, SOAT y la orientación para tu examen médico de la licencia.': 'Inspection, appraisal, SOAT and guidance for your driver’s license medical exam.',
  'Revisión técnico-mecánica': 'Technical-mechanical inspection',
  'La revisión obligatoria de gases y estado mecánico, cargada al RUNT el mismo día.': 'The mandatory emissions and mechanical inspection, filed in RUNT the same day.',
  'Frenos y suspensión': 'Brakes and suspension',
  'Luces y direccionales': 'Lights and turn signals',
  'Llantas y rines': 'Tires and rims',
  'Emisión de gases': 'Exhaust emissions',
  'Dirección y alineación': 'Steering and alignment',
  'Vidrios, espejos y pito': 'Glass, mirrors and horn',
  'Cinturones y sillas': 'Seat belts and seats',
  'Certificado en el RUNT': 'Certificate filed in RUNT',
  'Peritaje': 'Appraisal',
  'Revisión completa antes de comprar o vender un vehículo usado, con informe escrito.': 'A full check before buying or selling a used vehicle, with a written report.',
  'Estructura y chasis': 'Structure and chassis',
  'Pintura y latonería': 'Paint and bodywork',
  'Motor y caja': 'Engine and gearbox',
  'Improntas': 'VIN and engine number tracing',
  'Historial en el RUNT': 'RUNT history',
  'Informe con fotos': 'Report with photos',
  'SOAT': 'SOAT',
  'El seguro obligatorio, emitido en la sede o en línea. El valor lo fija la ley según el vehículo.': 'The mandatory insurance, issued on site or online. The price is set by law for each vehicle type.',
  'Carros y camionetas': 'Cars and SUVs',
  'Motos de todo cilindraje': 'Motorcycles of any size',
  'Taxis y servicio público': 'Taxis and public service',
  'Póliza digital al instante': 'Instant digital policy',
  'Certificado de conductor (CRC)': 'Driver certificate (CRC)',
  'El examen médico para sacar o renovar la licencia se hace en un centro de reconocimiento. Te decimos cuál te queda más cerca.': 'The medical exam to get or renew your license is done at a certified center. We tell you which one is closest.',
  'Visión y audición': 'Vision and hearing',
  'Coordinación motriz': 'Motor coordination',
  'Evaluación psicológica': 'Psychological evaluation',
  'Examen médico general': 'General medical exam',
  'Certificado al RUNT': 'Certificate filed in RUNT',
  'Valor según tarifa oficial': 'Price per official rate',
  'Ver el centro más cercano': 'See the closest center',
  'Cotizar mi SOAT': 'Quote my SOAT',
  'Desde {p}': 'From {p}',

  // Consulta por placa
  '¿Cuándo te toca la revisión?': 'When is your inspection due?',
  'Escribe tu placa y la fecha de matrícula. Te decimos cuándo vence, cuánto cuesta y qué sede te queda mejor.': 'Enter your plate and registration date. We’ll tell you when it’s due, how much it costs and which location suits you best.',
  'Placa del vehículo': 'License plate',
  'ABC 123': 'ABC 123',
  'Tipo de vehículo': 'Vehicle type',
  'Moto': 'Motorcycle',
  'Carro': 'Car',
  'Pesado': 'Truck',
  'Fecha de matrícula': 'Registration date',
  'Última revisión': 'Last inspection',
  '(si ya la hiciste)': '(if you’ve had one)',
  'Es de servicio público (taxi, bus, carga)': 'It’s a public service vehicle (taxi, bus, cargo)',
  'Completa la placa y la fecha de matrícula para ver tu resultado.': 'Enter your plate and registration date to see your result.',
  'Ahora pon la fecha de matrícula: está en la licencia de tránsito.': 'Now enter the registration date: it’s on your vehicle registration card.',
  'Tu vehículo': 'Your vehicle',
  '{n} día': '{n} day',
  '{n} días': '{n} days',
  '{q} aún no necesita revisión. La primera le toca ese día, en {d}.': '{q} doesn’t need an inspection yet. The first one is due on that date, in {d}.',
  '{q} debe hacer la revisión en los próximos {d}. Agenda ya y evita la multa.': '{q} must be inspected within the next {d}. Book now and avoid a fine.',
  '{q} está al día. La próxima revisión vence en {d}.': '{q} is up to date. The next inspection is due in {d}.',
  'Vencida hace {d}': 'Overdue by {d}',
  'La revisión de {q} venció el {f}. Circular así tiene multa e inmovilización: ven hoy mismo.': 'The inspection for {q} expired on {f}. Driving like this means a fine and impoundment: come in today.',
  'tu vehículo': 'your vehicle',
  'Te toca cada año': 'Due every year',
  '{q} ya pasó su primera revisión ({f}). Pon la fecha de la última para saber cuándo vence.': '{q} is past its first inspection ({f}). Enter the date of the last one to see when it’s due.',
  'Valor': 'Price',
  'Sede más cercana': 'Closest location',
  'Sede sugerida': 'Suggested location',
  'Agendar para {q}': 'Book for {q}',
  'Agendar mi revisión': 'Book my inspection',

  // Precio
  'Precio claro, sin sorpresas': 'Clear prices, no surprises',
  'Carro particular': 'Private car',
  'Vehículo pesado': 'Heavy vehicle',
  'Certificado cargado al RUNT el mismo día': 'Certificate filed in RUNT the same day',
  'Segunda revisión sin costo si algo no aprueba (15 días)': 'Free re-inspection if something fails (15 days)',
  'Paga en línea, en la sede o a cuotas': 'Pay online, on site or in installments',
  'Agendar esta revisión': 'Book this inspection',

  // Pagos
  'Paga como quieras, incluso a cuotas': 'Pay your way, even in installments',
  'Sin tarjeta de crédito: con Sistecrédito o Addi solo necesitas tu cédula.': 'No credit card needed: with Sistecrédito or Addi you only need your ID.',
  'Formas de pago': 'Payment options',
  'Forma de pago anterior': 'Previous payment option',
  'Siguiente forma de pago': 'Next payment option',
  'Elegir forma de pago': 'Choose payment option',
  'En la sede': 'On site',
  'Tarjeta débito, crédito o PSE desde tu celular, antes de llegar a la sede.': 'Debit card, credit card or PSE from your phone, before you arrive.',
  'Divide el pago en cuotas con tu cédula, sin tarjeta de crédito. Se aprueba en minutos en la sede.': 'Split the payment into installments with just your ID, no credit card. Approved in minutes on site.',
  'Paga en cuotas con Addi: te registras con tu cédula y WhatsApp y apruebas al instante.': 'Pay in installments with Addi: sign up with your ID and WhatsApp and get approved instantly.',
  'Efectivo, tarjeta o transferencia el día de la revisión.': 'Cash, card or bank transfer on inspection day.',
  'Así de fácil': 'It’s that easy',
  'Agenda tu revisión en esta página': 'Book your inspection on this page',
  'Elige «Pago en línea» y paga con tarjeta o PSE': 'Choose “Online payment” and pay by card or PSE',
  'Llega a la sede con tu código: ya quedó pago': 'Show up with your code: it’s already paid',
  'Dile en la sede que pagas con Sistecrédito': 'Tell us on site you’ll pay with Sistecrédito',
  'Te validan solo con tu cédula, en minutos': 'You’re verified with just your ID, in minutes',
  'Pagas en cuotas, sin tarjeta de crédito': 'Pay in installments, no credit card',
  'Elige Addi al momento de pagar': 'Choose Addi at checkout',
  'Regístrate con tu cédula y tu WhatsApp': 'Sign up with your ID and WhatsApp',
  'Te aprueban al instante y pagas a cuotas': 'Get approved instantly and pay in installments',
  'Llega a la sede con tu vehículo y documentos': 'Bring your vehicle and documents',
  'Paga en efectivo, tarjeta o transferencia': 'Pay cash, card or bank transfer',
  'Sales con el certificado cargado al RUNT': 'Leave with your certificate filed in RUNT',
  'Pagar ahora': 'Pay now',
  'Ir a {n}': 'Go to {n}',
  'Agendar y pagar así': 'Book and pay this way',

  // Sedes
  'sedes cerca de ti': 'locations near you',
  'Elige la que te quede mejor. Con tu ubicación te mostramos la más cercana.': 'Pick the one that suits you. Share your location and we’ll show you the closest.',
  'Ordenar por cercanía': 'Sort by distance',
  'Filtrar por tipo de vehículo': 'Filter by vehicle type',
  'Todas': 'All',
  'Motos': 'Motorcycles',
  'Carros': 'Cars',
  'Pesados': 'Trucks',
  'Cómo llegar': 'Directions',
  'Agendar aquí': 'Book here',
  'Fachada de la sede {n}': 'Front of the {n} location',
  '{k} km · la más cercana': '{k} km · closest',
  'No hay sedes para ese tipo de vehículo.': 'No locations for that vehicle type.',
  'Tu navegador no permite compartir la ubicación.': 'Your browser can’t share your location.',
  'Buscando tu ubicación…': 'Finding your location…',
  'No pudimos ver tu ubicación. Revisa el permiso del navegador o elige una sede.': 'We couldn’t get your location. Check your browser permission or choose a location.',
  'Ordenadas de la más cercana a la más lejana.': 'Sorted from closest to farthest.',
  'Bogotá norte': 'North Bogotá',
  'Bogotá centro': 'Central Bogotá',
  'Bogotá sur': 'South Bogotá',
  'Bogotá occidente': 'West Bogotá',
  '(por confirmar)': '(to be confirmed)',
  'Uno': 'One', 'Una': 'One', 'Dos': 'Two', 'Tres': 'Three', 'Cuatro': 'Four', 'Cinco': 'Five', 'Seis': 'Six', 'Siete': 'Seven', 'Ocho': 'Eight', 'Nueve': 'Nine', 'Diez': 'Ten', 'Once': 'Eleven', 'Doce': 'Twelve',

  // CRC
  'Tu examen médico de la licencia, cerca': 'Your license medical exam, close by',
  'Para sacar o renovar la licencia necesitas el certificado de un centro de reconocimiento de conductores (CRC). Te recomendamos el centro médico aliado más cercano a ti o a la sede donde haces la revisión.': 'To get or renew your driver’s license you need a certificate from a driver assessment center (CRC). We recommend the partner medical center closest to you or to the location where you get your inspection.',
  'Buscar cerca de': 'Search near',
  'Mi ubicación actual': 'My current location',
  'Usar mi ubicación': 'Use my location',
  'Ver centros cercanos': 'See nearby centers',
  'Sede {n}': '{n} location',
  'Los más cercanos a la sede {n}': 'Closest to the {n} location',
  'Los más cercanos a ti': 'Closest to you',
  'Estás aquí': 'You are here',
  'Centro médico': 'Medical center',
  'Sede Auto Más': 'Auto Más location',
  'Tú': 'You',
  'Mapa de centros médicos y sedes': 'Map of medical centers and locations',
  'Lleva tu cédula y gafas o lentes si los usas.': 'Bring your ID, and your glasses or contacts if you wear them.',
  'Aún no hay centros médicos registrados.': 'No medical centers registered yet.',

  // Preguntas
  'Lo que más nos preguntan': 'Frequently asked questions',
  '¿Tienes otra duda? Escríbenos por WhatsApp y te respondemos.': 'Another question? Message us on WhatsApp and we’ll answer.',
  '¿Cuándo le toca la tecnomecánica a mi carro?': 'When is my car’s inspection due?',
  'Los carros particulares nuevos hacen la primera revisión al cumplir cinco años de matriculados; las motos y los vehículos de servicio público, a los dos años. Después, cada año antes de la fecha en que venció la anterior.': 'New private cars get their first inspection five years after registration; motorcycles and public service vehicles after two years. After that, every year before the previous one expires.',
  '¿Qué documentos debo llevar?': 'What documents should I bring?',
  'La licencia de tránsito (tarjeta de propiedad) y el SOAT vigente. Si no tienes SOAT, lo puedes comprar en la misma sede antes de la revisión.': 'Your vehicle registration card and a valid SOAT. If you don’t have SOAT, you can buy it on site before the inspection.',
  '¿Cuánto se demora la revisión?': 'How long does the inspection take?',
  'Entre 30 y 45 minutos para carros y motos cuando llegas con cita. El certificado queda cargado en el RUNT ese mismo día.': '30 to 45 minutes for cars and motorcycles with an appointment. The certificate is filed in RUNT that same day.',
  '¿Qué pasa si el vehículo no aprueba?': 'What if my vehicle fails?',
  'Te entregamos el informe con los defectos. Tienes quince días calendario para repararlos y volver a la misma sede: la segunda revisión no tiene costo.': 'We give you a report with the defects. You have fifteen calendar days to fix them and return to the same location: the re-inspection is free.',
  '¿Puedo pagar a cuotas?': 'Can I pay in installments?',
  'Sí. Con Sistecrédito o con Addi divides el pago en cuotas usando solo tu cédula. También puedes pagar en línea con tarjeta o PSE, o en la sede.': 'Yes. With Sistecrédito or Addi you split the payment into installments with just your ID. You can also pay online by card or PSE, or on site.',
  '¿Ustedes hacen el examen para la licencia (CRC)?': 'Do you do the license medical exam (CRC)?',
  'El examen médico se hace en un centro de reconocimiento de conductores. En esta página te mostramos el centro aliado más cercano a ti para que lo hagas el mismo día.': 'The medical exam is done at a driver assessment center. On this page we show you the closest partner center so you can do it the same day.',

  // Agendar
  'Agenda y llega sin filas': 'Book ahead and skip the line',
  'Déjanos tus datos y te confirmamos la hora por WhatsApp. Si eliges pago en línea, pagas apenas termines.': 'Leave your details and we’ll confirm the time on WhatsApp. If you choose online payment, you pay right after.',
  'Escribir por WhatsApp': 'Message us on WhatsApp',
  'Lunes a viernes de 7:00 a. m. a 6:00 p. m. · Sábados de 7:00 a. m. a 2:00 p. m.': 'Monday to Friday 7:00 a.m. to 6:00 p.m. · Saturdays 7:00 a.m. to 2:00 p.m.',
  'Servicio': 'Service',
  'Placa': 'Plate',
  'Sede': 'Location',
  'Día preferido': 'Preferred day',
  'Tu nombre': 'Your name',
  'Celular': 'Mobile phone',
  '¿Cómo vas a pagar?': 'How will you pay?',
  'Enviar solicitud': 'Send request',
  'Enviando…': 'Sending…',
  'Recibimos tu solicitud. Tu código es': 'We got your request. Your code is',
  'Te escribimos por WhatsApp para confirmar la hora.': 'We’ll message you on WhatsApp to confirm the time.',
  'Ya puedes pagar con el botón de abajo.': 'You can pay now with the button below.',
  'Avisar por WhatsApp': 'Let us know on WhatsApp',
  'No pudimos cargar la información. Recarga la página.': 'We couldn’t load the information. Please reload the page.',
  'Escribe tu nombre.': 'Please enter your name.',
  'Escribe un teléfono o celular válido.': 'Please enter a valid phone number.',
  'Elige el servicio.': 'Please choose a service.',
  'Escribe la placa sin espacios, por ejemplo ABC123.': 'Enter the plate without spaces, e.g. ABC123.',
  'Elige si es moto, carro o pesado.': 'Choose motorcycle, car or truck.',
  'Elige la sede.': 'Please choose a location.',
  'No se pudo enviar.': 'Couldn’t send it.',

  // Pie
  'WhatsApp': 'WhatsApp',
  'Ingresar al panel': 'Admin login',
  'Hecho por CENFIA': 'Made by CENFIA',
  'Volver arriba': 'Back to top',
  // renueva.com
  "renueva.com, inicio": "renueva.com, home",
  "Renueva tu tecnomecánica sin filas": "Renew your vehicle inspection, no lines",
  "Renueva tu tecnomecánica y tu licencia sin filas": "Renew your vehicle inspection and license, no lines",
  "Tecnomecánica en CDA aliados, examen médico para la licencia y cursos de conducción en Bogotá y la Sabana. Agenda en línea y paga como quieras.": "Vehicle inspection at partner centers, the driver’s license medical exam and driving lessons in Bogotá and the Sabana. Book online and pay your way.",
  "Examen médico": "Medical exam",
  "Cursos de conducción": "Driving lessons",
  "Escuelas": "Schools",
  "CDA": "Inspection centers",
  "Tu carro y tu licencia al día, en un solo lugar": "Your car and your license up to date, in one place",
  "Tecnomecánica en CDA aliados, examen médico en centros de reconocimiento y cursos en escuelas de conducción.": "Vehicle inspection at partner centers, medical exams at certified clinics and lessons at driving schools.",
  "Examen médico para la licencia (CRC)": "Driver’s license medical exam (CRC)",
  "Curso de conducción": "Driving lessons",
  "La revisión obligatoria de gases y estado mecánico en nuestros CDA aliados, cargada al RUNT el mismo día.": "The mandatory emissions and mechanical inspection at our partner centers, uploaded to RUNT the same day.",
  "El certificado de aptitud física y mental para sacar o renovar la licencia, en centros médicos aliados.": "The physical and mental fitness certificate to get or renew your license, at partner clinics.",
  "Aprende o sube de categoría en escuelas de conducción aliadas: moto (A2), carro (B1) y servicio público (C1).": "Learn to drive or move up a category at partner schools: motorcycle (A2), car (B1) and public service (C1).",
  "El seguro obligatorio para tu carro o moto. El valor lo fija la ley según el vehículo.": "Mandatory insurance for your car or motorcycle. The price is set by law for each vehicle.",
  "A2: motocicletas": "A2: motorcycles",
  "B1: carros y camionetas": "B1: cars and SUVs",
  "C1: servicio público": "C1: public service",
  "Clases teóricas y prácticas": "Theory and practice lessons",
  "Ver centros médicos": "See medical centers",
  "Ver escuelas": "See schools",
  "Ver centros": "See centers",
  "Liviano (carro)": "Light (car)",
  "Sencillo": "Single",
  "Combo": "Combo",
  "Sencillo {p}": "Single {p}",
  "Combo {p}": "Combo {p}",
  "Paga en línea, en el CDA o a cuotas": "Pay online, at the center or in installments",
  "CDA aliados para tu tecnomecánica": "partner inspection centers",
  "Todos atienden motos, carros y pesados. Con tu ubicación te mostramos el más cercano.": "All of them inspect motorcycles, cars and heavy vehicles. Share your location and we’ll show the closest.",
  "Todos": "All",
  "Un": "One",
  "Ver los {n} CDA": "See all {n} centers",
  "Ver menos CDA": "Show fewer centers",
  "Ver todos los CDA": "See all centers",
  "No hay CDA para ese tipo de vehículo.": "No inspection center for that vehicle type.",
  "CDA más cercano": "Closest center",
  "CDA sugerido": "Suggested center",
  "Fachada de {n}": "Front of {n}",
  "Escribe tu placa y la fecha de matrícula. Te decimos cuándo vence, cuánto cuesta y qué CDA te queda mejor.": "Type your plate and registration date. We’ll tell you when it’s due, how much it costs and which center suits you best.",
  "No pudimos ver tu ubicación. Revisa el permiso del navegador o elige un CDA.": "We couldn’t get your location. Check the browser permission or choose a center.",
  "Examen médico para tu licencia": "Medical exam for your license",
  "El certificado de aptitud física, mental y de coordinación que pide el tránsito para sacar o renovar la licencia se hace en un CRC (Centro de Reconocimiento de Conductores). Estos son nuestros centros aliados: en el mapa ves los más cercanos a ti.": "The physical, mental and coordination fitness certificate required to get or renew your license is issued by a CRC (driver assessment center). These are our partner centers: the map shows the closest to you.",
  "Mapa de centros médicos, CDA y escuelas aliados": "Map of partner medical centers, inspection centers and schools",
  "Centro médico": "Medical center",
  "Escuela": "School",
  "Escuela {n}": "{n} driving school",
  "Categorías": "Categories",
  "Los más cercanos a {n}": "Closest to {n}",
  "Centros médicos aliados en Bogotá": "Partner medical centers in Bogotá",
  "Aún no hay centros médicos registrados.": "No medical centers yet.",
  "Escuelas de conducción aliadas": "Partner driving schools",
  "Saca tu licencia por primera vez o sube de categoría: moto (A2), carro (B1) y servicio público (C1).": "Get your first license or move up a category: motorcycle (A2), car (B1) and public service (C1).",
  "Agendar curso": "Book lessons",
  "Motos": "Motorcycles",
  "Carros y camionetas": "Cars and SUVs",
  "Servicio público": "Public service",
  "Motos hasta 125 cc": "Motorcycles up to 125 cc",
  "Camiones y buses": "Trucks and buses",
  "Tu trámite en 3 pasos": "Your paperwork in 3 steps",
  "Sin filas y sin vueltas: así de fácil es tener tu carro y tu licencia al día.": "No lines, no hassle: that’s how easy it is to keep your car and license up to date.",
  "Elige tu centro": "Choose your center",
  "El CDA, el centro médico o la escuela que te quede más cerca.": "The inspection center, medical center or school closest to you.",
  "Ver CDA aliados": "See partner centers",
  "Para el examen médico: tu cédula y gafas o lentes si los usas": "For the medical exam: your ID and glasses or contacts if you wear them",
  "En el centro": "At the center",
  "Paga en el CDA, el centro médico o la escuela": "Pay at the inspection center, medical center or school",
  "Agenda tu servicio en esta página": "Book your service on this page",
  "Llega al centro con tu código: ya quedó pago": "Arrive at the center with your code: it’s already paid",
  "Elige Sistecrédito al agendar": "Choose Sistecrédito when booking",
  "Llega al centro con tus documentos": "Arrive at the center with your documents",
  "Sales con tu trámite cargado al RUNT": "Leave with your paperwork uploaded to RUNT",
  "Categoría de licencia": "License category",
  "Agendar ahora": "Book now",
  "Tecnomecánica, examen médico y cursos de conducción con aliados en Bogotá y la Sabana.": "Vehicle inspection, medical exams and driving lessons with partners in Bogotá and the Sabana.",
  "CDA aliados": "Partner centers",
  "Bogotá y la Sabana": "Bogotá and the Sabana",
  "Lunes a sábado. El horario de cada centro se confirma al agendar.": "Monday to Saturday. Each center’s hours are confirmed when you book.",
  "¿Tienes dudas?": "Questions?",
  "Escríbenos por WhatsApp": "Message us on WhatsApp",
  "Escribir por WhatsApp": "Message us on WhatsApp",
  "Ingresar": "Sign in",
  "Ingresar al panel": "Admin sign in",
  "Ingresar al panel de administración": "Sign in to the admin panel",
};
