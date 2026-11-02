import test from 'node:test';
import assert from 'node:assert/strict';
import { distanciaKm, pareceMoto, proximaRevision } from '../public/js/rtm.js';

const hoy = new Date(2026, 10, 1); // 1 de noviembre de 2026

test('carro particular nuevo: primera revisión a los 5 años', () => {
  const r = proximaRevision({ categoria: 'liviano', matricula: '2023-03-10', hoy });
  assert.equal(r.fecha, '2028-03-10');
  assert.equal(r.estado, 'no-aplica');
});

test('moto: primera revisión a los 2 años', () => {
  const r = proximaRevision({ categoria: 'moto', matricula: '2025-01-15', hoy });
  assert.equal(r.fecha, '2027-01-15');
});

test('servicio público: a los 2 años aunque sea carro', () => {
  const r = proximaRevision({ categoria: 'liviano', publico: true, matricula: '2025-06-01', hoy });
  assert.equal(r.fecha, '2027-06-01');
});

test('con última revisión: vence un año después', () => {
  const r = proximaRevision({ categoria: 'liviano', matricula: '2015-02-01', ultima: '2026-11-20', hoy });
  assert.equal(r.fecha, '2027-11-20');
  assert.equal(r.estado, 'al-dia');
});

test('vencida y próxima a vencer', () => {
  assert.equal(proximaRevision({ categoria: 'moto', matricula: '2018-05-01', ultima: '2025-10-01', hoy }).estado, 'vencida');
  assert.equal(proximaRevision({ categoria: 'moto', matricula: '2018-05-01', ultima: '2025-11-20', hoy }).estado, 'pronto');
});

test('ya le tocaba y no sabemos la última: pide la fecha', () => {
  assert.equal(proximaRevision({ categoria: 'liviano', matricula: '2010-01-01', hoy }).estado, 'falta-ultima');
});

test('29 de febrero pasa a 28 en año no bisiesto', () => {
  assert.equal(proximaRevision({ categoria: 'liviano', matricula: '2010-01-01', ultima: '2024-02-29', hoy }).fecha, '2025-02-28');
});

test('fechas inválidas no rompen nada', () => {
  assert.equal(proximaRevision({ categoria: 'liviano', matricula: '2026-02-31', hoy }), null);
  assert.equal(proximaRevision({ categoria: '', matricula: '2020-01-01', hoy }), null);
});

test('placas de moto y distancia', () => {
  assert.ok(pareceMoto('ABC12D'));
  assert.ok(!pareceMoto('ABC123'));
  const km = distanciaKm({ lat: 4.6560, lng: -74.0745 }, { lat: 4.7955, lng: -74.0435 });
  assert.ok(km > 15 && km < 17, `distancia ${km}`);
});
