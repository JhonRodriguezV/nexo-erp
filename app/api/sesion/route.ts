import { abrirSesion, anotarFallo, cerrarSesion, coincide, cuerpo, db, ES_DEMO, Falla, guardarUsuario, hayUsuarios, olvidarFallos, revisarIntentos, ruta, sesion, texto, transaccion, validarClave } from '@/lib/servidor';

export const dynamic = 'force-dynamic';
export const GET = ruta(async () => { const base = db(); return { usuario: await sesion(), instalar: !hayUsuarios(), demo: ES_DEMO && !!base.prepare("SELECT 1 FROM usuarios WHERE id='u-laura'").get() }; });
export const POST = ruta(async (req) => {
  const d = await cuerpo(req, 5000); const username = texto(d, 'usuario', 'el usuario', 40).toLocaleLowerCase('es'); const clave = String(d.clave ?? '');
  if (d.instalar) {
    validarClave(clave); const name = texto(d, 'nombre', 'tu nombre', 100); const id = `user-${crypto.randomUUID()}`;
    transaccion(() => { if (hayUsuarios()) throw new Falla('NEXO ya está configurado. Ingresa con tu usuario.'); guardarUsuario({ id, name, username, email: '', area: 'Dirección', cargo: '', role: 'superadmin' }, clave); });
    await abrirSesion(req, id, true); return { ok: true };
  }
  revisarIntentos(username);
  const f = db().prepare('SELECT id, clave FROM usuarios WHERE username=? AND active=1').get(username) as { id: string; clave: string } | undefined;
  if (!coincide(clave.slice(0, 200), f?.clave) || !f) { anotarFallo(username); throw new Falla('El usuario o la contraseña no son correctos.', 401); }
  olvidarFallos(username); await abrirSesion(req, f.id, d.recordar === true);
  return { ok: true };
});
export const DELETE = ruta(async () => { await cerrarSesion(); });
