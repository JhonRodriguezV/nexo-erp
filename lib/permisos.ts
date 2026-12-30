// Reglas que el servidor revisa antes de guardar un proyecto. La pantalla ya oculta lo que
// cada perfil no puede hacer; esto evita que alguien se lo salte.
import { ponePautas, dirigeProyectos, puedeAprobar } from './roles';
import type { Usuario } from './servidor';

/* eslint-disable @typescript-eslint/no-explicit-any -- compara documentos completos, campo por campo */
type Doc = any;
const igual = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const DECISION = ['approval', 'approvedById', 'approvedBy', 'approvedAt', 'approvalComment'];
const porId = (filas: Doc[] = []) => new Map<string, Doc>(filas.map((f) => [f.id, f]));
const verificado = (paso: Doc) => !!paso?.checklist?.find((c: Doc) => c.id === 'verification')?.done;

export function motivoRechazo(u: Usuario, antes: { producto: Doc; flujo: Doc } | null, producto: Doc, flujo: Doc, esGerencia: (id: string) => boolean): string | null {
  const dirige = dirigeProyectos(u.role);
  if (u.role === 'viewer') return 'Tu perfil es de solo consulta.';
  const trabajo = [flujo.tasks, flujo.tests, flujo.revisions, producto.workSteps].some((l) => (l ?? []).length);
  if (producto.briefPending && trabajo) return 'Primero el gerente debe poner las pautas del proyecto.';
  if (!antes) {
    if (!dirige) return 'Tu perfil no puede crear proyectos.';
    if (trabajo) return 'Un proyecto nuevo empieza vacío.';
    if (ponePautas(u.role)) return producto.managerId === u.id ? null : 'El proyecto debe quedar a nombre de quien pone las pautas.';
    if (!producto.briefPending || (producto.requirements ?? []).length) return 'Las pautas las pone un gerente o director.';
    if (producto.coordinatorId !== u.id) return 'El proyecto que creas queda a tu cargo.';
    return esGerencia(producto.managerId) ? null : 'Elige el gerente o director que pondrá las pautas.';
  }
  const a = antes.producto; const f = antes.flujo;

  // Los registros crecen, nunca se reescriben.
  for (const [nombre, viejos, nuevos] of [['histórico', f.history, flujo.history], ['registro de cambios', a.requirementChanges, producto.requirementChanges]] as [string, Doc[], Doc[]][]) {
    const mapa = porId(nuevos);
    if ((viejos ?? []).some((v) => !igual(v, mapa.get(v.id)))) return `El ${nombre} no se puede modificar ni borrar.`;
  }
  // Emisiones: se agregan a nombre propio y por aprobar; después solo se les puede poner la decisión de otra persona.
  const emitidas = porId(flujo.revisions); const conocidas = porId(f.revisions);
  for (const v of f.revisions ?? []) {
    const n = emitidas.get(v.id); if (!n) return 'Las emisiones no se pueden borrar.';
    if (igual(v, n)) continue;
    const sinDecision = (e: Doc) => Object.entries(e).filter(([c]) => !DECISION.includes(c));
    if (v.approval !== 'Por aprobar' || !['Aprobada', 'Devuelta'].includes(n.approval) || !igual(sinDecision(v), sinDecision(n))) return 'Una emisión registrada no se puede modificar.';
    if (!puedeAprobar(u, a.coordinatorId, v.authorId) || n.approvedById !== u.id || n.approvedBy !== u.name) return v.authorId === u.id ? 'Tú hiciste esta emisión. Debe aprobarla otra persona.' : 'La aprueba el coordinador del proyecto o la gerencia.';
  }
  for (const n of flujo.revisions ?? []) if (!conocidas.has(n.id) && (n.approval !== 'Por aprobar' || n.authorId !== u.id || n.author !== u.name)) return 'Una emisión nueva debe quedar a tu nombre y por aprobar.';
  // Los resultados de cada prueba se agregan a nombre propio y no se reescriben.
  const pruebasNuevas = porId(flujo.tests);
  for (const t of f.tests ?? []) { const r = porId(pruebasNuevas.get(t.id)?.results); if ((t.results ?? []).some((v: Doc) => !igual(v, r.get(v.id)))) return 'Los resultados de una prueba no se pueden modificar ni borrar.'; }
  const pruebasViejas = porId(f.tests);
  for (const t of flujo.tests ?? []) { const v = pruebasViejas.get(t.id); const r = porId(v?.results); if ((t.results ?? []).some((n: Doc) => !r.has(n.id) && (n.byId !== u.id || n.by !== u.name))) return 'Un resultado nuevo debe quedar a tu nombre.'; }
  // Una alerta de revisión solo se levanta con una emisión recién aprobada.
  const tareasNuevas = porId(flujo.tasks);
  for (const t of f.tasks ?? []) { const n = tareasNuevas.get(t.id); if (t.reviewStatus && n && !n.reviewStatus && ![...emitidas.values()].some((v) => v.taskId === t.id && v.approval === 'Aprobada' && conocidas.get(v.id)?.approval === 'Por aprobar')) return 'La alerta se levanta al aprobar una nueva emisión.'; }
  if (!igual(a.managerId, producto.managerId)) return 'No se puede cambiar quién pidió el proyecto.';
  const coordina = a.coordinatorId ? u.id === a.coordinatorId : dirige;
  if (producto.completionApprovedAt && !a.completionApprovedAt && !coordina) return 'Solo el coordinador asignado puede cerrar el proyecto.';
  const pasos = porId(a.workSteps);
  if ((producto.workSteps ?? []).some((p: Doc) => verificado(p) && !verificado(pasos.get(p.id)) && !coordina)) return 'Solo el coordinador del proyecto puede verificar la fabricación.';
  if (!ponePautas(u.role) && ['requirements', 'briefPending', 'objective', 'client', 'failureImpact', 'priorDesign', 'coordinatorId', 'resources', 'clientInvolved'].some((c) => !igual(a[c], producto[c]))) return 'Las pautas las pone un gerente o director.';
  if (producto.briefPending && !a.briefPending) return 'Las pautas ya estaban definidas.';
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
  if ((flujo.revisions ?? []).some((r: Doc) => !conocidas.has(r.id) && tareas.get(r.taskId)?.owner !== u.name)) return 'Solo el responsable o un coordinador puede emitir este resultado.';
  return null;
}

/** El servidor firma cada registro nuevo con la persona real y su propia hora. */
export function firmar(u: Usuario, anterior: Doc[] = [], nuevo: Doc[] = [], hora: string): Doc[] {
  const viejos = porId(anterior);
  return nuevo.map((h) => viejos.get(h.id) ?? { ...h, date: hora, by: u.name });
}
