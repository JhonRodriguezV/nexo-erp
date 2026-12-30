import { firmar, motivoRechazo } from '@/lib/permisos';
import { ponePautas } from '@/lib/roles';
import { ahora, cuerpo, db, exigirSesion, Falla, ruta, transaccion, usuarios } from '@/lib/servidor';

export const dynamic = 'force-dynamic';
type Contexto = { params: Promise<{ id: string }> };
type Fila = { producto: string; flujo: string; revision: number; eliminado: string | null };
const leer = (id: string) => db().prepare('SELECT producto, flujo, revision, eliminado FROM proyectos WHERE id=?').get(id) as Fila | undefined;
const archivar = (id: string, revision: number, u: { id: string; name: string }, accion: string, producto: string, flujo: string, hora: string) =>
  db().prepare('INSERT INTO versiones (proyectoId, revision, usuarioId, usuario, accion, producto, flujo, creado) VALUES (?,?,?,?,?,?,?,?)').run(id, revision, u.id, u.name, accion, producto, flujo, hora);

export const PUT = ruta<Contexto>(async (req, { params }) => {
  const u = await exigirSesion(); const { id } = await params; const d = await cuerpo(req);
  const producto = d.producto as Record<string, unknown>; const flujo = d.flujo as Record<string, unknown>;
  if (!producto || !flujo || producto.id !== id || !/^[\w-]{1,80}$/.test(id) || !Array.isArray(producto.parts) || !Array.isArray(producto.workSteps) || !Array.isArray(flujo.history)) throw new Falla('El proyecto enviado no es válido.');
  return transaccion(() => {
    const fila = leer(id); const hora = ahora();
    if (fila?.eliminado) throw new Falla('Este proyecto fue eliminado.', 410);
    if ((fila?.revision ?? 0) !== d.revision) throw new Falla('Otra persona guardó cambios en este proyecto. Se cargó la versión más reciente; repite tu último cambio.', 409);
    const antes = fila ? { producto: JSON.parse(fila.producto), flujo: JSON.parse(fila.flujo) } : null;
    const motivo = motivoRechazo(u, antes, producto, flujo, (g) => usuarios().some((x) => x.id === g && x.active && ponePautas(x.role))); if (motivo) throw new Falla(motivo, 403);
    if (!antes) {
      // El código nunca se repite, aunque se haya eliminado el proyecto que lo tenía.
      const usados = (db().prepare('SELECT producto FROM proyectos').all() as { producto: string }[]).map((f) => Number(String(JSON.parse(f.producto).code).replace(/\D/g, '')) || 0);
      producto.code = `PR-${String(Math.max(23, ...usados) + 1).padStart(3, '0')}`;
    }
    flujo.history = firmar(u, antes?.flujo.history, flujo.history as unknown[], hora);
    if (producto.requirementChanges) producto.requirementChanges = firmar(u, antes?.producto.requirementChanges, producto.requirementChanges as unknown[], hora);
    const p = JSON.stringify(producto); const f = JSON.stringify(flujo); const revision = (fila?.revision ?? 0) + 1;
    if (fila) db().prepare('UPDATE proyectos SET producto=?, flujo=?, revision=? WHERE id=?').run(p, f, revision, id);
    else db().prepare('INSERT INTO proyectos (id, orden, producto, flujo, revision) SELECT ?, COALESCE(MAX(orden),0)+1, ?, ?, 1 FROM proyectos').run(id, p, f);
    archivar(id, revision, u, fila ? 'Guardado' : 'Creado', p, f, hora);
    return { producto, flujo, revision };
  });
});
export const DELETE = ruta<Contexto>(async (_req, { params }) => {
  const u = await exigirSesion(); const { id } = await params;
  if (u.role !== 'superadmin') throw new Falla('Solo el superusuario puede eliminar proyectos.', 403);
  transaccion(() => { const f = leer(id); if (!f || f.eliminado) return; const hora = ahora(); db().prepare('UPDATE proyectos SET eliminado=?, revision=revision+1 WHERE id=?').run(hora, id); archivar(id, f.revision + 1, u, 'Eliminado', f.producto, f.flujo, hora); });
});
