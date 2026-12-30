import { abrirSesion, anotarFallo, cerrarSesionesDe, cifrar, coincide, cuerpo, db, exigirSesion, Falla, olvidarFallos, revisarIntentos, ruta, validarClave } from '@/lib/servidor';

export const dynamic = 'force-dynamic';
export const POST = ruta(async (req) => {
  const u = await exigirSesion(); const d = await cuerpo(req, 5000); const nueva = String(d.nueva ?? ''); const llave = `clave-${u.id}`; revisarIntentos(llave);
  const f = db().prepare('SELECT clave FROM usuarios WHERE id=?').get(u.id) as { clave: string };
  if (!coincide(String(d.actual ?? ''), f.clave)) { anotarFallo(llave); throw new Falla('La contraseña actual no es correcta.'); }
  validarClave(nueva); olvidarFallos(llave);
  db().prepare('UPDATE usuarios SET clave=? WHERE id=?').run(cifrar(nueva), u.id); cerrarSesionesDe(u.id); await abrirSesion(req, u.id, true);
});
