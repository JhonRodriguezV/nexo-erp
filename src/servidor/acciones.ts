// Todo lo que se puede hacer con un proyecto. Cada acción revisa permisos y reglas,
// y devuelve los cambios que se guardan juntos: o se guardan todos, o ninguno.
import type { D1Database, D1PreparedStatement } from '@cloudflare/workers-types';
import {
  codigoProyecto, dirige, disenosDe, disenosVivos, esGerente, faltaParaCerrar, listaUsoReal, participa, piezaBloqueada, piezasVivas, puedeAprobar,
  siguientePaso, situacion, vigentes,
} from '../compartido/reglas.ts';
import type { ClaseRequisito, Expediente, Proyecto, Requisito, Usuario } from '../compartido/tipos.ts';
import { actualizar, ahora, anotar, type Datos, exigir, expediente, fecha, insertar, lista, nuevoId, numero, opcion, texto, tocar } from './base.ts';

interface Contexto { db: D1Database; u: Usuario; x: Expediente; p: Proyecto; d: Datos }
interface Resultado { sql?: D1PreparedStatement[]; proyecto?: Record<string, unknown>; accion: string; detalle: string }
type Accion = (c: Contexto) => Promise<Resultado> | Resultado;

const SIN_PERMISO = 'Tu perfil no puede hacer esto en este proyecto.';
const CLASES = ['debe', 'no_debe', 'norma'] as const;
const PREFIJO: Record<ClaseRequisito, string> = { debe: 'R', no_debe: 'X', norma: 'N' };
const codigo = (clase: ClaseRequisito, n: number) => `${PREFIJO[clase]}-${String(n).padStart(2, '0')}`;
const buscar = <T extends { id: string }>(filas: T[], id: unknown, nombre: string): T => {
  const fila = filas.find((f) => f.id === id);
  exigir(fila, `No encontramos ${nombre} en este proyecto.`, 404);
  return fila;
};
async function persona(db: D1Database, id: string, roles: string[], mensaje: string) {
  const fila = await db.prepare('SELECT id, nombre, rol FROM usuarios WHERE id=? AND activo=1').bind(id).first<{ id: string; nombre: string; rol: string }>();
  exigir(fila && roles.includes(fila.rol), mensaje);
  return fila;
}
const TRABAJAN = ['gerente', 'coordinador', 'colaborador'];
const responsable = (c: Contexto) => persona(c.db, texto(c.d, 'responsableId', 'el responsable', 60), TRABAJAN, 'Elige un responsable activo que no sea de solo consulta.');
function fechaDentro(c: Contexto): string {
  const f = fecha(c.d, 'fecha', 'la fecha');
  exigir(f >= c.p.inicio && f <= c.p.fecha, 'La fecha debe quedar entre el inicio y la entrega del proyecto.');
  return f;
}
const archivo = (c: Contexto) => (c.d.archivoId ? buscar(c.x.archivos, c.d.archivoId, 'el archivo').id : null);

