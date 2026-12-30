// Reúne la evidencia de un proyecto según el numeral 8.3 de ISO 9001:2026.
// La usan la pantalla de auditoría, el informe PDF y la carpeta ZIP, para que los tres digan lo mismo.
/* eslint-disable @typescript-eslint/no-explicit-any -- lee el documento completo del proyecto */
type Doc = any;
export type Punto = { texto: string; ok: boolean; detalle: string };
export type Numeral = { numeral: string; nombre: string; puntos: Punto[] };
export type FilaMatriz = { codigo: string; pauta: string; investigaciones: string; fabricaciones: string; pruebas: string; resultado: string; ok: boolean };
export type Evidencia = { id: string; carpeta: string; nombre: string; origen: string; autor: string; fecha: string };
export type ResultadoPrueba = { id: string; date: string; byId: string; by: string; outcome: 'Cumple' | 'No cumple'; note: string; participants?: string; evidenceId?: string; evidenceName?: string };

const lista = (v: unknown): Doc[] => (Array.isArray(v) ? v : []);
export const fechaCorta = (f?: string) => (f ? new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Bogota' }).format(new Date(f.length === 10 ? `${f}T12:00:00-05:00` : f)) : 'Sin fecha');
export const fechaHora = (f?: string) => (f ? `${fechaCorta(f)}, ${new Intl.DateTimeFormat('es-CO', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Bogota' }).format(new Date(f))}` : 'Sin fecha');
export const textoPauta = (r: Doc) => (r.kind === 'no_debe' ? `No debe: ${r.text}` : r.text);
export const tipoPauta = (r: Doc) => (r.kind === 'debe' ? 'Debe' : r.kind === 'no_debe' ? 'No debe' : 'Norma');
export const tipoPrueba = (t: Doc) => (t.kind === 'Validación' ? 'Validación' : 'Verificación');
const verificada = (p: Doc) => !!lista(p.checklist).find((c) => c.id === 'verification')?.done;
export const estadoEmision = (r: Doc) => r.approval ?? 'Sin aprobador';

/** Resultados de una prueba, incluidos los guardados antes de llevar este registro. */
export function resultadosDe(t: Doc): ResultadoPrueba[] {
  const filas: ResultadoPrueba[] = lista(t.results); const conocidas = new Set(filas.map((r) => r.date));
  const viejas = lista(t.failureReports).filter((r) => !conocidas.has(r.createdAt)).map((r): ResultadoPrueba => ({ id: r.id, date: r.createdAt, byId: '', by: r.createdBy, outcome: 'No cumple', note: r.summary }));
  if (t.status === 'Aprobada' && !filas.some((r) => r.outcome === 'Cumple')) viejas.push({ id: `${t.id}-anterior`, date: t.completedAt, byId: '', by: t.owner, outcome: 'Cumple', note: t.resultNote || 'Sin observación registrada' });
  return [...filas, ...viejas].sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''));
}

