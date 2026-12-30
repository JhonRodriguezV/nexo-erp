import type { D1Database, D1PreparedStatement, R2Bucket } from '@cloudflare/workers-types';
import type { Expediente, Proyecto, Usuario } from '../compartido/tipos.ts';

export interface Entorno { DB: D1Database; ARCHIVOS: R2Bucket; CODIGO_INSTALACION?: string }

/** Error que la persona puede entender y resolver. */
export class Falla extends Error {
  estado: 400 | 401 | 403 | 404 | 409 | 413 | 429;
  constructor(mensaje: string, estado: Falla['estado'] = 400) { super(mensaje); this.estado = estado; }
}
export const exigir: (condicion: unknown, mensaje: string, estado?: Falla['estado']) => asserts condicion = (condicion, mensaje, estado = 400) => {
  if (!condicion) throw new Falla(mensaje, estado);
};
export const ahora = () => new Date().toISOString();
export const nuevoId = () => crypto.randomUUID();

// ---------- Lectura de datos que llegan del navegador ----------
export type Datos = Record<string, unknown>;
export function texto(d: Datos, campo: string, nombre: string, max = 500, obligatorio = true): string {
  const v = typeof d[campo] === 'string' ? (d[campo] as string).trim() : '';
  exigir(v || !obligatorio, `Falta: ${nombre}.`);
  exigir(v.length <= max, `${nombre} es muy largo (máximo ${max} letras).`);
  return v;
}
export function fecha(d: Datos, campo: string, nombre: string): string {
  const v = texto(d, campo, nombre, 10);
  const f = new Date(`${v}T12:00:00Z`);
  exigir(/^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(f.getTime()) && f.toISOString().startsWith(v), `${nombre} no es una fecha válida.`);
  return v;
}
export function numero(d: Datos, campo: string, nombre: string, min: number, max: number, entero = false): number {
  const v = typeof d[campo] === 'number' ? (d[campo] as number) : Number.NaN;
  exigir(Number.isFinite(v) && v >= min && v <= max && (!entero || Number.isInteger(v)), `${nombre} debe ser un número${entero ? ' entero' : ''} entre ${min} y ${max}.`);
  return v;
}
export function opcion<T extends string>(d: Datos, campo: string, nombre: string, opciones: readonly T[]): T {
  exigir(opciones.includes(d[campo] as T), `Elige una opción válida en ${nombre}.`);
  return d[campo] as T;
}
export function lista(d: Datos, campo: string, max = 200): string[] {
  const v = d[campo] ?? [];
  exigir(Array.isArray(v) && v.length <= max && v.every((i) => typeof i === 'string'), 'La lista enviada no es válida.');
  return [...new Set((v as string[]).map((i) => i.trim()).filter(Boolean))];
}

// ---------- Base de datos ----------
type Fila = Record<string, unknown>;
const TABLAS = ['requisitos', 'disenos', 'entregas', 'piezas', 'pruebas', 'cambios', 'materiales', 'archivos'] as const;

export function insertar(db: D1Database, tabla: string, fila: Fila): D1PreparedStatement {
  const campos = Object.keys(fila);
  return db.prepare(`INSERT INTO ${tabla} (${campos.join(',')}) VALUES (${campos.map(() => '?').join(',')})`).bind(...Object.values(fila));
}
export function actualizar(db: D1Database, tabla: string, id: string, cambios: Fila): D1PreparedStatement {
  return db.prepare(`UPDATE ${tabla} SET ${Object.keys(cambios).map((c) => `${c}=?`).join(',')} WHERE id=?`).bind(...Object.values(cambios), id);
}
export function anotar(db: D1Database, u: Usuario, proyectoId: string | null, accion: string, detalle: string): D1PreparedStatement {
  return insertar(db, 'historial', { proyectoId, usuarioId: u.id, usuarioNombre: u.nombre, accion, detalle, creado: ahora() });
}

/** Carga expedientes completos. `filtro` es SQL fijo del servidor, nunca texto del usuario. */
export async function expedientes(db: D1Database, filtro: string, ...valores: string[]): Promise<Expediente[]> {
  const donde = `SELECT id FROM proyectos WHERE ${filtro}`;
  const [proyectos, ...tablas] = await db.batch<Fila>([
    db.prepare(`SELECT * FROM proyectos WHERE ${filtro} ORDER BY numero DESC`).bind(...valores),
    ...TABLAS.map((t) => db.prepare(`SELECT * FROM ${t} WHERE proyectoId IN (${donde})`).bind(...valores)),
  ]);
  const listas = ['cubre', 'disenos', 'piezas'];
  const vacio = () => Object.fromEntries(TABLAS.map((t) => [t, [] as Fila[]])) as Record<(typeof TABLAS)[number], Fila[]>;
  const porId = new Map(proyectos.results.map((p) => [p.id as string, { proyecto: p, ...vacio() }]));
  tablas.forEach((r, i) => r.results.forEach((fila) => {
    for (const c of listas) if (typeof fila[c] === 'string') fila[c] = JSON.parse(fila[c] as string);
    porId.get(fila.proyectoId as string)?.[TABLAS[i]].push(fila);
  }));
  const clases = ['debe', 'no_debe', 'norma'];
  const orden = (a: Fila, b: Fila) => clases.indexOf(a.clase as string) - clases.indexOf(b.clase as string) || String(a.codigo ?? a.creado ?? a.nombre).localeCompare(String(b.codigo ?? b.creado ?? b.nombre));
  return [...porId.values()].map((x) => { TABLAS.forEach((t) => x[t].sort(orden)); return x as unknown as Expediente; });
}
export async function expediente(db: D1Database, id: string): Promise<Expediente> {
  const [x] = await expedientes(db, 'id=?', id);
  exigir(x, 'No encontramos ese proyecto.', 404);
  return x;
}
/** Avanza la revisión del proyecto. Si otra persona guardó antes, la base rechaza todo el grupo. */
export const tocar = (db: D1Database, p: Proyecto, cambios: Fila = {}) => actualizar(db, 'proyectos', p.id, { ...cambios, revision: p.revision + 1 });
