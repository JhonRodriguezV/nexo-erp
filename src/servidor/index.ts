import { type Context, Hono } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { avance, ordenar, participa, pendientesDe, ruta } from '../compartido/reglas.ts';
import type { Persona, Suceso, Usuario } from '../compartido/tipos.ts';
import { abrirSesion, anotarFallo, cifrar, comprobar, huella, mismoTexto, olvidarFallos, quien, revisarIntentos, validarClave } from './acceso.ts';
import { crearProyecto, ejecutar } from './acciones.ts';
import { actualizar, ahora, anotar, type Datos, type Entorno, exigir, expediente, expedientes, Falla, insertar, nuevoId, texto } from './base.ts';
import { administrar, leerUsuario, listar } from './usuarios.ts';

type Ambiente = { Bindings: Entorno; Variables: { u: Usuario } };
type C = Context<Ambiente>;
const app = new Hono<Ambiente>().basePath('/api');
const MAX_ARCHIVO = 95 * 1024 * 1024;

async function cuerpo(c: C): Promise<Datos> {
  const crudo = await c.req.text();
  exigir(crudo.length <= 200_000, 'La información enviada es demasiado grande.', 413);
  try {
    const d = JSON.parse(crudo) as unknown;
    if (d && typeof d === 'object' && !Array.isArray(d)) return d as Datos;
  } catch { /* se responde abajo */ }
  throw new Falla('La información enviada no es válida.');
}
async function entrar(c: C, usuarioId: string) {
  const { token, segundos } = await abrirSesion(c.env.DB, usuarioId);
  setCookie(c, 'nexo', token, { httpOnly: true, secure: new URL(c.req.url).protocol === 'https:', sameSite: 'Lax', path: '/', maxAge: segundos });
}
const ip = (c: C) => c.req.header('cf-connecting-ip') ?? 'local';

app.onError((e, c) => {
  if (e instanceof Falla) return c.json({ error: e.message }, e.estado);
  if (String(e).includes('CONFLICTO')) return c.json({ error: 'Alguien más guardó un cambio al mismo tiempo. Revisa y vuelve a intentarlo.' }, 409);
  console.error(e);
  return c.json({ error: 'No se pudo guardar. Intenta de nuevo; si sigue igual, avisa al administrador.' }, 500);
});
app.notFound((c) => c.json({ error: 'No existe.' }, 404));

app.use('*', async (c, next) => {
  if (c.req.method !== 'GET') exigir(c.req.header('origin') === new URL(c.req.url).origin, 'Solicitud no permitida.', 403);
  await next();
  c.header('Cache-Control', 'no-store');
  c.header('X-Content-Type-Options', 'nosniff');
});

// ---------- Entrada ----------
app.get('/yo', async (c) => {
  const u = await quien(c.env.DB, getCookie(c, 'nexo'));
  const hay = u ?? (await c.env.DB.prepare('SELECT 1 FROM usuarios LIMIT 1').first());
  return c.json({ usuario: u, instalar: !hay });
});
app.post('/instalar', async (c) => {
  const d = await cuerpo(c); const llaves = [`instalar|${ip(c)}`];
  await revisarIntentos(c.env.DB, llaves);
  const bien = !!c.env.CODIGO_INSTALACION && (await mismoTexto(String(d.codigo ?? ''), c.env.CODIGO_INSTALACION));
  if (!bien) { await anotarFallo(c.env.DB, llaves); throw new Falla('El código de instalación no es correcto.', 403); }
  const usuario = leerUsuario(d); const clave = String(d.clave ?? ''); validarClave(clave, usuario);
  const id = nuevoId();
  const r = await c.env.DB.prepare("INSERT INTO usuarios (id, nombre, usuario, rol, area, clave, cambiarClave, creado) SELECT ?,?,?,'gerente','Gerencia',?,0,? WHERE NOT EXISTS (SELECT 1 FROM usuarios)")
    .bind(id, texto(d, 'nombre', 'tu nombre', 100), usuario, await cifrar(clave), ahora()).run();
  exigir(r.meta.changes, 'NEXO ya está instalado. Entra con tu usuario.');
  await entrar(c, id);
  return c.json({ ok: true });
});
app.post('/entrar', async (c) => {
  const d = await cuerpo(c); const usuario = String(d.usuario ?? '').trim().toLowerCase().slice(0, 60); const clave = String(d.clave ?? '').slice(0, 200);
  const llaves = [`${usuario}|${ip(c)}`, ip(c)];
  await revisarIntentos(c.env.DB, llaves);
  const fila = await c.env.DB.prepare('SELECT id, clave FROM usuarios WHERE usuario=? AND activo=1').bind(usuario).first<{ id: string; clave: string }>();
  if (!(await comprobar(clave, fila?.clave)) || !fila) { await anotarFallo(c.env.DB, llaves); throw new Falla('El usuario o la contraseña no son correctos.', 401); }
  await olvidarFallos(c.env.DB, llaves[0]);
  await entrar(c, fila.id);
  return c.json({ ok: true });
});
app.post('/salir', async (c) => {
  const token = getCookie(c, 'nexo');
  if (token) await c.env.DB.prepare('DELETE FROM sesiones WHERE huella=?').bind(await huella(token)).run();
  deleteCookie(c, 'nexo', { path: '/' });
  return c.json({ ok: true });
});

