// Reemplaza los datos de NEXO por los de una copia dejada en /datos/copia.
// Primero comprueba que la copia sirva; lo actual solo se borra cuando la copia ya quedó en su sitio.
import { chownSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const datos = process.env.NEXO_DATOS ?? '/datos'; const copia = join(datos, 'copia'); const viejo = join(datos, 'reemplazado');
const parar = (texto) => { rmSync(copia, { recursive: true, force: true }); console.log(`${texto} No se cambió nada.`); process.exit(1); };
if (!existsSync(join(copia, 'nexo.db'))) parar('No encontramos una copia de NEXO en esa carpeta.');
let proyectos = 0;
try {
  const base = new DatabaseSync(join(copia, 'nexo.db'));
  if (base.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') throw new Error('dañada');
  proyectos = base.prepare('SELECT count(*) AS n FROM proyectos WHERE eliminado IS NULL').get().n; base.close();
} catch { parar('La copia está dañada o incompleta.'); }

rmSync(viejo, { recursive: true, force: true }); mkdirSync(viejo);
for (const n of ['nexo.db', 'nexo.db-wal', 'nexo.db-shm', 'archivos']) if (existsSync(join(datos, n))) renameSync(join(datos, n), join(viejo, n));
for (const n of readdirSync(copia)) if (['nexo.db', 'nexo.db-wal', 'nexo.db-shm', 'archivos'].includes(n)) renameSync(join(copia, n), join(datos, n));
const { uid, gid } = statSync(datos);
const entregar = (r) => { chownSync(r, uid, gid); if (statSync(r).isDirectory()) for (const n of readdirSync(r)) entregar(join(r, n)); };
for (const n of ['nexo.db', 'nexo.db-wal', 'nexo.db-shm', 'archivos']) if (existsSync(join(datos, n))) entregar(join(datos, n));
rmSync(copia, { recursive: true, force: true }); rmSync(viejo, { recursive: true, force: true });
console.log(`Copia restaurada: ${proyectos === 1 ? '1 proyecto' : `${proyectos} proyectos`}.`);
