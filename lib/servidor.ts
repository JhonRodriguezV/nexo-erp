import 'server-only';
import { createHash, randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { cookies } from 'next/headers';
import type { Rol } from './roles';

export type Usuario = { id: string; name: string; username: string; email: string; area: string; cargo: string; role: Rol; active: boolean };

/** Error con un mensaje que la persona puede entender. */
export class Falla extends Error {
  estado: number;
  constructor(mensaje: string, estado = 400) { super(mensaje); this.estado = estado; }
}

export const CARPETA = resolve(/* turbopackIgnore: true */ process.env.NEXO_DATOS ?? './datos');
export const CARPETA_ARCHIVOS = join(CARPETA, 'archivos');
export const ES_DEMO = process.env.NEXO_DEMO === 'si';
const CLAVE_DEMO = process.env.NEXO_CLAVE_DEMO ?? '';

// ---------- Base de datos ----------
const global_ = globalThis as unknown as { nexoDb?: DatabaseSync; nexoFallos?: Map<string, { n: number; hasta: number }> };
export function db(): DatabaseSync {
  if (global_.nexoDb) return global_.nexoDb;
  mkdirSync(CARPETA_ARCHIVOS, { recursive: true });
  const base = new DatabaseSync(join(CARPETA, 'nexo.db'));
  base.exec(`
    PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 4000;
    CREATE TABLE IF NOT EXISTS usuarios (id TEXT PRIMARY KEY, name TEXT NOT NULL, username TEXT NOT NULL UNIQUE, email TEXT NOT NULL, area TEXT NOT NULL, role TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, clave TEXT NOT NULL, creado TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sesiones (huella TEXT PRIMARY KEY, usuarioId TEXT NOT NULL REFERENCES usuarios(id), vence TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS proyectos (id TEXT PRIMARY KEY, orden INTEGER NOT NULL, producto TEXT NOT NULL, flujo TEXT NOT NULL, revision INTEGER NOT NULL, eliminado TEXT);
    CREATE TABLE IF NOT EXISTS versiones (id INTEGER PRIMARY KEY AUTOINCREMENT, proyectoId TEXT NOT NULL, revision INTEGER NOT NULL, usuarioId TEXT NOT NULL, usuario TEXT NOT NULL, accion TEXT NOT NULL, producto TEXT NOT NULL, flujo TEXT NOT NULL, creado TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS archivos (id TEXT PRIMARY KEY, nombre TEXT NOT NULL, bytes INTEGER NOT NULL, usuarioId TEXT NOT NULL, creado TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS correos (id TEXT PRIMARY KEY, at TEXT NOT NULL, destino TEXT NOT NULL, subject TEXT NOT NULL, status TEXT NOT NULL);
    CREATE TRIGGER IF NOT EXISTS versiones_sin_editar BEFORE UPDATE ON versiones BEGIN SELECT RAISE(ABORT, 'El registro de versiones no se edita'); END;
    CREATE TRIGGER IF NOT EXISTS versiones_sin_borrar BEFORE DELETE ON versiones BEGIN SELECT RAISE(ABORT, 'El registro de versiones no se borra'); END;
  `);
  // Bases creadas antes de existir el cargo.
  if (!base.prepare('PRAGMA table_info(usuarios)').all().some((c) => c.name === 'cargo')) base.exec("ALTER TABLE usuarios ADD COLUMN cargo TEXT NOT NULL DEFAULT ''");
  if (!base.prepare('PRAGMA table_info(archivos)').all().some((c) => c.name === 'sha256')) base.exec("ALTER TABLE archivos ADD COLUMN sha256 TEXT NOT NULL DEFAULT ''");
  global_.nexoDb = base;
  if (ES_DEMO && CLAVE_DEMO) {
    const vacia = !hayUsuarios();
    const perfiles: [string, string, string, Rol, string][] = [['u-admin', 'Stiven Rodríguez', 'admin', 'superadmin', 'Dirección'], ['u-gerente', 'Patricia Gómez', 'gerente', 'manager', 'Gerencia'], ['u-laura', 'Laura Méndez', 'laura', 'coordinator', 'I+D'], ['u-diego', 'Diego Ruiz', 'diego', 'member', 'Producción'], ['u-ana', 'Ana Torres', 'ana', 'viewer', 'Administración']];
    for (const [id, name, username, role, area] of perfiles) {
      // En una base de prueba que ya existía solo se agrega el gerente, que es nuevo.
      const agregar = vacia || (id === 'u-gerente' && !!base.prepare("SELECT 1 FROM usuarios WHERE id='u-laura'").get() && !base.prepare('SELECT 1 FROM usuarios WHERE id=? OR username=?').get(id, username));
      if (agregar) guardarUsuario({ id, name, username, role, area, cargo: role === 'manager' ? 'Gerente general' : '', email: `${username}@nexo.local` }, CLAVE_DEMO);
    }
  }
  return base;
}
export const ahora = () => new Date().toISOString();
export const hayUsuarios = () => !!db().prepare('SELECT 1 FROM usuarios LIMIT 1').get();
export function transaccion<T>(f: () => T): T {
  const base = db(); base.exec('BEGIN IMMEDIATE');
  try { const r = f(); base.exec('COMMIT'); return r; } catch (e) { base.exec('ROLLBACK'); throw e; }
}

// ---------- Contraseñas y sesiones ----------
const COSTO = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export function cifrar(clave: string): string { const sal = randomBytes(16); return `${sal.toString('hex')}:${scryptSync(clave.normalize('NFKC'), sal, 32, COSTO).toString('hex')}`; }
export function coincide(clave: string, guardada?: string): boolean {
  const [sal, esperado] = (guardada ?? `${'0'.repeat(32)}:${'0'.repeat(64)}`).split(':');
  return timingSafeEqual(scryptSync(clave.normalize('NFKC'), Buffer.from(sal, 'hex'), 32, COSTO), Buffer.from(esperado, 'hex')) && !!guardada;
}
export function validarClave(clave: string) { if (clave.length < 8 || clave.length > 200) throw new Falla('La contraseña debe tener al menos 8 caracteres.'); }
export const claveTemporal = () => Array.from({ length: 12 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[randomInt(31)]).join('').replace(/(.{4})(?=.)/g, '$1-');
const huella = (t: string) => createHash('sha256').update(t).digest('hex');

export async function abrirSesion(req: Request, usuarioId: string, recordar: boolean) {
  const token = randomBytes(32).toString('hex'); const segundos = recordar ? 30 * 86400 : 12 * 3600;
  db().prepare('DELETE FROM sesiones WHERE vence < ?').run(ahora());
  db().prepare('INSERT INTO sesiones VALUES (?,?,?)').run(huella(token), usuarioId, new Date(Date.now() + segundos * 1000).toISOString());
  (await cookies()).set('nexo', token, { httpOnly: true, sameSite: 'lax', path: '/', secure: req.headers.get('x-forwarded-proto') === 'https', ...(recordar ? { maxAge: segundos } : {}) });
}
export async function cerrarSesion() { const c = await cookies(); const t = c.get('nexo')?.value; if (t) db().prepare('DELETE FROM sesiones WHERE huella=?').run(huella(t)); c.delete('nexo'); }
export const cerrarSesionesDe = (id: string) => db().prepare('DELETE FROM sesiones WHERE usuarioId=?').run(id);
const COLUMNAS = 'u.id, u.name, u.username, u.email, u.area, u.cargo, u.role, u.active';
const usuario = (f: Record<string, unknown>): Usuario => ({ ...(f as unknown as Usuario), active: !!f.active });
export async function sesion(): Promise<Usuario | null> {
  const t = (await cookies()).get('nexo')?.value; if (!t) return null;
  const f = db().prepare(`SELECT ${COLUMNAS} FROM sesiones s JOIN usuarios u ON u.id=s.usuarioId WHERE s.huella=? AND s.vence>? AND u.active=1`).get(huella(t), ahora());
  return f ? usuario(f) : null;
}
export async function exigirSesion(): Promise<Usuario> { const u = await sesion(); if (!u) throw new Falla('Tu sesión terminó. Ingresa de nuevo.', 401); return u; }

export const usuarios = (): Usuario[] => db().prepare(`SELECT ${COLUMNAS} FROM usuarios u ORDER BY u.creado, u.rowid`).all().map(usuario);
export function guardarUsuario(u: Omit<Usuario, 'active'>, clave: string) {
  db().prepare('INSERT INTO usuarios (id, name, username, email, area, cargo, role, active, clave, creado) VALUES (?,?,?,?,?,?,?,1,?,?)').run(u.id, u.name, u.username, u.email, u.area, u.cargo, u.role, cifrar(clave), ahora());
}

// ---------- Freno a quien prueba contraseñas ----------
const fallos = () => (global_.nexoFallos ??= new Map());
export function revisarIntentos(llave: string) { const f = fallos().get(llave); if (f && f.n >= 8 && f.hasta > Date.now()) throw new Falla('Demasiados intentos. Espera 10 minutos.', 429); }
export function anotarFallo(llave: string) { const m = fallos(); if (m.size > 5000) m.clear(); const f = m.get(llave); m.set(llave, { n: f && f.hasta > Date.now() ? f.n + 1 : 1, hasta: Date.now() + 600_000 }); }
export const olvidarFallos = (llave: string) => fallos().delete(llave);

// ---------- Respuestas ----------
export function texto(d: Record<string, unknown>, campo: string, nombre: string, max = 200): string {
  const v = typeof d[campo] === 'string' ? (d[campo] as string).trim() : '';
  if (!v) throw new Falla(`Falta: ${nombre}.`); if (v.length > max) throw new Falla(`${nombre} es demasiado largo.`); return v;
}
export async function cuerpo(req: Request, max = 8_000_000): Promise<Record<string, unknown>> {
  const t = await req.text(); if (t.length > max) throw new Falla('La información enviada es demasiado grande.', 413);
  try { const d = JSON.parse(t); if (d && typeof d === 'object' && !Array.isArray(d)) return d; } catch { /* se responde abajo */ }
  throw new Falla('La información enviada no es válida.');
}
/** Envuelve cada ruta: rechaza sitios ajenos y convierte los errores en mensajes claros. */
export function ruta<C>(f: (req: Request, contexto: C) => Promise<unknown>) {
  return async (req: Request, contexto: C): Promise<Response> => {
    try {
      if (req.method !== 'GET') { const o = req.headers.get('origin'); if (!o || new URL(o).host !== (req.headers.get('x-forwarded-host') ?? req.headers.get('host'))) throw new Falla('Solicitud no permitida.', 403); }
      const r = await f(req, contexto);
      return r instanceof Response ? r : Response.json(r ?? { ok: true }, { headers: { 'Cache-Control': 'no-store' } });
    } catch (e) {
      if (e instanceof Falla) return Response.json({ error: e.message }, { status: e.estado });
      console.error(e); return Response.json({ error: 'No se pudo completar. Intenta de nuevo.' }, { status: 500 });
    }
  };
}
