// Cálculo de la próxima revisión técnico-mecánica (Decreto 019 de 2012, art. 202):
// - carros particulares nuevos: primera revisión al cumplir 5 años de matriculados;
// - motos y vehículos de servicio público: al cumplir 2 años;
// - después, cada año contado desde la última revisión.
// Se usa en el navegador y en las pruebas (no depende del DOM).

const DIA = 24 * 60 * 60 * 1000;

export function leerFecha(texto) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto || '');
  if (!m) return null;
  const f = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return f.getUTCMonth() === +m[2] - 1 ? f : null;
}

export const aTexto = (f) => f.toISOString().slice(0, 10);

function sumarAnios(f, n) {
  const r = new Date(Date.UTC(f.getUTCFullYear() + n, f.getUTCMonth(), f.getUTCDate()));
  // 29 de febrero en un año no bisiesto → 28 de febrero.
  if (r.getUTCMonth() !== f.getUTCMonth()) r.setUTCDate(0);
  return r;
}

// Placas de moto: tres letras, dos números y una letra (ABC12D).
export const pareceMoto = (placa) => /^[A-Z]{3}\d{2}[A-Z]$/.test(placa);

export function aniosParaPrimera(categoria, publico) {
  return categoria === 'moto' || publico ? 2 : 5;
}

// Devuelve { estado, fecha, dias } o null si faltan datos.
//   estado: 'no-aplica' (aún no le toca la primera), 'al-dia', 'pronto' (≤ 30 días), 'vencida',
//           'falta-ultima' (ya le tocaba y no sabemos cuándo fue la última).
export function proximaRevision({ categoria, publico = false, matricula, ultima, hoy = new Date() }) {
  const inicio = leerFecha(matricula);
  if (!inicio || !categoria) return null;
  const hoyUTC = new Date(Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()));
  const primera = sumarAnios(inicio, aniosParaPrimera(categoria, publico));
  const ultimaF = leerFecha(ultima);

  let vence;
  if (ultimaF && ultimaF >= inicio) vence = sumarAnios(ultimaF, 1);
  else if (primera > hoyUTC) vence = primera;
  else return { estado: 'falta-ultima', fecha: aTexto(primera), dias: Math.round((primera - hoyUTC) / DIA) };

  const dias = Math.round((vence - hoyUTC) / DIA);
  const estado = !ultimaF && vence === primera ? (dias <= 30 ? 'pronto' : 'no-aplica')
    : dias < 0 ? 'vencida' : dias <= 30 ? 'pronto' : 'al-dia';
  return { estado, fecha: aTexto(vence), dias };
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export function fechaLarga(texto) {
  const f = leerFecha(texto);
  return f ? `${f.getUTCDate()} de ${MESES[f.getUTCMonth()]} de ${f.getUTCFullYear()}` : '';
}

// Distancia en km entre dos puntos (fórmula del haversine).
export function distanciaKm(a, b) {
  const rad = (g) => (g * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}
