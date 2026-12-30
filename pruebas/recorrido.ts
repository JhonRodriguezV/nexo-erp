// Recorre un proyecto completo contra el servidor real (local), con base de datos nueva.
// Uso: npm run test:api
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Expediente } from '../src/compartido/tipos.ts';

const datos = mkdtempSync(join(tmpdir(), 'nexo-')); const PUERTO = 8799; const URL_ = `http://localhost:${PUERTO}`; const CODIGO = 'codigo-de-prueba';
execFileSync('npx', ['wrangler', 'd1', 'migrations', 'apply', 'nexo-erp', '--local', '--persist-to', datos], { stdio: 'ignore' });
const servidor = spawn('npx', ['wrangler', 'dev', '--port', String(PUERTO), '--persist-to', datos, '--var', `CODIGO_INSTALACION:${CODIGO}`], { stdio: ['ignore', 'pipe', 'pipe'], detached: true });
let registro = ''; servidor.stdout.on('data', (d) => { registro += d; }); servidor.stderr.on('data', (d) => { registro += d; });

type Resp = { estado: number; d: Record<string, unknown> & { error?: string } };
class Cliente {
  cookie = '';
  async pedir(metodo: string, ruta: string, cuerpo?: unknown, origen = URL_): Promise<Resp> {
    const r = await fetch(`${URL_}/api${ruta}`, { method: metodo, headers: { origin: origen, cookie: this.cookie }, body: cuerpo === undefined || metodo === 'GET' ? undefined : cuerpo instanceof Uint8Array ? cuerpo as BodyInit : JSON.stringify(cuerpo) });
    const c = r.headers.get('set-cookie'); if (c) this.cookie = c.split(';')[0];
    return { estado: r.status, d: (await r.json()) as Resp['d'] };
  }
  async ok(metodo: string, ruta: string, cuerpo?: unknown) { const r = await this.pedir(metodo, ruta, cuerpo); assert.equal(r.estado, 200, `${ruta}: ${r.d.error}`); return r.d; }
  async no(estado: number, patron: RegExp, ruta: string, cuerpo: unknown = {}, metodo = 'POST') { const r = await this.pedir(metodo, ruta, cuerpo); assert.equal(r.estado, estado, `${ruta}: ${JSON.stringify(r.d)}`); assert.match(r.d.error ?? '', patron); }
}
const paso = (t: string) => console.log(`✓ ${t}`);

