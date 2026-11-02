import { crearApp } from './app.js';
import { db, reiniciar } from './db.js';

if (process.argv.includes('--reiniciar')) {
  reiniciar();
  console.log('Datos de demostración recreados.');
  process.exit(0);
} else {
  db();
}

const PUERTO = Number(process.env.PORT) || 7095;
crearApp().listen(PUERTO, (err) => {
  // Express 5 entrega aquí el error si el puerto ya está ocupado (por ejemplo, la página ya estaba abierta).
  if (err) {
    console.error(err.code === 'EADDRINUSE'
      ? `\n  El puerto ${PUERTO} ya está en uso: la página probablemente ya está abierta en http://localhost:${PUERTO}\n`
      : err);
    process.exit(1);
  }
  console.log(`\n  CDA Auto Más listo en http://localhost:${PUERTO}`);
  console.log(`  Panel:            http://localhost:${PUERTO}/admin\n`);
});
