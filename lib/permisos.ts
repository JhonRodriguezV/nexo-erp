// Reglas que el servidor revisa antes de guardar un proyecto. La pantalla ya oculta lo que
// cada perfil no puede hacer; esto evita que alguien se lo salte.
import type { Usuario } from './servidor';

/* eslint-disable @typescript-eslint/no-explicit-any -- compara documentos completos, campo por campo */
type Doc = any;
const igual = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const porId = (filas: Doc[] = []) => new Map<string, Doc>(filas.map((f) => [f.id, f]));
const verificado = (paso: Doc) => !!paso?.checklist?.find((c: Doc) => c.id === 'verification')?.done;

export function motivoRechazo(u: Usuario, antes: { producto: Doc; flujo: Doc } | null, producto: Doc, flujo: Doc): string | null {
  const dirige = u.role === 'superadmin' || u.role === 'coordinator';
  if (u.role === 'viewer') return 'Tu perfil es de solo consulta.';
  if (!antes) return dirige ? null : 'Tu perfil no puede crear proyectos.';
  const a = antes.producto; const f = antes.flujo;

  // Los registros crecen, nunca se reescriben.
  for (const [nombre, viejos, nuevos] of [['histórico', f.history, flujo.history], ['registro de emisiones', f.revisions, flujo.revisions], ['registro de cambios', a.requirementChanges, producto.requirementChanges]] as [string, Doc[], Doc[]][]) {
    const mapa = porId(nuevos);
    if ((viejos ?? []).some((v) => !igual(v, mapa.get(v.id)))) return `El ${nombre} no se puede modificar ni borrar.`;
  }
  const coordina = a.coordinatorId ? u.id === a.coordinatorId : dirige;
  if (producto.completionApprovedAt && !a.completionApprovedAt && !coordina) return 'Solo el coordinador asignado puede cerrar el proyecto.';
  const pasos = porId(a.workSteps);
  if ((producto.workSteps ?? []).some((p: Doc) => verificado(p) && !verificado(pasos.get(p.id)) && !coordina)) return 'Solo el coordinador del proyecto puede verificar la fabricación.';
  if (u.role !== 'superadmin' && !igual(a.requirements, producto.requirements)) return 'Solo el superusuario puede cambiar el encargo.';
  if (dirige) return null;

  // Colaborador: trabaja en lo suyo, no cambia el plan.
  for (const c of ['id', 'code', 'name', 'quantity', 'startDate', 'targetDate', 'budget', 'coordinatorId', 'objective', 'client', 'failureImpact', 'priorDesign']) if (!igual(a[c], producto[c])) return 'Tu perfil no puede cambiar los datos del proyecto.';
  const nuevosPasos = porId(producto.workSteps);
  if (nuevosPasos.size !== pasos.size) return 'Tu perfil no puede agregar ni quitar fabricaciones.';
  for (const [id, p] of pasos) {
    const n = nuevosPasos.get(id); if (!n) return 'Tu perfil no puede quitar fabricaciones.';
    const reabierto = !igual(p, n) && (n.progress ?? 0) === 0 && (flujo.tests ?? []).some((t: Doc) => t.ownerId === u.id && t.status === 'Fallida' && t.failureReports?.[0]?.workStepIds?.includes(id));
    if (!igual(p, n) && p.ownerId !== u.id && p.owner !== u.name && !reabierto) return 'Solo el responsable o un coordinador puede actualizar esta fabricación.';
  }
  const partes = porId(producto.parts);
  if (partes.size !== (a.parts ?? []).length || (a.parts ?? []).some((p: Doc) => { const n = partes.get(p.id); return !n || ['name', 'provider', 'qtyPerUnit', 'overage', 'unitCost'].some((c) => !igual(p[c], n[c])); })) return 'Tu perfil solo puede actualizar el avance de las partes.';
  const tareas = porId(flujo.tasks); const pruebas = porId(flujo.tests);
  if (tareas.size !== (f.tasks ?? []).length || (f.tasks ?? []).some((t: Doc) => !tareas.has(t.id))) return 'Tu perfil no puede agregar ni quitar tareas.';
  if (pruebas.size !== (f.tests ?? []).length || (f.tests ?? []).some((t: Doc) => !pruebas.has(t.id))) return 'Tu perfil no puede agregar ni quitar pruebas.';
  if ((f.tests ?? []).some((t: Doc) => { const n = pruebas.get(t.id); return n.status !== t.status && (n.status === 'Aprobada' || n.status === 'Fallida') && t.ownerId !== u.id; })) return 'Solo el responsable o un coordinador puede registrar esta prueba.';
  const emisiones = porId(f.revisions);
  if ((flujo.revisions ?? []).some((r: Doc) => !emisiones.has(r.id) && tareas.get(r.taskId)?.owner !== u.name)) return 'Solo el responsable o un coordinador puede emitir este resultado.';
  return null;
}

/** El servidor firma cada registro nuevo con la persona real y su propia hora. */
export function firmar(u: Usuario, anterior: Doc[] = [], nuevo: Doc[] = [], hora: string): Doc[] {
  const viejos = porId(anterior);
  return nuevo.map((h) => viejos.get(h.id) ?? { ...h, date: hora, by: u.name });
}
