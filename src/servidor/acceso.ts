import type { D1Database } from '@cloudflare/workers-types';
import type { Usuario } from '../compartido/tipos.ts';
import { ahora, exigir } from './base.ts';

const DIAS_SESION = 7;
const VUELTAS = 6; // 6 × 100.000 iteraciones de PBKDF2 (el servidor admite 100.000 por llamada)
const FALLOS_MAX = 5;
const ESPERA_MIN = 15;

const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((n) => n.toString(16).padStart(2, '0')).join('');
const deHex = (s: string) => new Uint8Array((s.match(/../g) ?? []).map((n) => Number.parseInt(n, 16)));
const azar = (n: number) => crypto.getRandomValues(new Uint8Array(n));

async function derivar(clave: string, sal: Uint8Array<ArrayBuffer>, vueltas: number): Promise<string> {
  let base: Uint8Array<ArrayBuffer> = new TextEncoder().encode(clave.normalize('NFKC'));
  for (let i = 0; i < vueltas; i++) {
    const llave = await crypto.subtle.importKey('raw', base, 'PBKDF2', false, ['deriveBits']);
    base = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: 100_000 }, llave, 256));
  }
  return hex(base);
}
function iguales(a: string, b: string): boolean {
  let distinto = a.length ^ b.length;
  for (let i = 0; i < Math.min(a.length, b.length); i++) distinto |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return distinto === 0;
}
export async function cifrar(clave: string): Promise<string> {
  const sal = azar(16);
  return `p1$${VUELTAS}$${hex(sal)}$${await derivar(clave, sal, VUELTAS)}`;
}
export async function comprobar(clave: string, guardada: string | undefined): Promise<boolean> {
  // Sin usuario se hace el mismo trabajo, para no revelar qué usuarios existen.
  const [, vueltas, sal, esperado] = (guardada ?? `p1$${VUELTAS}$${'0'.repeat(32)}$${'0'.repeat(64)}`).split('$');
  return iguales(await derivar(clave, deHex(sal), Number(vueltas)), esperado) && !!guardada;
}
export const mismoTexto = async (a: string, b: string) => iguales(await huella(a), await huella(b));
export const huella = async (t: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));
export function validarClave(clave: string, usuario: string) {
  exigir(clave.length >= 10, 'La contraseña debe tener al menos 10 caracteres.');
  exigir(clave.length <= 200, 'La contraseña es demasiado larga.');
  exigir(!clave.toLowerCase().includes(usuario.toLowerCase()), 'La contraseña no puede contener tu usuario.');
}
export function claveTemporal(): string {
  const letras = 'abcdefghjkmnpqrstuvwxyz23456789'; // sin letras que se confunden
  const bytes: number[] = [];
  while (bytes.length < 12) bytes.push(...[...azar(24)].filter((n) => n < 248));
  return bytes.slice(0, 12).map((n) => letras[n % letras.length]).join('').replace(/(.{4})(?=.)/g, '$1-');
}

// ---------- Sesiones ----------
export async function abrirSesion(db: D1Database, usuarioId: string): Promise<{ token: string; segundos: number }> {
  const token = hex(azar(32));
  const vence = new Date(Date.now() + DIAS_SESION * 86400_000).toISOString();
  await db.batch([
    db.prepare('DELETE FROM sesiones WHERE vence < ?').bind(ahora()),
    db.prepare('INSERT INTO sesiones (huella, usuarioId, vence) VALUES (?,?,?)').bind(await huella(token), usuarioId, vence),
  ]);
  return { token, segundos: DIAS_SESION * 86400 };
}
export const COLUMNAS = 'id, nombre, usuario, correo, area, rol, activo, cambiarClave';
export async function quien(db: D1Database, token: string | undefined): Promise<Usuario | null> {
  if (!token) return null;
  return db.prepare(`SELECT ${COLUMNAS.split(', ').map((c) => `u.${c}`).join(', ')} FROM sesiones s JOIN usuarios u ON u.id = s.usuarioId WHERE s.huella=? AND s.vence > ? AND u.activo = 1`)
    .bind(await huella(token), ahora()).first<Usuario>();
}

// ---------- Freno a quien prueba contraseñas ----------
export async function revisarIntentos(db: D1Database, llaves: string[]) {
  const limite = new Date(Date.now() - ESPERA_MIN * 60_000).toISOString();
  for (const [i, llave] of llaves.entries()) {
    const fila = await db.prepare('SELECT fallos FROM intentos WHERE llave=? AND desde > ?').bind(llave, limite).first<{ fallos: number }>();
    exigir((fila?.fallos ?? 0) < FALLOS_MAX * (i === 0 ? 1 : 6), `Demasiados intentos. Espera ${ESPERA_MIN} minutos.`, 429);
  }
}
export async function anotarFallo(db: D1Database, llaves: string[]) {
  const limite = new Date(Date.now() - ESPERA_MIN * 60_000).toISOString();
  await db.batch([
    db.prepare('DELETE FROM intentos WHERE desde <= ?').bind(limite),
    ...llaves.map((l) => db.prepare('INSERT INTO intentos (llave, fallos, desde) VALUES (?,1,?) ON CONFLICT(llave) DO UPDATE SET fallos = fallos + 1').bind(l, ahora())),
  ]);
}
export const olvidarFallos = (db: D1Database, llave: string) => db.prepare('DELETE FROM intentos WHERE llave=?').bind(llave).run();
