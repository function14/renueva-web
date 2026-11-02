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
crearApp().listen(PUERTO, () => {
  console.log(`\n  CDA Auto Más listo en http://localhost:${PUERTO}`);
  console.log(`  Panel:            http://localhost:${PUERTO}/admin\n`);
});