async function recorrido() {
  for (let i = 0; i < 60; i++) { try { await fetch(`${URL_}/api/yo`); break; } catch { await new Promise((r) => setTimeout(r, 500)); } }
  const ger = new Cliente(); const nadie = new Cliente();
  await nadie.no(401, /sesión/, '/inicio', undefined, 'GET');
  await nadie.no(403, /código/, '/instalar', { codigo: 'malo', nombre: 'X', usuario: 'intruso', clave: 'una-clave-larga' });
  await ger.ok('POST', '/instalar', { codigo: CODIGO, nombre: 'Gloria Gerente', usuario: 'gloria', clave: 'faro-pista-27' });
  await nadie.no(400, /ya está instalado/, '/instalar', { codigo: CODIGO, nombre: 'X', usuario: 'intruso', clave: 'una-clave-larga' });
  paso('instalación: una sola vez y con código');

  const crear = async (nombre: string, usuario: string, rol: string) => {
    const { clave } = await ger.ok('POST', '/usuarios/crear', { nombre, usuario, rol, area: '', correo: '' }); const c = new Cliente();
    await c.ok('POST', '/entrar', { usuario, clave }); await c.no(403, /temporal/, '/inicio', undefined, 'GET');
    await c.ok('POST', '/clave', { actual: clave, nueva: `clave-segura-${rol.slice(0, 3)}9` }); return c;
  };
  const coo = await crear('Carlos Coordina', 'carlos', 'coordinador'); const col = await crear('Mario Taller', 'mario', 'colaborador'); const con = await crear('Ana Consulta', 'ana', 'consulta');
  const gente = (await ger.ok('GET', '/usuarios')) as unknown as { id: string; usuario: string }[]; const id = (u: string) => gente.find((g) => g.usuario === u)!.id;
  await col.no(403, /gerente/, '/usuarios/crear', { nombre: 'x', usuario: 'xxx', rol: 'gerente' });
  assert.equal((await ger.pedir('POST', '/proyectos', {}, 'https://otro-sitio.com')).estado, 403);
  paso('equipo: contraseñas temporales, permisos y origen externo rechazado');

  const encargo = { nombre: 'Baliza solar', objetivo: 'Marcar la calle de rodaje', cliente: 'Aeropuerto', unidades: 10, inicio: '2027-01-04', fecha: '2027-06-30', coordinadorId: id('carlos'), riesgo: 'alto', antecedentes: '', participaCliente: true, debe: ['Encender sola de noche', 'Resistir lluvia'], noDebe: ['Usar baterías de plomo'], normas: ['OACI Anexo 14'] };
  await coo.no(403, /gerente/, '/proyectos', encargo); await ger.no(400, /restricciones/, '/proyectos', { ...encargo, noDebe: [] }); await ger.no(400, /entrega/, '/proyectos', { ...encargo, fecha: '2026-01-01' });
  const p = (await ger.ok('POST', '/proyectos', encargo)).id as string; const R = `/proyectos/${p}`;
  const leer = async () => (await ger.ok('GET', R)).x as Expediente;
  await ger.no(400, /en curso/, `${R}/crear_diseno`); await ger.no(403, /coordinador/, `${R}/aceptar_encargo`);
  await coo.ok('POST', `${R}/devolver_encargo`, { comentario: '¿Cuánta autonomía?' });
  await ger.ok('POST', `${R}/corregir_encargo`, { ...encargo, debe: ['Encender sola 12 horas', 'Resistir lluvia'] });
  let x = await leer(); await coo.no(400, /R-01/, `${R}/aceptar_encargo`, { criterios: {} });
  await coo.ok('POST', `${R}/aceptar_encargo`, { criterios: Object.fromEntries(x.requisitos.map((r) => [r.id, `Se comprueba ${r.codigo}`])), recursos: 'Cámara de lluvia' });
  paso('encargo: devuelto, corregido y aceptado con forma de comprobar cada punto');

  x = await leer(); const reqs = x.requisitos.map((r) => r.id); const r1 = x.requisitos.find((r) => r.codigo === 'R-01')!.id;
  await col.no(403, /perfil/, `${R}/crear_diseno`, {}); await coo.no(400, /fecha/, `${R}/crear_diseno`, { titulo: 'Carcasa', responsableId: id('mario'), fecha: '2028-01-01', cubre: reqs });
  await coo.no(400, /responsable/, `${R}/crear_diseno`, { titulo: 'Carcasa', responsableId: id('ana'), fecha: '2027-02-01', cubre: reqs });
  await coo.ok('POST', `${R}/crear_diseno`, { titulo: 'Baliza completa', responsableId: id('mario'), fecha: '2027-02-01', cubre: reqs });
  const d = (await leer()).disenos[0].id; await col.no(400, /Adjunta/, `${R}/entregar_diseno`, { id: d, resumen: 'V1' });
  const archivo = new TextEncoder().encode('contenido del zip'); await con.no(403, /consulta/, `/archivos/${p}?nombre=a.zip`, archivo, 'PUT');
  const subir = async () => (await col.ok('PUT', `/archivos/${p}?nombre=dise%C3%B1o.zip`, archivo)).id;
  const a = await subir(); const bajada = await fetch(`${URL_}/api/archivos/${a}`, { headers: { cookie: con.cookie } }); assert.equal(await bajada.text(), 'contenido del zip');
  assert.equal((await fetch(`${URL_}/api/archivos/${a}`)).status, 401);
  await coo.no(403, /responsable/, `${R}/entregar_diseno`, { id: d, resumen: 'V1', archivoId: a }); await col.ok('POST', `${R}/entregar_diseno`, { id: d, resumen: 'V1', archivoId: a });
  await col.no(403, /otra persona/, `${R}/decidir_diseno`, { id: d, aprueba: true }); await coo.no(400, /corregir/, `${R}/decidir_diseno`, { id: d, aprueba: false });
  await coo.ok('POST', `${R}/crear_pieza`, { disenoId: d, nombre: 'Prototipo', responsableId: id('mario'), fabricante: 'Taller', cantidad: 1, fecha: '2027-03-01' });
  const z = (await leer()).piezas[0].id; await col.no(400, /aprobarse/, `${R}/avanzar_pieza`, { id: z, desde: 'por_iniciar' });
  await coo.ok('POST', `${R}/decidir_diseno`, { id: d, aprueba: true });
  paso('diseño: archivo obligatorio y aprobación por otra persona');

  const fabricar = async (desde: string) => { for (const e of [desde, 'fabricando', 'en_camino']) await col.ok('POST', `${R}/avanzar_pieza`, { id: z, desde: e }); await col.no(403, /otra persona/, `${R}/verificar_pieza`, { id: z, aprueba: true }); await coo.ok('POST', `${R}/verificar_pieza`, { id: z, aprueba: true }); };
  await coo.no(400, /verificar|verificar la pieza/, `${R}/registrar_prueba`, { requisitoId: r1, resultado: 'cumple', medido: '12 h' });
  await fabricar('por_iniciar'); await con.no(403, /perfil/, `${R}/registrar_prueba`, { requisitoId: r1, resultado: 'cumple', medido: '12 h' });
  for (const r of reqs.filter((i) => i !== r1)) await coo.ok('POST', `${R}/registrar_prueba`, { requisitoId: r, resultado: 'cumple', medido: 'Conforme' });
  await coo.no(400, /Marca/, `${R}/registrar_prueba`, { requisitoId: r1, resultado: 'no_cumple', medido: 'Duró 7 h' });
  await coo.ok('POST', `${R}/registrar_prueba`, { requisitoId: r1, resultado: 'no_cumple', medido: 'Duró 7 h', disenos: [d], piezas: [z] });
  x = await leer(); assert.equal(x.disenos[0].estado, 'por_corregir'); assert.equal(x.piezas[0].estado, 'rehacer'); assert.equal(x.pruebas.filter((i) => i.vigente).length, 1);
  await col.no(400, /aprobarse/, `${R}/avanzar_pieza`, { id: z, desde: 'rehacer' });
  await col.ok('POST', `${R}/entregar_diseno`, { id: d, resumen: 'V2 con más batería', archivoId: await subir() }); await coo.ok('POST', `${R}/decidir_diseno`, { id: d, aprueba: true }); await fabricar('rehacer');
  paso('prueba fallida: obliga a corregir el diseño, rehacer la pieza y repetir las pruebas');

  await ger.no(400, /Todavía falta/, `${R}/cerrar_proyecto`); await coo.no(400, /al final/, `${R}/registrar_prueba`, { resultado: 'cumple', medido: 'ok', participantes: 'Cliente' });
  for (const r of reqs) await coo.ok('POST', `${R}/registrar_prueba`, { requisitoId: r, resultado: 'cumple', medido: 'Conforme' });
  await col.ok('POST', `${R}/pedir_cambio`, { clase: 'agregar', requisitoClase: 'debe', texto: 'Avisar batería baja', motivo: 'Lo pidió el cliente' });
  const k = (await leer()).cambios[0].id; await ger.no(400, /autorizar/, `${R}/decidir_cambio`, { id: k, aprueba: true });
  await coo.ok('POST', `${R}/evaluar_cambio`, { id: k, impacto: 'Nuevo indicador', criterio: 'Se enciende al 20 %', disenos: [d], piezas: [z] }); await coo.no(403, /gerente/, `${R}/decidir_cambio`, { id: k, aprueba: true });
  await ger.ok('POST', `${R}/decidir_cambio`, { id: k, aprueba: true }); x = await leer();
  const r3 = x.requisitos.find((r) => r.codigo === 'R-03')!; assert.ok(x.disenos[0].cubre.includes(r3.id)); assert.equal(x.disenos[0].estado, 'por_corregir'); assert.equal(x.pruebas.filter((i) => i.vigente).length, 0);
  paso('cambio: solicitado, evaluado, autorizado y con efecto en diseño, pieza y pruebas');

  await col.ok('POST', `${R}/entregar_diseno`, { id: d, resumen: 'V3', archivoId: await subir() }); await coo.ok('POST', `${R}/decidir_diseno`, { id: d, aprueba: true }); await fabricar('rehacer');
  for (const r of [...reqs, r3.id]) await coo.ok('POST', `${R}/registrar_prueba`, { requisitoId: r, resultado: 'cumple', medido: 'Conforme' });
  await coo.ok('POST', `${R}/registrar_prueba`, { resultado: 'cumple', medido: 'Una semana en pista', participantes: 'Cliente y taller' });
  await coo.no(403, /gerente/, `${R}/cerrar_proyecto`); await ger.ok('POST', `${R}/cerrar_proyecto`, { leccion: 'Calcular la batería con margen.' });
  await coo.no(400, /en curso/, `${R}/crear_diseno`); const h = (await ger.ok('GET', R)).historial as { usuarioNombre: string }[]; assert.ok(h.length > 40 && h.every((i) => i.usuarioNombre));
  paso(`cierre: solo con todo comprobado; ${h.length} registros en el historial`);

  const [uno, dos] = await Promise.all([ger.ok('POST', '/proyectos', encargo), ger.ok('POST', '/proyectos', { ...encargo, nombre: 'Otro' })]); assert.notEqual(uno.id, dos.id);
  const simultaneos = await Promise.all(Array.from({ length: 6 }, () => coo.pedir('POST', `/proyectos/${uno.id}/devolver_encargo`, { comentario: 'x' })));
  assert.equal(simultaneos.filter((s) => s.estado === 200).length, 1, JSON.stringify(simultaneos)); paso('guardado simultáneo: solo entra uno');
  const sql = (q: string) => { try { execFileSync('npx', ['wrangler', 'd1', 'execute', 'nexo-erp', '--local', '--persist-to', datos, '--command', q], { stdio: 'pipe' }); return true; } catch { return false; } };
  assert.equal(sql('SELECT 1'), true); assert.equal(sql("UPDATE historial SET detalle='x'"), false); assert.equal(sql('DELETE FROM historial'), false); assert.equal(sql('DELETE FROM pruebas'), false); paso('historial y pruebas: la base rechaza editarlos o borrarlos');
  await ger.ok('POST', '/usuarios/editar', { id: id('mario'), nombre: 'Mario Taller', rol: 'colaborador', area: '', correo: '', activo: false }); await col.no(401, /sesión/, '/inicio', undefined, 'GET'); await ger.no(400, /ti mismo/, '/usuarios/editar', { id: id('gloria'), nombre: 'G', rol: 'consulta', activo: true }); paso('persona desactivada: pierde el acceso al instante');
  for (let i = 0; i < 5; i++) await nadie.no(401, /no son correctos/, '/entrar', { usuario: 'gloria', clave: 'mala' }); await nadie.no(429, /Demasiados/, '/entrar', { usuario: 'gloria', clave: 'faro-pista-27' }); paso('contraseñas: se bloquea tras 5 intentos');
}
try { await recorrido(); console.log('\nRecorrido completo sin errores.'); } catch (e) { console.error(e, '\n', registro.slice(-3000)); process.exitCode = 1; } finally { process.kill(-servidor.pid!); }
