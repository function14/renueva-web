// Validaciones compartidas por las rutas públicas y las del panel.
export class ErrorNegocio extends Error {
  constructor(mensaje, estado = 400) {
    super(mensaje);
    this.estado = estado;
  }
}

export const texto = (v, max = 200) => String(v ?? '').trim().slice(0, max);
export const numero = (v) => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
export const CATEGORIAS = ['moto', 'liviano', 'pesado'];
export const PAGOS = ['enLinea', 'sistecredito', 'addi', 'enSede'];
export const ESTADOS = ['nueva', 'confirmada', 'atendida', 'cancelada'];

// Placas colombianas: carro ABC123, moto ABC12D; otras (remolques, diplomáticas) pasan si tienen 5 o 6 caracteres.
export const placaValida = (p) => /^[A-Z0-9]{5,6}$/.test(p);
export const limpiarPlaca = (p) => texto(p, 10).toUpperCase().replace(/[^A-Z0-9]/g, '');

export function exigir(cond, mensaje) {
  if (!cond) throw new ErrorNegocio(mensaje);
}