// ---------- Cuestionario del gerente ----------
async function leerEncargo(db: D1Database, d: Datos) {
  const coordinadorId = texto(d, 'coordinadorId', 'quién coordina', 60);
  await persona(db, coordinadorId, ['coordinador'], 'Elige un coordinador activo.');
  const debe = lista(d, 'debe'); const noDebe = lista(d, 'noDebe'); const normas = lista(d, 'normas');
  exigir(debe.length, 'Escribe al menos una cosa que el proyecto debe llevar o hacer.');
  exigir(noDebe.length || d.sinRestricciones === true, 'Escribe qué no debe llevar, o marca que no hay restricciones.');
  exigir(normas.length || d.sinNormas === true, 'Escribe qué normas aplican, o marca que no aplica ninguna.');
  exigir([...debe, ...noDebe, ...normas].every((t) => t.length <= 300), 'Cada punto puede tener máximo 300 letras.');
  const inicio = fecha(d, 'inicio', 'la fecha de inicio'); const entrega = fecha(d, 'fecha', 'la fecha de entrega');
  exigir(entrega >= inicio, 'La entrega no puede ser antes del inicio.');
  return {
    campos: {
      nombre: texto(d, 'nombre', 'el nombre del proyecto', 120), objetivo: texto(d, 'objetivo', 'para qué sirve', 600), cliente: texto(d, 'cliente', 'el cliente', 120, false),
      unidades: numero(d, 'unidades', 'Las unidades', 1, 1_000_000, true), inicio, fecha: entrega, coordinadorId,
      riesgo: opcion(d, 'riesgo', 'qué pasa si falla', ['bajo', 'medio', 'alto'] as const), antecedentes: texto(d, 'antecedentes', 'los antecedentes', 600, false),
      sinRestricciones: noDebe.length ? 0 : 1, sinNormas: normas.length ? 0 : 1, participaCliente: d.participaCliente === true ? 1 : 0,
    },
    requisitos: (proyectoId: string) => ([['debe', debe], ['no_debe', noDebe], ['norma', normas]] as [ClaseRequisito, string[]][])
      .flatMap(([clase, textos]) => textos.map((t, i) => insertar(db, 'requisitos', { id: nuevoId(), proyectoId, codigo: codigo(clase, i + 1), clase, texto: t }))),
    total: debe.length + noDebe.length + normas.length,
  };
}
export async function crearProyecto(db: D1Database, u: Usuario, d: Datos): Promise<string> {
  exigir(esGerente(u), 'Solo un gerente puede crear proyectos.', 403);
  const e = await leerEncargo(db, d);
  const id = nuevoId();
  const fila = { id, ...e.campos, gerenteId: u.id, estado: 'por_revisar', creado: ahora() };
  const campos = Object.keys(fila);
  await db.batch([
    db.prepare(`INSERT INTO proyectos (numero, ${campos.join(',')}) SELECT COALESCE(MAX(numero),0)+1, ${campos.map(() => '?').join(',')} FROM proyectos`).bind(...Object.values(fila)),
    ...e.requisitos(id),
    anotar(db, u, id, 'Proyecto creado', `${e.campos.nombre}: ${e.total} puntos en el encargo.`),
  ]);
  return id;
}

/** Devuelve diseños y piezas a corrección y anula las pruebas que dependían de ellos. */
function reabrir({ db, x }: Contexto, disenos: string[], piezas: string[], motivo: string, extra: string[] = []): D1PreparedStatement[] {
  const ds = disenosVivos(x).filter((i) => disenos.includes(i.id));
  const ps = piezasVivas(x).filter((i) => piezas.includes(i.id));
  const tocados = new Set([...ds.map((i) => i.id), ...ps.map((i) => i.disenoId)]);
  const requisitos = [...new Set([...extra, ...x.disenos.filter((i) => tocados.has(i.id)).flatMap((i) => i.cubre)])];
  const marca = JSON.stringify(requisitos);
  return [
    ...ds.map((i) => actualizar(db, 'disenos', i.id, { estado: 'por_corregir', motivo })),
    ...ds.map((i) => db.prepare("UPDATE entregas SET estado='devuelta', comentario=?, decidido=? WHERE disenoId=? AND estado='por_aprobar'").bind(motivo, ahora(), i.id)),
    ...ps.filter((i) => i.estado !== 'por_iniciar').map((i) => actualizar(db, 'piezas', i.id, { estado: 'rehacer', motivo, vuelta: i.estado === 'rehacer' ? i.vuelta : i.vuelta + 1 })),
    db.prepare('UPDATE pruebas SET vigente=0 WHERE proyectoId=? AND vigente=1 AND (requisitoId IS NULL OR requisitoId IN (SELECT value FROM json_each(?)))').bind(x.proyecto.id, marca),
  ];
}
const punto = (t: string) => (/[.!?…]$/.test(t) ? t : `${t}.`);
const nombres = (filas: { titulo?: string; nombre?: string }[]) => filas.map((f) => f.titulo ?? f.nombre).join(', ');