// ---------- De aquí en adelante hay que haber entrado ----------
app.use('*', async (c, next) => {
  const u = await quien(c.env.DB, getCookie(c, 'nexo'));
  exigir(u, 'Tu sesión terminó. Entra de nuevo.', 401);
  exigir(!u.cambiarClave || c.req.path === '/api/clave', 'Primero cambia tu contraseña temporal.', 403);
  c.set('u', u);
  await next();
});
app.post('/clave', async (c) => {
  const u = c.get('u'); const d = await cuerpo(c); const db = c.env.DB; const llaves = [`clave|${u.id}`];
  await revisarIntentos(db, llaves);
  const fila = await db.prepare('SELECT clave FROM usuarios WHERE id=?').bind(u.id).first<{ clave: string }>();
  if (!(await comprobar(String(d.actual ?? ''), fila?.clave))) { await anotarFallo(db, llaves); throw new Falla('La contraseña actual no es correcta.'); }
  const nueva = String(d.nueva ?? ''); validarClave(nueva, u.usuario); exigir(nueva !== d.actual, 'La contraseña nueva debe ser distinta.');
  await db.batch([actualizar(db, 'usuarios', u.id, { clave: await cifrar(nueva), cambiarClave: 0 }), db.prepare('DELETE FROM sesiones WHERE usuarioId=?').bind(u.id), anotar(db, u, null, 'Contraseña cambiada', u.nombre)]);
  await entrar(c, u.id);
  return c.json({ ok: true });
});
const personas = async (c: C) => (await c.env.DB.prepare('SELECT id, nombre, area, rol, activo FROM usuarios ORDER BY nombre').all<Persona>()).results;

app.get('/inicio', async (c) => {
  const u = c.get('u'); const [xs, gente] = await Promise.all([expedientes(c.env.DB, '1=1'), personas(c)]);
  const activos = xs.filter((x) => !['cerrado', 'anulado'].includes(x.proyecto.estado));
  return c.json({
    personas: gente,
    pendientes: ordenar(activos.flatMap((x) => pendientesDe(u, x))),
    proyectos: xs.map((x) => ({ proyecto: x.proyecto, ruta: ruta(x), avance: avance(x) })),
    equipo: gente.filter((g) => g.activo && participa(g)).map((g) => { const l = activos.flatMap((x) => pendientesDe(g, x)); return { id: g.id, pendientes: l.length, vencidos: l.filter((i) => i.vencido).length }; }),
  });
});
app.get('/proyectos/:id', async (c) => {
  const [x, gente, h] = await Promise.all([
    expediente(c.env.DB, c.req.param('id')), personas(c),
    c.env.DB.prepare('SELECT * FROM historial WHERE proyectoId=? ORDER BY id DESC').bind(c.req.param('id')).all<Suceso>(),
  ]);
  return c.json({ x, personas: gente, historial: h.results, pendientes: ordenar(pendientesDe(c.get('u'), x)) });
});
app.post('/proyectos', async (c) => c.json({ id: await crearProyecto(c.env.DB, c.get('u'), await cuerpo(c)) }));
app.post('/proyectos/:id/:accion', async (c) => {
  await ejecutar(c.env.DB, c.get('u'), c.req.param('accion'), c.req.param('id'), await cuerpo(c));
  return c.json({ ok: true });
});
app.get('/usuarios', async (c) => c.json(await listar(c.env.DB, c.get('u'))));
app.post('/usuarios/:accion', async (c) => c.json(await administrar(c.env.DB, c.get('u'), c.req.param('accion'), await cuerpo(c))));

// ---------- Archivos ----------
app.put('/archivos/:proyectoId', async (c) => {
  const u = c.get('u'); exigir(participa(u), 'Tu perfil es de solo consulta.', 403);
  const { proyecto } = await expediente(c.env.DB, c.req.param('proyectoId')); exigir(proyecto.estado === 'en_curso', 'El proyecto no está en curso.');
  const bytes = Number(c.req.header('content-length')); const nombre = (c.req.query('nombre') ?? '').replace(/[\p{Cc}/\\]/gu, '_').slice(0, 180);
  exigir(nombre && bytes > 0 && c.req.raw.body, 'Elige un archivo que no esté vacío.');
  exigir(bytes <= MAX_ARCHIVO, 'El archivo pesa más de 95 MB. Comprímelo o divídelo.', 413);
  const id = nuevoId();
  // Tipos de Workers y del DOM describen el mismo flujo con nombres distintos.
  const guardado = await c.env.ARCHIVOS.put(`${proyecto.id}/${id}`, c.req.raw.body as never);
  exigir(guardado, 'No se pudo guardar el archivo. Intenta de nuevo.');
  await insertar(c.env.DB, 'archivos', { id, proyectoId: proyecto.id, nombre, bytes: guardado.size, subidoPor: u.id, creado: ahora() }).run();
  return c.json({ id });
});
app.get('/archivos/:id', async (c) => {
  const f = await c.env.DB.prepare('SELECT proyectoId, nombre FROM archivos WHERE id=?').bind(c.req.param('id')).first<{ proyectoId: string; nombre: string }>();
  const objeto = f && (await c.env.ARCHIVOS.get(`${f.proyectoId}/${c.req.param('id')}`));
  exigir(f && objeto, 'No encontramos ese archivo.', 404);
  return new Response(objeto.body as unknown as ReadableStream, {
    headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(objeto.size), 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(f.nombre)}`, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store' },
  });
});

export default app;
