// Reglas del proceso de diseño y desarrollo. Las usan el servidor (para permitir o rechazar)
// y las pantallas (para mostrar solo lo que cada persona puede hacer).
import type { Diseno, Expediente, Pendiente, Pieza, Proyecto, Requisito, Usuario } from './tipos.ts';

type Quien = Pick<Usuario, 'id' | 'rol'>;

export const hoy = (ahora = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(ahora);
export const codigoProyecto = (p: Pick<Proyecto, 'numero'>) => `PR-${String(p.numero).padStart(3, '0')}`;

/** Un “no debe” siempre se lee con su “No debe”, para que nadie lo entienda al revés. */
export const textoDe = (r: Pick<Requisito, 'clase' | 'texto'>) => (r.clase === 'no_debe' ? `No debe: ${r.texto}` : r.texto);
export const cuantos = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

// ---------- Personas ----------
export const esGerente = (u: Quien) => u.rol === 'gerente';
export const dirige = (u: Quien, p: Proyecto) => esGerente(u) || u.id === p.coordinadorId;
export const participa = (u: Quien) => u.rol !== 'consulta';

/** Nadie aprueba su propio trabajo: aprueba el coordinador o, si él es el autor, un gerente. */
export const puedeAprobar = (u: Quien, p: Proyecto, autorId: string) => dirige(u, p) && u.id !== autorId;
export const aprobadorDe = (p: Proyecto, autorId: string) => (autorId === p.coordinadorId ? p.gerenteId : p.coordinadorId);

// ---------- Estado de cada parte ----------
export const vigentes = (x: Expediente) => x.requisitos.filter((r) => r.vigente);
export const disenosVivos = (x: Expediente) => x.disenos.filter((d) => d.estado !== 'anulado');
export const piezasVivas = (x: Expediente) => x.piezas.filter((p) => p.estado !== 'anulada');
export const disenosDe = (x: Expediente, requisitoId: string) => disenosVivos(x).filter((d) => d.cubre.includes(requisitoId));
export const piezasDe = (x: Expediente, disenos: Diseno[]) => piezasVivas(x).filter((p) => disenos.some((d) => d.id === p.disenoId));
export const disenoDe = (x: Expediente, p: Pieza) => x.disenos.find((d) => d.id === p.disenoId);
export const sinDiseno = (x: Expediente) => vigentes(x).filter((r) => !disenosDe(x, r.id).length);
export const cambiosAbiertos = (x: Expediente) => x.cambios.filter((c) => c.estado === 'por_evaluar' || c.estado === 'por_autorizar');

/** La última prueba vigente manda. null = prueba en uso real. */
export const pruebaDe = (x: Expediente, requisitoId: string | null) =>
  x.pruebas.filter((p) => p.vigente && p.requisitoId === requisitoId).sort((a, b) => b.creado.localeCompare(a.creado))[0];

export type Situacion = 'cumple' | 'no_cumple' | 'lista' | 'espera';
export function situacion(x: Expediente, r: Requisito): { estado: Situacion; falta: string } {
  const prueba = pruebaDe(x, r.id);
  if (prueba?.resultado === 'cumple') return { estado: 'cumple', falta: '' };
  const pendiente = preparacion(x, r);
  // Si falló, sigue en rojo hasta que lo corregido vuelva a estar aprobado y verificado.
  if (prueba && pendiente.estado === 'espera') return { estado: 'no_cumple', falta: pendiente.falta };
  return pendiente;
}
function preparacion(x: Expediente, r: Requisito): { estado: Situacion; falta: string } {
  const disenos = disenosDe(x, r.id);
  if (!disenos.length) return { estado: 'espera', falta: 'Ningún diseño lo cubre todavía.' };
  const abierto = disenos.find((d) => d.estado !== 'aprobado');
  if (abierto) return { estado: 'espera', falta: `Falta aprobar el diseño “${abierto.titulo}”.` };
  const piezas = piezasDe(x, disenos);
  if (!piezas.length) return { estado: 'espera', falta: 'Falta agregar la pieza que se va a probar.' };
  const pieza = piezas.find((p) => p.estado !== 'verificada');
  if (pieza) return { estado: 'espera', falta: `Falta verificar la pieza “${pieza.nombre}”.` };
  return { estado: 'lista', falta: '' };
}
export const todoCumple = (x: Expediente) => vigentes(x).length > 0 && vigentes(x).every((r) => situacion(x, r).estado === 'cumple');

/** La prueba en uso real va al final, con todo aprobado, verificado y comprobado. */
export const listaUsoReal = (x: Expediente) =>
  pruebaDe(x, null)?.resultado !== 'cumple' && todoCumple(x) && disenosVivos(x).every((d) => d.estado === 'aprobado') && piezasVivas(x).every((p) => p.estado === 'verificada');

/** Lo que falta para cerrar, en palabras. Lista vacía = se puede cerrar. */
export function faltaParaCerrar(x: Expediente): string[] {
  const falta: string[] = [];
  if (sinDiseno(x).length) falta.push(cuantos(sinDiseno(x).length, 'requisito sin diseño', 'requisitos sin diseño'));
  const disenos = disenosVivos(x).filter((d) => d.estado !== 'aprobado').length;
  if (disenos) falta.push(cuantos(disenos, 'diseño sin aprobar', 'diseños sin aprobar'));
  if (!piezasVivas(x).length) falta.push('Agregar al menos una pieza del prototipo');
  const piezas = piezasVivas(x).filter((p) => p.estado !== 'verificada').length;
  if (piezas) falta.push(cuantos(piezas, 'pieza sin verificar', 'piezas sin verificar'));
  const pruebas = vigentes(x).filter((r) => situacion(x, r).estado !== 'cumple').length;
  if (pruebas) falta.push(cuantos(pruebas, 'requisito sin comprobar', 'requisitos sin comprobar'));
  if (pruebaDe(x, null)?.resultado !== 'cumple') falta.push('La prueba en uso real');
  if (cambiosAbiertos(x).length) falta.push(cuantos(cambiosAbiertos(x).length, 'cambio sin decidir', 'cambios sin decidir'));
  return falta;
}

// ---------- Ruta del proyecto ----------
export type Luz = 'lista' | 'actual' | 'corregir' | 'pendiente';
export interface Etapa { clave: 'encargo' | 'diseno' | 'prototipo' | 'pruebas' | 'cierre'; nombre: string; luz: Luz }
export function ruta(x: Expediente): Etapa[] {
  const { estado } = x.proyecto;
  const nombres = [['encargo', 'Encargo'], ['diseno', 'Diseño'], ['prototipo', 'Prototipo'], ['pruebas', 'Pruebas'], ['cierre', 'Cierre']] as const;
  if (estado === 'cerrado') return nombres.map(([clave, nombre]) => ({ clave, nombre, luz: 'lista' }));
  const disenos = disenosVivos(x);
  const piezas = piezasVivas(x);
  const encargo = !!x.proyecto.aceptado;
  const diseno = encargo && disenos.length > 0 && !sinDiseno(x).length && disenos.every((d) => d.estado === 'aprobado');
  const prototipo = diseno && piezas.length > 0 && piezas.every((p) => p.estado === 'verificada');
  const pruebas = prototipo && todoCumple(x) && pruebaDe(x, null)?.resultado === 'cumple';
  const listas = [encargo, diseno, prototipo, pruebas, false];
  const corregir = [
    estado === 'devuelto',
    disenos.some((d) => d.estado === 'por_corregir'),
    piezas.some((p) => p.estado === 'rehacer'),
    vigentes(x).some((r) => situacion(x, r).estado === 'no_cumple') || pruebaDe(x, null)?.resultado === 'no_cumple',
    false,
  ];
  const actual = listas.indexOf(false);
  return nombres.map(([clave, nombre], i) => ({ clave, nombre, luz: listas[i] ? 'lista' : corregir[i] ? 'corregir' : i === actual ? 'actual' : 'pendiente' }));
}
export function avance(x: Expediente): number {
  if (x.proyecto.estado === 'cerrado') return 100;
  if (!x.proyecto.aceptado) return 0;
  const parte = (hechos: number, total: number) => (total ? hechos / total : 0);
  const d = parte(disenosVivos(x).filter((i) => i.estado === 'aprobado').length, disenosVivos(x).length);
  const p = parte(piezasVivas(x).filter((i) => i.estado === 'verificada').length, piezasVivas(x).length);
  const r = parte(vigentes(x).filter((i) => situacion(x, i).estado === 'cumple').length + (pruebaDe(x, null)?.resultado === 'cumple' ? 1 : 0), vigentes(x).length + 1);
  return Math.min(95, Math.round(10 + d * 30 + p * 25 + r * 30));
}

// ---------- Piezas ----------
export const siguientePaso: Partial<Record<Pieza['estado'], { a: Pieza['estado']; boton: string }>> = {
  por_iniciar: { a: 'fabricando', boton: 'Empezar a fabricar' },
  rehacer: { a: 'fabricando', boton: 'Empezar a rehacer' },
  fabricando: { a: 'en_camino', boton: 'Ya está hecha y va en camino' },
  en_camino: { a: 'recibida', boton: 'Ya la recibí' },
};
export const piezaBloqueada = (x: Expediente, p: Pieza) => (p.estado === 'por_iniciar' || p.estado === 'rehacer') && disenoDe(x, p)?.estado !== 'aprobado';

// ---------- Lo que le toca a cada persona ----------
export function pendientesDe(u: Quien, x: Expediente, dia = hoy()): Pendiente[] {
  const p = x.proyecto;
  const lista: Pendiente[] = [];
  const agregar = (clave: string, titulo: string, detalle: string, pestana: Pendiente['pestana'], fecha: string | null = null) =>
    lista.push({ clave: `${p.id}-${clave}`, proyectoId: p.id, titulo, detalle, fecha, vencido: !!fecha && fecha < dia, pestana });
  const coordina = u.id === p.coordinadorId;
  const gerencia = u.id === p.gerenteId;

  if (p.estado === 'por_revisar' && coordina) agregar('revisar', 'Revisa el encargo', 'Confirma que se entiende y cómo se comprobará cada punto.', 'encargo');
  if (p.estado === 'devuelto' && gerencia) agregar('devuelto', 'Aclara el encargo', p.comentario, 'encargo');
  if (p.estado !== 'en_curso') return lista;

  for (const d of disenosVivos(x)) {
    if (d.responsableId === u.id && d.estado === 'en_curso') agregar(`d-${d.id}`, `Entrega el diseño “${d.titulo}”`, 'Sube tu versión para que la aprueben.', 'diseno', d.fecha);
    if (d.responsableId === u.id && d.estado === 'por_corregir') agregar(`d-${d.id}`, `Corrige el diseño “${d.titulo}”`, d.motivo, 'diseno', d.fecha);
    if (d.estado === 'por_aprobar') {
      const entrega = x.entregas.find((e) => e.disenoId === d.id && e.estado === 'por_aprobar');
      if (entrega && aprobadorDe(p, entrega.autorId) === u.id) agregar(`a-${d.id}`, `Aprueba el diseño “${d.titulo}”`, `Versión ${entrega.version}: ${entrega.resumen}`, 'diseno', d.fecha);
    }
  }
  for (const z of piezasVivas(x)) {
    if (z.responsableId === u.id && siguientePaso[z.estado] && !piezaBloqueada(x, z)) {
      const titulo = z.estado === 'rehacer' ? `Rehaz la pieza “${z.nombre}”` : z.estado === 'por_iniciar' ? `Empieza la pieza “${z.nombre}”` : z.estado === 'fabricando' ? `Avisa cuando salga “${z.nombre}”` : `Confirma que llegó “${z.nombre}”`;
      agregar(`z-${z.id}`, titulo, z.motivo || cuantos(z.cantidad, 'unidad', 'unidades'), 'prototipo', z.fecha);
    }
    if (z.estado === 'recibida' && aprobadorDe(p, z.responsableId) === u.id) agregar(`v-${z.id}`, `Verifica la pieza “${z.nombre}”`, 'Compárala con el diseño aprobado.', 'prototipo', z.fecha);
  }
  if (coordina) {
    if (sinDiseno(x).length) agregar('repartir', disenosVivos(x).length ? 'Asigna los requisitos que faltan' : 'Reparte los diseños', `${cuantos(sinDiseno(x).length, 'requisito', 'requisitos')} sin diseño asignado.`, 'diseno');
    if (!piezasVivas(x).length && disenosVivos(x).some((d) => d.estado === 'aprobado')) agregar('piezas', 'Agrega las piezas del prototipo', 'Ya hay diseños aprobados para fabricar.', 'prototipo');
    const listos = vigentes(x).filter((r) => situacion(x, r).estado === 'lista').length;
    if (listos) agregar('pruebas', listos === 1 ? 'Registra una prueba' : `Registra ${listos} pruebas`, 'Las piezas ya están verificadas.', 'pruebas', p.fecha);
    if (listaUsoReal(x)) agregar('uso', 'Registra la prueba en uso real', 'Todos los requisitos cumplen. Falta probarlo como lo usará el cliente.', 'pruebas', p.fecha);
  }
  for (const c of x.cambios) {
    if (c.estado === 'por_evaluar' && coordina) agregar(`c-${c.id}`, `Di qué afecta el cambio ${c.codigo}`, c.motivo, 'cambios');
    if (c.estado === 'por_autorizar' && gerencia) agregar(`c-${c.id}`, `Autoriza el cambio ${c.codigo}`, c.motivo, 'cambios');
  }
  if (gerencia && !faltaParaCerrar(x).length) agregar('cerrar', 'Cierra el proyecto', 'Todo está comprobado.', 'cierre', p.fecha);
  return lista;
}
export const ordenar = (lista: Pendiente[]) => [...lista].sort((a, b) => Number(b.vencido) - Number(a.vencido) || (a.fecha ?? '9999').localeCompare(b.fecha ?? '9999'));

// ---------- Materiales ----------
export const aComprar = (m: { porUnidad: number; extra: number }, unidades: number) => Math.ceil(Math.round(m.porUnidad * unidades * (1 + m.extra / 100) * 1e6) / 1e6);

// ---------- Cumplimiento del numeral 8.3 ----------
export interface Numeral { numeral: string; nombre: string; evidencia: string; falta: string[] }
export function cumplimiento(x: Expediente): Numeral[] {
  const p = x.proyecto;
  const reqs = vigentes(x);
  const falta = (...pares: [boolean, string][]) => pares.filter(([mal]) => mal).map(([, t]) => t);
  const aprobadas = x.entregas.filter((e) => e.estado === 'aprobada').length;
  return [
    { numeral: '8.3.2', nombre: 'Planificación', evidencia: 'Responsables, fechas, recursos, aprobador distinto del autor y participación del cliente.', falta: falta([!p.aceptado, 'El coordinador no ha aceptado el encargo'], [!disenosVivos(x).length, 'No hay diseños asignados']) },
    { numeral: '8.3.3', nombre: 'Entradas', evidencia: `${cuantos(reqs.length, 'requisito vigente', 'requisitos vigentes')}, normas, antecedentes y consecuencias de falla.`, falta: falta([!p.aceptado, 'Encargo sin revisar'], [reqs.some((r) => !r.criterio), 'Hay requisitos sin forma de comprobarlos']) },
    { numeral: '8.3.4', nombre: 'Controles', evidencia: `${cuantos(x.entregas.filter((e) => e.estado !== 'por_aprobar').length, 'revisión de diseño', 'revisiones de diseño')} y ${cuantos(x.pruebas.length, 'prueba registrada', 'pruebas registradas')}.`, falta: falta([!todoCumple(x), 'Requisitos sin verificar'], [pruebaDe(x, null)?.resultado !== 'cumple', 'Falta la validación en uso real']) },
    { numeral: '8.3.5', nombre: 'Salidas', evidencia: `${cuantos(aprobadas, 'versión de diseño aprobada', 'versiones de diseño aprobadas')}, con los requisitos que cubre cada una.`, falta: falta([!aprobadas || disenosVivos(x).some((d) => d.estado !== 'aprobado'), 'Diseños sin aprobar'], [sinDiseno(x).length > 0, 'Requisitos sin diseño']) },
    { numeral: '8.3.6', nombre: 'Cambios', evidencia: x.cambios.length ? `${cuantos(x.cambios.length, 'cambio', 'cambios')} con motivo, impacto y decisión.` : 'Sin cambios solicitados.', falta: falta([cambiosAbiertos(x).length > 0, 'Cambios sin decidir']) },
  ];
}
