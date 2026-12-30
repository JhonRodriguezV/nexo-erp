import type { D1Database } from '@cloudflare/workers-types';
import { esGerente } from '../compartido/reglas.ts';
import type { Usuario } from '../compartido/tipos.ts';
import { cifrar, claveTemporal, COLUMNAS } from './acceso.ts';
import { actualizar, ahora, anotar, type Datos, exigir, insertar, nuevoId, opcion, texto } from './base.ts';

const ROLES = ['gerente', 'coordinador', 'colaborador', 'consulta'] as const;
export const leerUsuario = (d: Datos) => {
  const usuario = texto(d, 'usuario', 'el usuario', 40).toLowerCase();
  exigir(/^[a-z0-9._-]{3,40}$/.test(usuario), 'El usuario debe tener entre 3 y 40 letras o números, sin espacios ni tildes.');
  return usuario;
};
const campos = (d: Datos) => ({ nombre: texto(d, 'nombre', 'el nombre', 100), correo: texto(d, 'correo', 'el correo', 160, false), area: texto(d, 'area', 'el área', 80, false), rol: opcion(d, 'rol', 'el perfil', ROLES) });

export const listar = async (db: D1Database, u: Usuario) => {
  exigir(esGerente(u), 'Solo un gerente administra el equipo.', 403);
  return (await db.prepare(`SELECT ${COLUMNAS} FROM usuarios ORDER BY activo DESC, nombre`).all<Usuario>()).results;
};
export async function administrar(db: D1Database, u: Usuario, accion: string, d: Datos): Promise<{ clave?: string }> {
  exigir(esGerente(u), 'Solo un gerente administra el equipo.', 403);
  if (accion === 'crear') {
    const usuario = leerUsuario(d); const fila = campos(d); const clave = claveTemporal();
    exigir(!(await db.prepare('SELECT 1 FROM usuarios WHERE usuario=?').bind(usuario).first()), 'Ese usuario ya existe. Prueba con otro.');
    await db.batch([insertar(db, 'usuarios', { id: nuevoId(), usuario, ...fila, clave: await cifrar(clave), creado: ahora() }), anotar(db, u, null, 'Persona agregada', `${fila.nombre} (${fila.rol}).`)]);
    return { clave };
  }
  const id = texto(d, 'id', 'la persona', 60);
  const actual = await db.prepare(`SELECT ${COLUMNAS} FROM usuarios WHERE id=?`).bind(id).first<Usuario>();
  exigir(actual, 'No encontramos a esa persona.', 404);
  const cerrar = db.prepare('DELETE FROM sesiones WHERE usuarioId=?').bind(id);
  if (accion === 'editar') {
    const fila = campos(d); const activo = d.activo === true ? 1 : 0;
    exigir(id !== u.id || (activo && fila.rol === 'gerente'), 'No puedes quitarte el acceso ni el perfil de gerente a ti mismo.');
    await db.batch([actualizar(db, 'usuarios', id, { ...fila, activo }), ...(activo ? [] : [cerrar]), anotar(db, u, null, activo ? 'Persona actualizada' : 'Persona desactivada', `${fila.nombre} (${fila.rol}).`)]);
    return {};
  }
  exigir(accion === 'restablecer', 'Esa acción no existe.');
  exigir(id !== u.id, 'Para tu propia contraseña usa “Cambiar contraseña”.');
  const clave = claveTemporal();
  await db.batch([actualizar(db, 'usuarios', id, { clave: await cifrar(clave), cambiarClave: 1 }), cerrar, anotar(db, u, null, 'Contraseña restablecida', actual.nombre)]);
  return { clave };
}
