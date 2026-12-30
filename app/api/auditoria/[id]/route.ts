import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { ZipFile } from 'yazl';
import { auditar, fechaHora } from '@/lib/auditoria';
import { type ArchivoIndice, crearInforme } from '@/lib/informe';
import { CARPETA_ARCHIVOS, db, exigirSesion, Falla, ruta, usuarios } from '@/lib/servidor';

export const dynamic = 'force-dynamic';
const limpio = (t: string, max = 60) => { const v = t.normalize('NFC').replace(/[^\p{L}\p{N} ._-]/gu, '-').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, ''); if (v.length <= max) return v || 'sin-nombre'; const punto = v.lastIndexOf('.'); const ext = punto > 0 && v.length - punto <= 8 ? v.slice(punto) : ''; return v.slice(0, max - ext.length).trimEnd() + ext; };
const huella = async (camino: string) => { const h = createHash('sha256'); for await (const p of createReadStream(camino)) h.update(p as Buffer); return h.digest('hex'); };
/** Punto y coma y marca UTF-8: Excel en español lo abre en columnas. El apóstrofo evita que un texto se ejecute como fórmula. */
const csv = (filas: (string | number)[][]) => Buffer.from(`\uFEFF${filas.map((f) => f.map((c) => `"${(/^[=+\-@\t]/.test(String(c)) ? `'${c}` : String(c)).replaceAll('"', '""')}"`).join(';')).join('\r\n')}`);

export const GET = ruta<{ params: Promise<{ id: string }> }>(async (req, { params }) => {
  const yo = await exigirSesion(); const { id } = await params; const formato = new URL(req.url).searchParams.get('formato');
  const fila = db().prepare('SELECT producto, flujo FROM proyectos WHERE id=? AND eliminado IS NULL').get(id) as { producto: string; flujo: string } | undefined; if (!fila) throw new Falla('No encontramos ese proyecto.', 404);
  const producto = JSON.parse(fila.producto); const flujo = JSON.parse(fila.flujo); const a = auditar(producto, flujo, usuarios());

  const usadas = new Set<string>(); const guardados: { camino: string; ruta: string }[] = []; const indice: ArchivoIndice[] = [];
  for (const e of a.evidencias) {
    const base = `${e.carpeta.split('/').map((c) => limpio(c, 50)).join('/')}/${limpio(e.nombre)}`; let destino = base;
    for (let n = 2; usadas.has(destino.toLowerCase()); n++) destino = base.replace(/(\.[^./]*)?$/, `-${n}$1`);
    usadas.add(destino.toLowerCase());
    const registro = db().prepare('SELECT bytes, sha256 FROM archivos WHERE id=?').get(e.id) as { bytes: number; sha256: string } | undefined; const camino = join(CARPETA_ARCHIVOS, e.id);
    const existe = registro && /^[\w-]{1,80}$/.test(e.id) && (await stat(camino).then((s) => s.isFile(), () => false));
    if (!existe) { indice.push({ ruta: destino, origen: e.origen, autor: e.autor, fecha: e.fecha, bytes: registro?.bytes ?? 0, sha256: '', estado: 'No disponible' }); continue; }
    const sha256 = await huella(camino); const { size } = await stat(camino); guardados.push({ camino, ruta: destino });
    indice.push({ ruta: destino, origen: e.origen, autor: e.autor, fecha: e.fecha, bytes: registro.bytes, sha256, estado: size !== registro.bytes || (registro.sha256 && registro.sha256 !== sha256) ? 'Alterado' : registro.sha256 ? 'Íntegro' : 'Sin huella previa' });
  }
  const pdf = await crearInforme(producto, flujo, a, indice, yo.name); const nombre = limpio(`Expediente-${producto.code}-${producto.name}`.replace(/\s+/g, '-'), 80);
  const cabeceras = (tipo: string, ext: string) => ({ 'Content-Type': tipo, 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(`${nombre}.${ext}`)}`, 'Cache-Control': 'private, no-store' });
  if (formato === 'pdf') return new Response(new Uint8Array(pdf), { headers: cabeceras('application/pdf', 'pdf') });
  if (formato !== 'zip') throw new Falla('Elige PDF o ZIP.');

  const versiones = db().prepare('SELECT revision, usuario, accion, creado FROM versiones WHERE proyectoId=? ORDER BY id').all(id) as { revision: number; usuario: string; accion: string; creado: string }[];
  const zip = new ZipFile(); const poner = (b: Buffer, r: string) => zip.addBuffer(b, `${nombre}/${r}`);
  poner(pdf, `01-Informe-${producto.code}.pdf`);
  for (const g of guardados) zip.addFile(g.camino, `${nombre}/${g.ruta}`, { compress: !/\.(zip|jpe?g|png|pdf|mp4|docx|xlsx)$/i.test(g.ruta) });
  poner(csv([['Numeral', 'Tema', 'Punto', 'Evidencia', 'Estado'], ...a.numerales.flatMap((n) => n.puntos.map((p) => [n.numeral, n.nombre, p.texto, p.detalle, p.ok ? 'Registrado' : 'Falta']))]), '04-Registros/resumen-8.3.csv');
  poner(csv([['Código', 'Pauta', 'Investigación', 'Fabricación', 'Prueba', 'Resultado'], ...a.matriz.map((m) => [m.codigo, m.pauta, m.investigaciones, m.fabricaciones, m.pruebas, m.resultado])]), '04-Registros/matriz-de-pautas.csv');
  poner(csv([['Archivo', 'Corresponde a', 'Autor', 'Fecha', 'Bytes', 'Huella SHA-256', 'Estado'], ...indice.map((f) => [f.ruta, f.origen, f.autor, fechaHora(f.fecha), f.bytes, f.sha256, f.estado])]), '04-Registros/indice-de-archivos.csv');
  poner(csv([['Fecha', 'Persona', 'Registro'], ...[...flujo.history].reverse().map((h: { date: string; by?: string; text: string }) => [fechaHora(h.date), h.by ?? '', h.text])]), '04-Registros/historico.csv');
  poner(csv([['Versión', 'Fecha', 'Persona', 'Acción'], ...versiones.map((v) => [v.revision, fechaHora(v.creado), v.usuario, v.accion])]), '04-Registros/quien-guardo-cada-version.csv');
  zip.end();
  return new Response(Readable.toWeb(Readable.from(zip.outputStream)) as unknown as ReadableStream, { headers: cabeceras('application/zip', 'zip') });
});
