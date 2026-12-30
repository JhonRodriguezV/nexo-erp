import { nombreRol, puedeAdministrar, puedeCrear, type Rol, ROLES } from '@/lib/roles';
import { ahora, cerrarSesionesDe, cifrar, claveTemporal, cuerpo, db, exigirSesion, Falla, guardarUsuario, olvidarFallos, ruta, texto, usuarios, validarClave } from '@/lib/servidor';

export const dynamic = 'force-dynamic';
async function exigirPermiso() { const u = await exigirSesion(); if (!puedeCrear[u.role].length) throw new Falla('Tu perfil no administra cuentas.', 403); return u; }
const correos = () => (db().prepare('SELECT id, at, destino, subject, status FROM correos ORDER BY at DESC LIMIT 50').all() as Record<string, string>[]).map(({ destino, ...c }) => ({ ...c, to: destino }));
export const GET = ruta(async () => { const yo = await exigirPermiso(); return { usuarios: usuarios(), correos: yo.role === 'coordinator' ? [] : correos() }; });
export const POST = ruta(async (req) => {
  const yo = await exigirPermiso(); const d = await cuerpo(req, 10_000);
  const username = texto(d, 'username', 'el usuario', 40).toLocaleLowerCase('es'); const role = d.role as Rol; const clave = String(d.password ?? ''); validarClave(clave);
  if (!/^[a-zñ0-9._-]{2,40}$/.test(username)) throw new Falla('El usuario solo puede tener letras, números, puntos y guiones, sin espacios ni tildes.');
  if (!ROLES.includes(role)) throw new Falla('Elige un rol válido.');
  if (!puedeCrear[yo.role].includes(role)) throw new Falla(`Tu perfil no puede crear cuentas de ${nombreRol[role]}.`, 403);
  const u = { id: `user-${crypto.randomUUID()}`, name: texto(d, 'name', 'el nombre', 100), username, email: texto(d, 'email', 'el correo', 160), area: texto(d, 'area', 'el área', 80), cargo: d.cargo ? texto(d, 'cargo', 'el cargo', 80) : '', role };
  if (usuarios().some((x) => x.username === username)) throw new Falla('Ese nombre de usuario ya existe.');
  // El nombre identifica al responsable en tareas e investigaciones, así que tampoco se repite.
  if (usuarios().some((x) => x.name.toLocaleLowerCase('es') === u.name.toLocaleLowerCase('es'))) throw new Falla('Ya hay una persona con ese nombre. Agrega el segundo apellido para distinguirla.');
  guardarUsuario(u, clave);
  db().prepare('INSERT INTO correos VALUES (?,?,?,?,?)').run(crypto.randomUUID(), ahora(), u.email, 'NEXO ERP · Tu cuenta fue creada', 'Preparado');
  return { ok: true };
});
export const PATCH = ruta(async (req) => {
  const yo = await exigirPermiso(); const d = await cuerpo(req, 10_000); const u = usuarios().find((x) => x.id === d.id); if (!u) throw new Falla('No encontramos a esa persona.', 404);
  if (u.id === yo.id) throw new Falla('Para tu propia contraseña usa “Mi contraseña”.');
  // El superusuario puede dar una contraseña nueva a otro superusuario, pero no desactivarlo.
  if (!puedeAdministrar(yo.role, u.role) && !(yo.role === 'superadmin' && d.accion === 'clave')) throw new Falla(`Tu perfil no puede administrar cuentas de ${nombreRol[u.role]}.`, 403);
  if (d.accion === 'clave') {
    const clave = claveTemporal(); db().prepare('UPDATE usuarios SET clave=? WHERE id=?').run(cifrar(clave), u.id); cerrarSesionesDe(u.id); olvidarFallos(u.username); return { clave };
  }
  if (d.accion === 'activar') { db().prepare('UPDATE usuarios SET active=? WHERE id=?').run(u.active ? 0 : 1, u.id); if (u.active) cerrarSesionesDe(u.id); return { ok: true }; }
  throw new Falla('Esa acción no existe.');
});
