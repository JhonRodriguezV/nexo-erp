import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aComprar, avance, cumplimiento, faltaParaCerrar, hoy, listaUsoReal, pendientesDe, piezaBloqueada, puedeAprobar, ruta, situacion } from '../src/compartido/reglas.ts';
import type { Expediente } from '../src/compartido/tipos.ts';

const ger = { id: 'g', rol: 'gerente' } as const; const coo = { id: 'c', rol: 'coordinador' } as const; const col = { id: 'm', rol: 'colaborador' } as const;
function caso(): Expediente {
  const base = { proyectoId: 'p', creado: '2026-01-02T00:00:00Z' };
  return {
    proyecto: { id: 'p', numero: 1, nombre: 'Baliza', objetivo: '', cliente: '', unidades: 1, inicio: '2026-01-01', fecha: '2026-06-01', gerenteId: 'g', coordinadorId: 'c', riesgo: 'alto', antecedentes: '', sinRestricciones: 0, sinNormas: 0, participaCliente: 0, recursos: '', estado: 'en_curso', comentario: '', leccion: '', creado: '', aceptado: '2026-01-02', cerrado: null, cerradoPor: null, revision: 1 },
    requisitos: [{ id: 'r1', proyectoId: 'p', codigo: 'R-01', clase: 'debe', texto: 'IP67', criterio: 'Inmersión', version: 1, vigente: 1 }],
    disenos: [{ ...base, id: 'd1', titulo: 'Carcasa', responsableId: 'm', fecha: '2026-02-01', estado: 'aprobado', motivo: '', cubre: ['r1'] }],
    entregas: [{ ...base, id: 'e1', disenoId: 'd1', version: 1, resumen: '', cubre: ['R-01 v1'], archivoId: 'a', estado: 'aprobada', autorId: 'm', decideId: 'c', comentario: '', decidido: '' }],
    piezas: [{ ...base, id: 'z1', disenoId: 'd1', nombre: 'Carcasa', responsableId: 'm', fabricante: '', cantidad: 1, fecha: '2026-03-01', estado: 'verificada', vuelta: 1, motivo: '' }],
    pruebas: [], cambios: [], materiales: [], archivos: [],
  };
}
const prueba = (requisitoId: string | null, resultado: 'cumple' | 'no_cumple', creado = '2026-04-01') => ({ id: creado + requisitoId, proyectoId: 'p', requisitoId, resultado, medido: 'x', participantes: '', archivoId: null, autorId: 'c', creado, vigente: 1 });

test('nadie aprueba su propio trabajo', () => {
  const { proyecto: p } = caso();
  assert.equal(puedeAprobar(coo, p, 'm'), true);
  assert.equal(puedeAprobar(coo, p, 'c'), false);
  assert.equal(puedeAprobar(ger, p, 'c'), true);
  assert.equal(puedeAprobar(col, p, 'c'), false);
});
test('un requisito solo se prueba con diseño aprobado y pieza verificada', () => {
  const x = caso(); assert.equal(situacion(x, x.requisitos[0]).estado, 'lista');
  x.piezas[0].estado = 'recibida'; assert.equal(situacion(x, x.requisitos[0]).estado, 'espera');
  x.piezas = []; assert.match(situacion(x, x.requisitos[0]).falta, /pieza/);
  x.disenos[0].estado = 'por_aprobar'; assert.match(situacion(x, x.requisitos[0]).falta, /aprobar/);
  x.disenos = []; assert.match(situacion(x, x.requisitos[0]).falta, /diseño/);
});
test('una falla sigue en rojo hasta corregirla y luego permite repetir la prueba', () => {
  const x = caso(); x.pruebas = [prueba('r1', 'no_cumple')]; x.piezas[0].estado = 'rehacer';
  assert.equal(situacion(x, x.requisitos[0]).estado, 'no_cumple');
  assert.equal(ruta(x)[2].luz, 'corregir');
  x.piezas[0].estado = 'verificada'; assert.equal(situacion(x, x.requisitos[0]).estado, 'lista');
  x.pruebas.push(prueba('r1', 'cumple', '2026-05-01')); assert.equal(situacion(x, x.requisitos[0]).estado, 'cumple');
});
test('no se fabrica sin diseño aprobado', () => {
  const x = caso(); x.piezas[0].estado = 'por_iniciar'; assert.equal(piezaBloqueada(x, x.piezas[0]), false);
  x.disenos[0].estado = 'por_corregir'; assert.equal(piezaBloqueada(x, x.piezas[0]), true);
});
test('el cierre exige todo comprobado y la prueba en uso real', () => {
  const x = caso(); assert.ok(faltaParaCerrar(x).length); assert.equal(listaUsoReal(x), false);
  x.pruebas = [prueba('r1', 'cumple')]; assert.equal(listaUsoReal(x), true); assert.deepEqual(faltaParaCerrar(x), ['La prueba en uso real']);
  x.pruebas.push(prueba(null, 'cumple')); assert.deepEqual(faltaParaCerrar(x), []);
  assert.ok(cumplimiento(x).every((n) => !n.falta.length)); assert.ok(avance(x) < 100);
  assert.equal(pendientesDe(ger, x)[0].titulo, 'Cierra el proyecto');
});
test('cada persona ve solo lo que le toca', () => {
  const x = caso(); x.disenos[0].estado = 'por_aprobar'; x.entregas[0].estado = 'por_aprobar';
  assert.match(pendientesDe(coo, x)[0].titulo, /Aprueba/); assert.equal(pendientesDe(col, x).length, 0); assert.equal(pendientesDe(ger, x).length, 0);
  x.entregas[0].autorId = 'c'; assert.match(pendientesDe(ger, x)[0].titulo, /Aprueba/);
});
test('el día es el de Colombia, también de noche', () => {
  assert.equal(hoy(new Date('2027-01-13T01:30:00Z')), '2027-01-12');
  assert.equal(hoy(new Date('2027-01-13T05:30:00Z')), '2027-01-13');
});
test('lo que vence hoy no está vencido', () => {
  const x = caso(); x.disenos[0].estado = 'en_curso';
  assert.equal(pendientesDe(col, x, '2026-02-01')[0].vencido, false); assert.equal(pendientesDe(col, x, '2026-02-02')[0].vencido, true);
});
test('cantidad a comprar', () => { assert.equal(aComprar({ porUnidad: 1, extra: 10 }, 100), 110); assert.equal(aComprar({ porUnidad: 4, extra: 8 }, 100), 432); assert.equal(aComprar({ porUnidad: 1, extra: 5 }, 10), 11); });