// ---------- Acciones permitidas antes de que el proyecto esté en curso ----------
const previas: Record<string, Accion> = {
  async corregir_encargo(c) {
    exigir(esGerente(c.u), SIN_PERMISO, 403);
    exigir(['por_revisar', 'devuelto'].includes(c.p.estado), 'El encargo ya fue aceptado. Usa un cambio para modificarlo.');
    const e = await leerEncargo(c.db, c.d);
    return {
      sql: [c.db.prepare('DELETE FROM requisitos WHERE proyectoId=?').bind(c.p.id), ...e.requisitos(c.p.id)],
      proyecto: { ...e.campos, estado: 'por_revisar', comentario: '' }, accion: 'Encargo corregido', detalle: `${e.total} puntos enviados de nuevo al coordinador.`,
    };
  },
  aceptar_encargo(c) {
    exigir(c.u.id === c.p.coordinadorId, 'Solo el coordinador del proyecto puede aceptar el encargo.', 403);
    exigir(c.p.estado === 'por_revisar', 'Este encargo no está pendiente de revisión.');
    const criterios = (c.d.criterios ?? {}) as Datos;
    const sql = vigentes(c.x).map((r) => actualizar(c.db, 'requisitos', r.id, { criterio: texto(criterios, r.id, `cómo se comprueba ${r.codigo}`, 300) }));
    return { sql, proyecto: { estado: 'en_curso', aceptado: ahora(), comentario: '', recursos: texto(c.d, 'recursos', 'los recursos', 600, false) }, accion: 'Encargo aceptado', detalle: `${sql.length} puntos revisados, cada uno con su forma de comprobarlo.` };
  },
  devolver_encargo(c) {
    exigir(c.u.id === c.p.coordinadorId, 'Solo el coordinador del proyecto puede devolver el encargo.', 403);
    exigir(c.p.estado === 'por_revisar', 'Este encargo no está pendiente de revisión.');
    const comentario = texto(c.d, 'comentario', 'qué hay que aclarar');
    return { proyecto: { estado: 'devuelto', comentario }, accion: 'Encargo devuelto al gerente', detalle: comentario };
  },
  async cambiar_coordinador(c) {
    exigir(esGerente(c.u), SIN_PERMISO, 403);
    exigir(['por_revisar', 'devuelto', 'en_curso'].includes(c.p.estado), 'Este proyecto ya no admite cambios.');
    const nuevo = await persona(c.db, texto(c.d, 'coordinadorId', 'el coordinador', 60), ['coordinador'], 'Elige un coordinador activo.');
    return { proyecto: { coordinadorId: nuevo.id }, accion: 'Coordinador cambiado', detalle: `Ahora coordina ${nuevo.nombre}.` };
  },
  anular_proyecto(c) {
    exigir(esGerente(c.u), 'Solo un gerente puede anular proyectos.', 403);
    exigir(!['cerrado', 'anulado'].includes(c.p.estado), 'Este proyecto ya está cerrado o anulado.');
    const motivo = texto(c.d, 'motivo', 'por qué se anula');
    return { proyecto: { estado: 'anulado', comentario: motivo }, accion: 'Proyecto anulado', detalle: motivo };
  },
  reabrir_proyecto(c) {
    exigir(esGerente(c.u), 'Solo un gerente puede reabrir proyectos.', 403);
    exigir(c.p.estado === 'cerrado', 'Solo se reabren proyectos cerrados.');
    const motivo = texto(c.d, 'motivo', 'por qué se reabre');
    return { proyecto: { estado: 'en_curso', cerrado: null, cerradoPor: null }, accion: 'Proyecto reabierto', detalle: motivo };
  },
};

