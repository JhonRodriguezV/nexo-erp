import { db, exigirSesion, ruta, usuarios } from '@/lib/servidor';

export const dynamic = 'force-dynamic';
export const GET = ruta(async () => {
  const yo = await exigirSesion();
  const filas = db().prepare('SELECT producto, flujo, revision FROM proyectos WHERE eliminado IS NULL ORDER BY orden').all() as { producto: string; flujo: string; revision: number }[];
  return { yo, usuarios: usuarios(), proyectos: filas.map((f) => ({ producto: JSON.parse(f.producto), flujo: JSON.parse(f.flujo), revision: f.revision })) };
});