export function auditar(producto: Doc, flujo: Doc, personas: { id: string; name: string }[]) {
  const nombre = (id?: string) => personas.find((p) => p.id === id)?.name ?? '';
  const pautas = lista(producto.requirements).filter((r) => r.active); const cambios = lista(producto.requirementChanges);
  const investigaciones = lista(flujo.tasks).filter((t) => t.stage === 'investigacion'); const emisiones = lista(flujo.revisions); const pasos = lista(producto.workSteps); const pruebas = lista(flujo.tests);
  const emisionesDe = (id: string) => emisiones.filter((r) => r.taskId === id); const aprobadas = (id: string) => emisionesDe(id).filter((r) => r.approval === 'Aprobada'); const terminada = (t: Doc) => !t.reviewStatus && emisionesDe(t.id).some((r) => !r.approval || r.approval === 'Aprobada');
  const de = (hechos: number, total: number, uno: string, varios: string) => (total ? `${hechos} de ${total} ${total === 1 ? uno : varios}` : `Sin ${varios}`);
  const cuenta = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;
  const punto = (texto: string, ok: boolean, detalle: string): Punto => ({ texto, ok, detalle });

  const matriz: FilaMatriz[] = pautas.map((r) => {
    const suyas = pruebas.filter((t) => lista(t.requirementIds).includes(r.id)); const invs = investigaciones.filter((i) => suyas.some((t) => lista(t.researchTaskIds).includes(i.id))); const fabs = pasos.filter((p) => suyas.some((t) => lista(t.workStepIds).includes(p.id)));
    const ok = suyas.length > 0 && suyas.every((t) => t.status === 'Aprobada'); const ultimo = suyas.flatMap(resultadosDe).at(-1);
    return { codigo: r.code, pauta: textoPauta(r), investigaciones: invs.map((i) => i.title).join('; ') || 'Sin vincular', fabricaciones: fabs.map((p) => p.name).join('; ') || 'Sin vincular', pruebas: suyas.map((t) => t.title).join('; ') || 'Sin prueba', resultado: ok ? `Cumple. ${ultimo?.note ?? ''}`.trim() : suyas.some((t) => t.status === 'Fallida') ? 'No cumple, en corrección' : 'Pendiente', ok };
  });

  const comprobadas = matriz.filter((m) => m.ok).length; const conArchivo = investigaciones.filter((i) => emisionesDe(i.id).some((r) => r.status === 'OK' && (!r.approval || r.approval === 'Aprobada'))).length;
  const validaciones = pruebas.filter((t) => tipoPrueba(t) === 'Validación'); const responsables = [...investigaciones.map((t) => t.owner), ...pasos.map((p) => p.owner), ...pruebas.map((t) => t.owner)]; const normas = pautas.filter((r) => r.kind === 'norma');
  const incompletos = cambios.filter((c) => !c.reason || !c.impact).length;
  const numerales: Numeral[] = [
    { numeral: '8.3.2', nombre: 'Planificación', puntos: [
      punto('Autoridad definida', !!nombre(producto.managerId) && !!nombre(producto.coordinatorId), `Gerencia: ${nombre(producto.managerId) || 'sin registrar'}. Coordinación: ${nombre(producto.coordinatorId) || 'sin registrar'}.`),
      punto('Fechas planificadas', !!producto.startDate && !!producto.targetDate, `Del ${fechaCorta(producto.startDate)} al ${fechaCorta(producto.targetDate)}.`),
      punto('Actividades con responsable', responsables.length > 0 && responsables.every(Boolean), `${cuenta(responsables.filter(Boolean).length, 'actividad', 'actividades')} con responsable y fecha.`),
      punto('Recursos necesarios', !!producto.resources, producto.resources || 'Sin indicar.'),
      punto('Participación del cliente', typeof producto.clientInvolved === 'boolean', typeof producto.clientInvolved === 'boolean' ? (producto.clientInvolved ? 'Participa en revisiones o pruebas.' : 'Se definió que no participa.') : 'Sin definir.'),
    ] },
    { numeral: '8.3.3', nombre: 'Entradas', puntos: [
      punto('Requisitos definidos por la gerencia', pautas.some((r) => r.kind !== 'norma'), `${cuenta(pautas.filter((r) => r.kind !== 'norma').length, 'pauta', 'pautas')} de función y restricciones.`),
      punto('Normas y requisitos legales', !producto.briefPending && pautas.length > 0, normas.length ? normas.map((r) => r.text).join('; ') : pautas.length ? 'Se confirmó que no aplica ninguna.' : 'Sin definir.'),
      punto('Consecuencias de una falla', !!producto.failureImpact, producto.failureImpact || 'Sin definir.'),
      punto('Diseños anteriores considerados', !producto.briefPending && !!producto.objective, producto.priorDesign || 'No se indicó ninguno.'),
    ] },
    { numeral: '8.3.4', nombre: 'Controles', puntos: [
      punto('Resultados revisados por otra persona', investigaciones.length > 0 && investigaciones.every((i) => !i.reviewStatus && aprobadas(i.id).length > 0), de(investigaciones.filter((i) => !i.reviewStatus && aprobadas(i.id).length > 0).length, investigaciones.length, 'investigación aprobada', 'investigaciones aprobadas')),
      punto('Piezas verificadas', pasos.length > 0 && pasos.every(verificada), de(pasos.filter(verificada).length, pasos.length, 'fabricación verificada', 'fabricaciones verificadas')),
      punto('Verificación de cada pauta', matriz.length > 0 && comprobadas === matriz.length, de(comprobadas, matriz.length, 'pauta comprobada', 'pautas comprobadas')),
      punto('Validación en uso real', validaciones.some((t) => t.status === 'Aprobada'), validaciones.length ? de(validaciones.filter((t) => t.status === 'Aprobada').length, validaciones.length, 'validación aprobada', 'validaciones aprobadas') : 'Falta una prueba de tipo Validación.'),
      punto('Problemas resueltos', !investigaciones.some((i) => i.reviewStatus) && !pruebas.some((t) => t.status === 'Fallida'), `${cuenta(pruebas.reduce((n, t) => n + lista(t.failureReports).length, 0), 'falla reportada', 'fallas reportadas')}, ${pruebas.filter((t) => t.status === 'Fallida').length} sin resolver.`),
    ] },
    { numeral: '8.3.5', nombre: 'Salidas', puntos: [
      punto('Cada investigación tiene su resultado', investigaciones.length > 0 && investigaciones.every(terminada), de(investigaciones.filter(terminada).length, investigaciones.length, 'investigación con resultado', 'investigaciones con resultado')),
      punto('Archivos de ingeniería guardados', investigaciones.length > 0 && conArchivo === investigaciones.length, de(conArchivo, investigaciones.length, 'investigación con archivo', 'investigaciones con archivo')),
      punto('Criterios de aceptación', pruebas.length > 0 && pruebas.every((t) => !!t.description), `${cuenta(pruebas.filter((t) => t.description).length, 'prueba', 'pruebas')} con objetivo y criterio escritos.`),
      punto('Cierre aprobado por el coordinador', !!producto.completionApprovedAt, producto.completionApprovedAt ? `${producto.completionApprovedBy}, ${fechaCorta(producto.completionApprovedAt)}.` : 'El proyecto sigue abierto.'),
    ] },
    { numeral: '8.3.6', nombre: 'Cambios', puntos: [
      punto('Cambios con motivo, impacto y autorización', incompletos === 0, cambios.length ? `${cuenta(cambios.length, 'cambio', 'cambios')}; ${incompletos} sin motivo o impacto.` : 'No hubo cambios en las pautas.'),
    ] },
  ];

  // ---------- Archivos ----------
  const evidencias: Evidencia[] = [
    ...emisiones.filter((r) => r.status === 'OK').map((r): Evidencia => { const t = investigaciones.find((i) => i.id === r.taskId); return { id: r.id, carpeta: `02-Investigaciones/${t?.title ?? 'Investigación'}`, nombre: `${r.revision}-${r.fileName}`, origen: `${t?.title ?? ''}, emisión ${r.revision} (${estadoEmision(r)})`, autor: r.author ?? t?.owner ?? '', fecha: r.createdAt }; }),
    ...pruebas.flatMap((t) => resultadosDe(t).filter((r) => r.evidenceId).map((r, i): Evidencia => ({ id: r.evidenceId!, carpeta: `03-Pruebas/${t.title}`, nombre: `${String(i + 1).padStart(2, '0')}-${r.outcome === 'Cumple' ? 'Cumple' : 'No-cumple'}-${r.evidenceName}`, origen: `${t.title}, ${r.outcome.toLowerCase()}`, autor: r.by, fecha: r.date }))),
  ];
  const faltantes = numerales.flatMap((n) => n.puntos.filter((p) => !p.ok).map((p) => `${n.numeral} ${p.texto}`));
  return { numerales, matriz, evidencias, faltantes, pautas, cambios, investigaciones, emisiones, pasos, pruebas, gerente: nombre(producto.managerId), coordinador: nombre(producto.coordinatorId) };
}
export type Auditoria = ReturnType<typeof auditar>;