// ---------- Acciones con el proyecto en curso ----------
const enCurso: Record<string, Accion> = {
  async crear_diseno(c) {
    exigir(dirige(c.u, c.p), SIN_PERMISO, 403);
    const r = await responsable(c); const titulo = texto(c.d, 'titulo', 'el nombre del diseño', 160);
    const cubre = lista(c.d, 'cubre'); cubre.forEach((id) => buscar(vigentes(c.x), id, 'ese requisito'));
    exigir(cubre.length, 'Marca al menos un requisito que este diseño resuelve.');
    return { sql: [insertar(c.db, 'disenos', { id: nuevoId(), proyectoId: c.p.id, titulo, responsableId: r.id, fecha: fechaDentro(c), estado: 'en_curso', cubre: JSON.stringify(cubre), creado: ahora() })], accion: 'Diseño asignado', detalle: `“${titulo}” a ${r.nombre}.` };
  },
  async editar_diseno(c) {
    exigir(dirige(c.u, c.p), SIN_PERMISO, 403);
    const i = buscar(disenosVivos(c.x), c.d.id, 'el diseño');
    exigir(i.estado === 'en_curso' || i.estado === 'por_corregir', 'Un diseño entregado o aprobado solo se modifica con un cambio.');
    const r = await responsable(c); const cubre = lista(c.d, 'cubre'); cubre.forEach((id) => buscar(vigentes(c.x), id, 'ese requisito'));
    exigir(cubre.length, 'Marca al menos un requisito que este diseño resuelve.');
    const titulo = texto(c.d, 'titulo', 'el nombre del diseño', 160); const f = fechaDentro(c);
    return { sql: [actualizar(c.db, 'disenos', i.id, { titulo, responsableId: r.id, fecha: f, cubre: JSON.stringify(cubre) })], accion: 'Diseño reasignado', detalle: `“${titulo}”: ${r.nombre}, para el ${f}.` };
  },
  anular_diseno(c) {
    exigir(dirige(c.u, c.p), SIN_PERMISO, 403);
    const i = buscar(disenosVivos(c.x), c.d.id, 'el diseño'); const motivo = texto(c.d, 'motivo', 'por qué se anula');
    exigir(!piezasVivas(c.x).some((z) => z.disenoId === i.id), 'Este diseño tiene piezas. Anúlalas primero.');
    return { sql: [...reabrir(c, [i.id], [], motivo), actualizar(c.db, 'disenos', i.id, { estado: 'anulado', motivo })], accion: 'Diseño anulado', detalle: `“${i.titulo}”: ${motivo}` };
  },
  entregar_diseno(c) {
    const i = buscar(disenosVivos(c.x), c.d.id, 'el diseño');
    exigir(i.responsableId === c.u.id, 'Solo el responsable puede entregar este diseño.', 403);
    exigir(i.estado === 'en_curso' || i.estado === 'por_corregir', 'Este diseño ya fue entregado.');
    const version = Math.max(0, ...c.x.entregas.filter((e) => e.disenoId === i.id).map((e) => e.version)) + 1;
    const resumen = texto(c.d, 'resumen', 'qué entregas', 1000); const archivoId = archivo(c);
    exigir(archivoId, 'Adjunta el archivo del diseño.');
    return {
      sql: [insertar(c.db, 'entregas', { id: nuevoId(), proyectoId: c.p.id, disenoId: i.id, version, resumen, cubre: JSON.stringify(c.x.requisitos.filter((r) => r.vigente && i.cubre.includes(r.id)).map((r) => `${r.codigo} v${r.version}`)), archivoId, estado: 'por_aprobar', autorId: c.u.id, creado: ahora() }), actualizar(c.db, 'disenos', i.id, { estado: 'por_aprobar', motivo: '' })],
      accion: 'Diseño entregado', detalle: `“${i.titulo}”, versión ${version}: ${resumen}`,
    };
  },
  decidir_diseno(c) {
    const i = buscar(disenosVivos(c.x), c.d.id, 'el diseño');
    const e = c.x.entregas.find((f) => f.disenoId === i.id && f.estado === 'por_aprobar');
    exigir(e, 'Este diseño no tiene una versión por aprobar.');
    exigir(puedeAprobar(c.u, c.p, e.autorId), e.autorId === c.u.id ? 'Tú hiciste esta versión. Debe aprobarla otra persona.' : SIN_PERMISO, 403);
    const aprueba = c.d.aprueba === true; const comentario = texto(c.d, 'comentario', 'qué hay que corregir', 500, !aprueba);
    return {
      sql: [actualizar(c.db, 'entregas', e.id, { estado: aprueba ? 'aprobada' : 'devuelta', decideId: c.u.id, comentario, decidido: ahora() }), actualizar(c.db, 'disenos', i.id, { estado: aprueba ? 'aprobado' : 'por_corregir', motivo: aprueba ? '' : comentario })],
      accion: aprueba ? 'Diseño aprobado' : 'Diseño devuelto', detalle: `“${i.titulo}”, versión ${e.version}.${comentario ? ` ${comentario}` : ''}`,
    };
  },
  async crear_pieza(c) {
    exigir(dirige(c.u, c.p), SIN_PERMISO, 403);
    const i = buscar(disenosVivos(c.x), c.d.disenoId, 'el diseño'); const r = await responsable(c); const nombre = texto(c.d, 'nombre', 'el nombre de la pieza', 160);
    return { sql: [insertar(c.db, 'piezas', { id: nuevoId(), proyectoId: c.p.id, disenoId: i.id, nombre, responsableId: r.id, fabricante: texto(c.d, 'fabricante', 'quién la fabrica', 120, false), cantidad: numero(c.d, 'cantidad', 'La cantidad', 1, 1_000_000, true), fecha: fechaDentro(c), estado: 'por_iniciar', creado: ahora() })], accion: 'Pieza agregada', detalle: `“${nombre}” a ${r.nombre}, según “${i.titulo}”.` };
  },
  async editar_pieza(c) {
    exigir(dirige(c.u, c.p), SIN_PERMISO, 403);
    const z = buscar(piezasVivas(c.x), c.d.id, 'la pieza'); exigir(z.estado !== 'verificada', 'Una pieza verificada solo se modifica con un cambio.');
    const r = await responsable(c); const f = fechaDentro(c);
    return { sql: [actualizar(c.db, 'piezas', z.id, { nombre: texto(c.d, 'nombre', 'el nombre de la pieza', 160), responsableId: r.id, fabricante: texto(c.d, 'fabricante', 'quién la fabrica', 120, false), cantidad: numero(c.d, 'cantidad', 'La cantidad', 1, 1_000_000, true), fecha: f })], accion: 'Pieza reasignada', detalle: `“${z.nombre}”: ${r.nombre}, para el ${f}.` };
  },
  anular_pieza(c) {
    exigir(dirige(c.u, c.p), SIN_PERMISO, 403);
    const z = buscar(piezasVivas(c.x), c.d.id, 'la pieza'); const motivo = texto(c.d, 'motivo', 'por qué se anula');
    return { sql: [...reabrir(c, [], [z.id], motivo), actualizar(c.db, 'piezas', z.id, { estado: 'anulada', motivo })], accion: 'Pieza anulada', detalle: `“${z.nombre}”: ${motivo}` };
  },
  avanzar_pieza(c) {
    const z = buscar(piezasVivas(c.x), c.d.id, 'la pieza');
    exigir(z.responsableId === c.u.id || dirige(c.u, c.p), SIN_PERMISO, 403);
    const paso = siguientePaso[z.estado];
    exigir(paso && c.d.desde === z.estado, 'La pieza ya cambió de estado. Actualiza la página.', 409);
    exigir(!piezaBloqueada(c.x, z), 'Primero debe aprobarse el diseño de esta pieza.');
    const textos = { fabricando: 'Fabricación iniciada', en_camino: 'Pieza en camino', recibida: 'Pieza recibida' } as Record<string, string>;
    return { sql: [actualizar(c.db, 'piezas', z.id, { estado: paso.a })], accion: textos[paso.a], detalle: `“${z.nombre}”${z.vuelta > 1 ? `, vuelta ${z.vuelta}` : ''}.` };
  },
  verificar_pieza(c) {
    const z = buscar(piezasVivas(c.x), c.d.id, 'la pieza');
    exigir(z.estado === 'recibida', 'La pieza todavía no se ha recibido.');
    exigir(puedeAprobar(c.u, c.p, z.responsableId), z.responsableId === c.u.id ? 'Tú eres responsable de esta pieza. Debe verificarla otra persona.' : SIN_PERMISO, 403);
    const bien = c.d.aprueba === true; const motivo = texto(c.d, 'comentario', 'qué está mal', 500, !bien);
    return { sql: [actualizar(c.db, 'piezas', z.id, bien ? { estado: 'verificada', motivo: '' } : { estado: 'rehacer', motivo, vuelta: z.vuelta + 1 })], accion: bien ? 'Pieza verificada' : 'Pieza rechazada', detalle: `“${z.nombre}”.${motivo ? ` ${motivo}` : ''}` };
  },
  registrar_prueba(c) {
    exigir(participa(c.u), SIN_PERMISO, 403);
    const r = c.d.requisitoId ? buscar(vigentes(c.x), c.d.requisitoId, 'el requisito') : null;
    exigir(r ? situacion(c.x, r).estado === 'lista' : listaUsoReal(c.x), r ? situacion(c.x, r).falta || 'Este requisito ya está comprobado.' : 'La prueba en uso real va al final, cuando todos los requisitos cumplen.');
    const cumple = opcion(c.d, 'resultado', 'el resultado', ['cumple', 'no_cumple'] as const) === 'cumple';
    const medido = texto(c.d, 'medido', 'qué se observó o midió', 1000); const participantes = texto(c.d, 'participantes', 'quiénes participaron', 300, !r);
    const nombre = r ? r.codigo : 'Uso real';
    const disenos = cumple ? [] : lista(c.d, 'disenos').map((id) => buscar(disenosVivos(c.x), id, 'el diseño'));
    const piezas = cumple ? [] : lista(c.d, 'piezas').map((id) => buscar(piezasVivas(c.x), id, 'la pieza'));
    exigir(cumple || disenos.length || piezas.length, 'Marca qué diseño o pieza hay que corregir.');
    const prueba = insertar(c.db, 'pruebas', { id: nuevoId(), proyectoId: c.p.id, requisitoId: r?.id ?? null, resultado: cumple ? 'cumple' : 'no_cumple', medido, participantes, archivoId: archivo(c), autorId: c.u.id, creado: ahora() });
    return {
      sql: [...(cumple ? [] : reabrir(c, disenos.map((i) => i.id), piezas.map((i) => i.id), `Falló ${nombre}: ${medido}`.slice(0, 500), r ? [r.id] : [])), prueba],
      accion: cumple ? 'Prueba superada' : 'Prueba fallida', detalle: `${nombre}: ${punto(medido)}${cumple ? '' : ` Se corrige: ${nombres([...disenos, ...piezas])}.`}`,
    };
  },
  pedir_cambio(c) {
    exigir(participa(c.u), SIN_PERMISO, 403);
    const clase = opcion(c.d, 'clase', 'el tipo de cambio', ['agregar', 'editar', 'quitar', 'fecha', 'otro'] as const);
    const r = clase === 'editar' || clase === 'quitar' ? buscar(vigentes(c.x), c.d.requisitoId, 'el requisito') : null;
    const requisitoClase = clase === 'agregar' ? opcion(c.d, 'requisitoClase', 'el tipo de requisito', CLASES) : null;
    exigir(!r || !c.x.cambios.some((k) => k.requisitoId === r.id && (k.estado === 'por_evaluar' || k.estado === 'por_autorizar')), 'Ya hay un cambio en trámite sobre ese requisito.');
    exigir(clase !== 'quitar' || vigentes(c.x).length > 1, 'El proyecto debe conservar al menos un requisito.');
    const fechaNueva = clase === 'fecha' ? fecha(c.d, 'fechaNueva', 'la fecha nueva') : null;
    exigir(!fechaNueva || (fechaNueva >= c.p.inicio && fechaNueva !== c.p.fecha), 'La fecha nueva debe ser distinta y posterior al inicio.');
    const cod = `C-${String(c.x.cambios.length + 1).padStart(2, '0')}`; const motivo = texto(c.d, 'motivo', 'por qué se necesita');
    return {
      sql: [insertar(c.db, 'cambios', { id: nuevoId(), proyectoId: c.p.id, codigo: cod, clase, requisitoClase, requisitoId: r?.id ?? null, texto: texto(c.d, 'texto', 'qué se quiere cambiar', 300, clase !== 'quitar' && clase !== 'fecha'), fechaNueva, motivo, estado: 'por_evaluar', pideId: c.u.id, creado: ahora() })],
      accion: 'Cambio solicitado', detalle: `${cod}: ${motivo}`,
    };
  },
  evaluar_cambio(c) {
    exigir(dirige(c.u, c.p), 'El impacto lo revisa el coordinador del proyecto.', 403);
    const k = buscar(c.x.cambios, c.d.id, 'el cambio'); exigir(k.estado === 'por_evaluar', 'Este cambio ya fue evaluado.');
    const disenos = lista(c.d, 'disenos'); disenos.forEach((id) => buscar(disenosVivos(c.x), id, 'el diseño'));
    const piezas = lista(c.d, 'piezas'); piezas.forEach((id) => buscar(piezasVivas(c.x), id, 'la pieza'));
    const impacto = texto(c.d, 'impacto', 'qué afecta');
    return { sql: [actualizar(c.db, 'cambios', k.id, { estado: 'por_autorizar', evaluaId: c.u.id, impacto, criterio: texto(c.d, 'criterio', 'cómo se comprobará', 300, k.clase === 'agregar' || k.clase === 'editar'), disenos: JSON.stringify(disenos), piezas: JSON.stringify(piezas) })], accion: 'Impacto del cambio revisado', detalle: `${k.codigo}: ${impacto}` };
  },
  decidir_cambio(c) {
    exigir(esGerente(c.u), 'Los cambios los autoriza un gerente.', 403);
    const k = buscar(c.x.cambios, c.d.id, 'el cambio'); exigir(k.estado === 'por_autorizar', 'Este cambio no está por autorizar.');
    exigir(k.evaluaId !== c.u.id, 'Tú revisaste el impacto. Debe autorizarlo otro gerente.', 403);
    const aprueba = c.d.aprueba === true; const comentario = texto(c.d, 'comentario', 'por qué se rechaza', 500, !aprueba);
    const decision = actualizar(c.db, 'cambios', k.id, { estado: aprueba ? 'aprobado' : 'rechazado', decideId: c.u.id, comentario, decidido: ahora() });
    if (!aprueba) return { sql: [decision], accion: 'Cambio rechazado', detalle: `${k.codigo}: ${comentario}` };

    const sql = [decision]; const proyecto: Record<string, unknown> = {}; const tocados: string[] = [];
    let nuevo: string | null = null; let efecto = '';
    if (k.clase === 'agregar' && k.requisitoClase) {
      nuevo = nuevoId();
      sql.push(insertar(c.db, 'requisitos', { id: nuevo, proyectoId: c.p.id, codigo: codigo(k.requisitoClase, c.x.requisitos.filter((r) => r.clase === k.requisitoClase).length + 1), clase: k.requisitoClase, texto: k.texto, criterio: k.criterio }));
      efecto = ` Se agrega: “${k.texto}”.`;
      if (k.requisitoClase === 'no_debe') proyecto.sinRestricciones = 0;
      if (k.requisitoClase === 'norma') proyecto.sinNormas = 0;
    }
    if (k.requisitoId) {
      const r = buscar<Requisito>(c.x.requisitos, k.requisitoId, 'el requisito'); tocados.push(r.id);
      efecto = k.clase === 'quitar' ? ` Se quita ${r.codigo}: “${r.texto}”.` : ` ${r.codigo} decía “${r.texto}” y ahora dice “${k.texto}”.`;
      sql.push(actualizar(c.db, 'requisitos', r.id, k.clase === 'quitar' ? { vigente: 0 } : { texto: k.texto, criterio: k.criterio, version: r.version + 1 }));
    }
    if (k.clase === 'fecha' && k.fechaNueva) { proyecto.fecha = k.fechaNueva; efecto = ` La entrega pasa del ${c.p.fecha} al ${k.fechaNueva}.`; }
    if (k.disenos.length || k.piezas.length || tocados.length || nuevo) sql.push(...reabrir(c, k.disenos, k.piezas, `Cambio ${k.codigo}: ${k.motivo}`.slice(0, 500), tocados));
    if (nuevo) for (const i of disenosVivos(c.x).filter((i) => k.disenos.includes(i.id))) sql.push(actualizar(c.db, 'disenos', i.id, { cubre: JSON.stringify([...i.cubre, nuevo]) }));
    if (k.clase === 'quitar' && k.requisitoId) for (const i of disenosDe(c.x, k.requisitoId)) sql.push(actualizar(c.db, 'disenos', i.id, { cubre: JSON.stringify(i.cubre.filter((id) => id !== k.requisitoId)) }));
    return { sql, proyecto, accion: 'Cambio autorizado', detalle: `${k.codigo}: ${punto(k.motivo)}${efecto}` };
  },
  guardar_material(c) {
    exigir(dirige(c.u, c.p), SIN_PERMISO, 403);
    const m = c.d.id ? buscar(c.x.materiales, c.d.id, 'el material') : null;
    const fila = {
      nombre: texto(c.d, 'nombre', 'el material', 160), proveedor: texto(c.d, 'proveedor', 'el proveedor', 120, false), porUnidad: numero(c.d, 'porUnidad', 'La cantidad por unidad', 0.001, 1_000_000), extra: numero(c.d, 'extra', 'El extra', 0, 500),
      costo: numero(c.d, 'costo', 'El costo', 0, 1e12), fecha: fecha(c.d, 'fecha', 'la fecha de llegada'), estado: opcion(c.d, 'estado', 'el estado', ['por_pedir', 'pedido', 'en_camino', 'recibido', 'anulado'] as const),
    };
    return { sql: [m ? actualizar(c.db, 'materiales', m.id, fila) : insertar(c.db, 'materiales', { id: nuevoId(), proyectoId: c.p.id, ...fila })], accion: m ? 'Material actualizado' : 'Material agregado', detalle: `${fila.nombre}: ${fila.estado.replace('_', ' ')}, llega el ${fila.fecha}.` };
  },
  cerrar_proyecto(c) {
    exigir(esGerente(c.u), 'Solo un gerente puede cerrar el proyecto.', 403);
    const falta = faltaParaCerrar(c.x); exigir(!falta.length, `Todavía falta: ${falta.join('; ')}.`);
    const leccion = texto(c.d, 'leccion', 'lo aprendido', 1000, false);
    return { proyecto: { estado: 'cerrado', cerrado: ahora(), cerradoPor: c.u.id, leccion }, accion: 'Proyecto cerrado', detalle: `${codigoProyecto(c.p)} cumple todo lo pedido.${leccion ? ` Aprendizaje: ${leccion}` : ''}` };
  },
};

export async function ejecutar(db: D1Database, u: Usuario, nombre: string, proyectoId: string, d: Datos) {
  const previa = Object.hasOwn(previas, nombre) ? previas[nombre] : undefined;
  const accion = previa ?? (Object.hasOwn(enCurso, nombre) ? enCurso[nombre] : undefined);
  exigir(accion, 'Esa acción no existe.');
  const x = await expediente(db, proyectoId);
  exigir(previa || x.proyecto.estado === 'en_curso', 'El proyecto no está en curso.');
  const r = await accion({ db, u, x, p: x.proyecto, d });
  await db.batch([tocar(db, x.proyecto, r.proyecto), ...(r.sql ?? []), anotar(db, u, x.proyecto.id, r.accion, r.detalle)]);
}
