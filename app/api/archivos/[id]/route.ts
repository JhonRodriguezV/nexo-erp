import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { rename, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as FlujoNode } from 'node:stream/web';
import { ahora, CARPETA_ARCHIVOS, db, exigirSesion, Falla, ruta } from '@/lib/servidor';

export const dynamic = 'force-dynamic';
type Contexto = { params: Promise<{ id: string }> };
const MAX = 500 * 1024 * 1024;
const idValido = (id: string) => { if (!/^[\w-]{1,80}$/.test(id)) throw new Falla('Archivo no válido.'); return id; };

export const PUT = ruta<Contexto>(async (req, { params }) => {
  const u = await exigirSesion(); if (u.role === 'viewer') throw new Falla('Tu perfil es de solo consulta.', 403);
  const id = idValido((await params).id); const nombre = (new URL(req.url).searchParams.get('nombre') ?? '').slice(0, 180);
  // Las emisiones de ingeniería van en ZIP; la evidencia de una prueba puede ser una foto, un PDF o cualquier otro archivo.
  if (!nombre || !req.body) throw new Falla('Selecciona un archivo.');
  if (!id.startsWith('evidencia-') && !nombre.toLowerCase().endsWith('.zip')) throw new Falla('Selecciona un archivo .zip.');
  if (db().prepare('SELECT 1 FROM archivos WHERE id=?').get(id)) throw new Falla('Ese archivo ya existe.', 409);
  const destino = join(CARPETA_ARCHIVOS, id); const temporal = `${destino}.${crypto.randomUUID()}.parcial`; let bytes = 0; const huella = createHash('sha256');
  const contar = new Transform({ transform(parte: Buffer, _c, listo) { bytes += parte.length; huella.update(parte); listo(bytes > MAX ? new Falla('El archivo pesa más de 500 MB.', 413) : null, parte); } });
  try { await pipeline(Readable.fromWeb(req.body as unknown as FlujoNode), contar, createWriteStream(temporal)); if (!bytes) throw new Falla('El archivo está vacío.'); await rename(temporal, destino); } catch (e) { await rm(temporal, { force: true }); throw e; }
  db().prepare('INSERT INTO archivos (id, nombre, bytes, usuarioId, creado, sha256) VALUES (?,?,?,?,?,?)').run(id, nombre, bytes, u.id, ahora(), huella.digest('hex'));
});
export const GET = ruta<Contexto>(async (_req, { params }) => {
  await exigirSesion(); const id = idValido((await params).id);
  const f = db().prepare('SELECT nombre FROM archivos WHERE id=?').get(id) as { nombre: string } | undefined; if (!f) throw new Falla('Este archivo no está disponible.', 404);
  const camino = join(CARPETA_ARCHIVOS, id); const { size } = await stat(camino);
  return new Response(Readable.toWeb(createReadStream(camino)) as unknown as ReadableStream, { headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(size), 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(f.nombre)}`, 'Cache-Control': 'private, no-store' } });
});
