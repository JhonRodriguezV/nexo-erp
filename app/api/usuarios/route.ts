import { ahora, cerrarSesionesDe, cifrar, claveTemporal, cuerpo, db, exigirSesion, Falla, guardarUsuario, olvidarFallos, type Rol, ROLES, ruta, texto, usuarios, validarClave } from '@/lib/servidor';

export const dynamic = 'force-dynamic';
async function exigirSuper() { const u = await exigirSesion(); if (u.role !== 'superadmin') throw new Falla('Solo el superusuario administra las cuentas.', 403); return u; }
const correos = () => (db().prepare('SELECT id, at, destino, subject, status FROM correos ORDER BY at DESC LIMIT 50').all() as Record<string, string>[]).map(({ destino, ...c }) => ({ ...c, to: destino }));
export const GET = ruta(async () => { await exigirSuper(); return { usuarios: usuarios(), correos: correos() }; });
export const POST = ruta(async (req) => {
  await exigirSuper(); const d = await cuerpo(req, 10_000);
  const username = texto(d, 'username', 'el usuario', 40).toLocaleLowerCase('es'); const role = d.role as Rol; const clave = String(d.password ?? ''); validarClave(clave);
  if (!/^[a-zñ0-9._-]{2,40}$/.test(username)) throw new Falla('El usuario solo puede tener letras, números, puntos y guiones, sin espacios ni tildes.');
  if (!ROLES.includes(role)) throw new Falla('Elige un rol válido.');
  const u = { id: `user-${crypto.randomUUID()}`, name: texto(d, 'name', 'el nombre', 100), username, email: texto(d, 'email', 'el correo', 160), area: texto(d, 'area', 'el área', 80), role };
  if (usuarios().some((x) => x.username === username)) throw new Falla('Ese nombre de usuario ya existe.');
  // El nombre identifica al responsable en tareas e investigaciones, así que tampoco se repite.
  if (usuarios().some((x) => x.name.toLocaleLowerCase('es') === u.name.toLocaleLowerCase('es'))) throw new Falla('Ya hay una persona con ese nombre. Agrega el segundo apellido para distinguirla.');
  guardarUsuario(u, clave);
  db().prepare('INSERT INTO correos VALUES (?,?,?,?,?)').run(crypto.randomUUID(), ahora(), u.email, 'NEXO ERP · Tu cuenta fue creada', 'Preparado');
  return { ok: true };
});
export const PATCH = ruta(async (req) => {
  const yo = await exigirSuper(); const d = await cuerpo(req, 10_000); const u = usuarios().find((x) => x.id === d.id); if (!u) throw new Falla('No encontramos a esa persona.', 404);
  if (d.accion === 'clave') {
    if (u.id === yo.id) throw new Falla('Para tu propia contraseña usa “Mi contraseña”.');
    const clave = claveTemporal(); db().prepare('UPDATE usuarios SET clave=? WHERE id=?').run(cifrar(clave), u.id); cerrarSesionesDe(u.id); olvidarFallos(u.username); return { clave };
  }
  if (u.role === 'superadmin') throw new Falla('La cuenta del superusuario está protegida.', 403);
  if (d.accion === 'activar') { db().prepare('UPDATE usuarios SET active=? WHERE id=?').run(u.active ? 0 : 1, u.id); if (u.active) cerrarSesionesDe(u.id); return { ok: true }; }
  throw new Falla('Esa acción no existe.');
});
