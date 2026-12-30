import 'server-only';
import { join } from 'node:path';
import PDFDocument from 'pdfkit';
import { type Auditoria, estadoEmision, fechaCorta, fechaHora, resultadosDe, textoPauta, tipoPauta, tipoPrueba } from './auditoria';

/* eslint-disable @typescript-eslint/no-explicit-any -- lee el documento completo del proyecto */
type Doc = any;
export type ArchivoIndice = { ruta: string; origen: string; autor: string; fecha: string; bytes: number; sha256: string; estado: string };
const TINTA = '#1f2125'; const SUAVE = '#5a5d64'; const NARANJA = '#cf4b00'; const VERDE = '#17724d'; const ROJO = '#a8322b'; const LINEA = '#d5d3ce';

export function crearInforme(producto: Doc, flujo: Doc, a: Auditoria, archivos: ArchivoIndice[], por: string): Promise<Buffer> {
  const fuentes = join(/* turbopackIgnore: true */ process.cwd(), 'recursos');
  const d = new PDFDocument({ size: 'LETTER', margins: { top: 54, bottom: 58, left: 50, right: 50 }, bufferPages: true, font: join(fuentes, 'Geist-Regular.ttf'), lang: 'es-CO', info: { Title: `Expediente ${producto.code} ${producto.name}`, Author: 'NEXO ERP', Subject: 'ISO 9001:2026, numeral 8.3' } });
  d.registerFont('n', join(fuentes, 'Geist-Regular.ttf')); d.registerFont('b', join(fuentes, 'Geist-Bold.ttf'));
  const partes: Buffer[] = []; const listo = new Promise<Buffer>((bien, mal) => { d.on('data', (p: Buffer) => partes.push(p)); d.on('end', () => bien(Buffer.concat(partes))); d.on('error', mal); });
  const X = 50; const ANCHO = d.page.width - 100; const fondo = () => d.page.height - 58;
  const espacio = (alto: number) => { if (d.y + alto > fondo()) d.addPage(); };
  const texto = (t: string, o: { negrita?: boolean; tam?: number; color?: string; antes?: number } = {}) => { d.font(o.negrita ? 'b' : 'n').fontSize(o.tam ?? 10).fillColor(o.color ?? TINTA); d.y += o.antes ?? 0; espacio(d.heightOfString(t, { width: ANCHO })); d.text(t, X, d.y, { width: ANCHO }); };
  const titulo = (t: string) => { espacio(110); d.y += 20; texto(t, { negrita: true, tam: 15 }); d.y += 3; d.moveTo(X, d.y).lineTo(X + ANCHO, d.y).lineWidth(2).strokeColor(NARANJA).stroke(); d.y += 9; };
  const sub = (t: string) => { espacio(105); texto(t, { negrita: true, tam: 11.5, antes: 9 }); d.y += 5; };

  /** Tabla que parte las filas entre páginas y repite el encabezado. */
  const tabla = (cabezas: string[], pesos: number[], filas: (string | number)[][], vacio: string, color?: (fila: number, col: number) => string | undefined) => {
    if (!filas.length) { texto(vacio, { color: SUAVE }); return; }
    const total = pesos.reduce((s, p) => s + p, 0); const anchos = pesos.map((p) => (p / total) * ANCHO); const P = 5;
    const altoDe = (celdas: string[], negrita: boolean) => { d.font(negrita ? 'b' : 'n').fontSize(8.5); return Math.max(...celdas.map((c, i) => d.heightOfString(c || ' ', { width: anchos[i] - P * 2 }))) + P * 2; };
    const pintar = (celdas: string[], alto: number, cabeza: boolean, n = -1) => {
      const y = d.y; let x = X; if (cabeza) d.rect(X, y, ANCHO, alto).fill('#eeece8');
      celdas.forEach((c, i) => { d.font(cabeza ? 'b' : 'n').fontSize(8.5).fillColor((!cabeza && color?.(n, i)) || TINTA).text(c || ' ', x + P, y + P, { width: anchos[i] - P * 2, height: alto - P, ellipsis: true }); x += anchos[i]; });
      d.moveTo(X, y + alto).lineTo(X + ANCHO, y + alto).lineWidth(0.6).strokeColor(LINEA).stroke(); d.x = X; d.y = y + alto;
    };
    const altoCabeza = altoDe(cabezas, true); const maximo = fondo() - 54 - altoCabeza;
    const textos = filas.map((f) => f.map(String)); espacio(altoCabeza + Math.min(altoDe(textos[0], false), maximo)); pintar(cabezas, altoCabeza, true);
    textos.forEach((f, n) => { const alto = Math.min(altoDe(f, false), maximo); if (d.y + alto > fondo()) { d.addPage(); pintar(cabezas, altoCabeza, true); } pintar(f, alto, false, n); });
    d.y += 6;
  };

  // ---------- Portada y resumen ----------
  texto('Expediente de diseño y desarrollo', { color: SUAVE, tam: 11 }); texto(`${producto.code}  ${producto.name}`, { negrita: true, tam: 23 });
  texto(`Evidencia organizada según ISO 9001:2026, numeral 8.3. Generado el ${fechaHora(new Date().toISOString())} por ${por}.`, { antes: 5, color: SUAVE }); d.y += 10;
  tabla(['Gerencia', 'Coordinación', 'Cliente', 'Unidades', 'Inicio', 'Fecha objetivo', 'Estado'], [15, 15, 15, 9, 12, 13, 14], [[a.gerente || 'Sin registrar', a.coordinador || 'Sin registrar', producto.client || 'Interno', producto.quantity, fechaCorta(producto.startDate), fechaCorta(producto.targetDate), producto.completionApprovedAt ? `Cerrado el ${fechaCorta(producto.completionApprovedAt)}` : 'Abierto']], '');
  if (producto.objective) texto(`Objetivo: ${producto.objective}`, { antes: 2 });
  titulo('Resumen de evidencias');
  texto(a.faltantes.length ? `${a.faltantes.length === 1 ? 'Falta 1 punto' : `Faltan ${a.faltantes.length} puntos`} por completar.` : 'Todos los puntos tienen evidencia registrada.', { negrita: true, color: a.faltantes.length ? ROJO : VERDE }); const danados = archivos.filter((f) => f.estado === 'Alterado' || f.estado === 'No disponible').length;
  if (danados) texto(`${danados === 1 ? 'Hay 1 archivo de evidencia que no está disponible o cambió' : `Hay ${danados} archivos de evidencia que no están disponibles o cambiaron`} después de subirse. Mira la sección Archivos de evidencia.`, { color: ROJO, antes: 3 });
  d.y += 6;
  const puntos = a.numerales.flatMap((n) => n.puntos.map((p, i) => ({ ...p, n: i === 0 ? `${n.numeral} ${n.nombre}` : '' })));
  tabla(['Numeral', 'Punto', 'Evidencia', 'Estado'], [17, 30, 40, 13], puntos.map((p) => [p.n, p.texto, p.detalle, p.ok ? 'Registrado' : 'Falta']), '', (f, c) => (c === 3 ? (puntos[f].ok ? VERDE : ROJO) : undefined));
  texto('Este informe reúne registros. La conformidad con la norma la determina el auditor sobre el sistema de gestión completo.', { tam: 8.5, color: SUAVE, antes: 2 });

  titulo('De lo pedido a lo comprobado');
  tabla(['Pauta', 'Investigación', 'Fabricación', 'Prueba', 'Resultado'], [29, 18, 17, 17, 22], a.matriz.map((m) => [`${m.codigo} ${m.pauta}`, m.investigaciones, m.fabricaciones, m.pruebas, m.resultado]), 'El proyecto no tiene pautas definidas.', (f, c) => (c === 4 ? (a.matriz[f].ok ? VERDE : ROJO) : undefined));

  // ---------- Detalle por numeral ----------
  titulo('8.3.2 Planificación');
  texto(`Recursos: ${producto.resources || 'sin indicar'}. Participación del cliente: ${typeof producto.clientInvolved === 'boolean' ? (producto.clientInvolved ? 'sí' : 'no') : 'sin definir'}.`); d.y += 6;
  tabla(['Actividad', 'Tipo', 'Responsable', 'Fecha prevista', 'Avance'], [36, 17, 21, 15, 11], [
    ...a.investigaciones.map((t) => [t.title, 'Investigación', t.owner, fechaCorta(t.dueDate), t.reviewStatus ? 'En revisión' : a.emisiones.some((r) => r.taskId === t.id && (!r.approval || r.approval === 'Aprobada')) ? 'Terminada' : 'Abierta']),
    ...a.pasos.map((p) => [`${p.name}${p.manufacturerCompany ? ` (${p.manufacturerCompany}, ${p.manufacturingOrigin})` : ''}`, 'Fabricación', p.owner, fechaCorta(p.expectedCompletionDate), `${p.progress ?? 0}%`]), ...a.pruebas.map((t) => [t.title, tipoPrueba(t), t.owner, fechaCorta(t.dueDate), t.status]),
  ], 'Sin actividades registradas.');
  titulo('8.3.3 Entradas');
  texto(`Si falla: ${producto.failureImpact ? producto.failureImpact.toLowerCase() : 'sin definir'}. Antecedentes: ${producto.priorDesign || 'ninguno indicado'}.`); d.y += 6;
  tabla(['Código', 'Tipo', 'Pauta', 'Versión', 'Vigente'], [10, 12, 56, 10, 12], (producto.requirements ?? []).map((r: Doc) => [r.code, tipoPauta(r), textoPauta(r), r.version, r.active ? 'Sí' : 'Retirada']), 'Sin pautas.');
  titulo('8.3.4 Controles'); sub('Revisión de resultados');
  tabla(['Investigación', 'Emisión', 'Autor', 'Decisión', 'Revisó', 'Fecha', 'Comentario'], [22, 9, 14, 12, 14, 12, 20], [...a.emisiones].reverse().map((r) => [a.investigaciones.find((t) => t.id === r.taskId)?.title ?? '', r.revision, r.author ?? 'Sin registrar', estadoEmision(r), r.approvedBy ?? '', fechaCorta(r.approvedAt ?? r.createdAt), r.approvalComment ?? '']), 'Sin emisiones.');
  sub('Verificación de piezas');
  tabla(['Registro', 'Persona', 'Fecha'], [58, 22, 20], [...(flujo.history ?? [])].reverse().filter((h: Doc) => /^Verificación del coordinador/.test(h.text)).map((h: Doc) => [h.text, h.by ?? '', fechaHora(h.date)]), 'Sin piezas verificadas.');
  sub('Verificación y validación');
  tabla(['Prueba', 'Tipo', 'Criterio', 'Resultado', 'Medido u observado', 'Registró', 'Fecha'], [16, 13, 20, 13, 24, 12, 12], a.pruebas.flatMap((t) => resultadosDe(t).map((r) => [t.title, tipoPrueba(t), t.description ?? '', r.outcome, `${r.note.replace(/[.\s]+$/, '')}.${r.participants ? ` Participaron: ${r.participants}.` : ''}${r.evidenceName ? ` Archivo: ${r.evidenceName}.` : ''}`, r.by, fechaCorta(r.date)])), 'Sin resultados de pruebas.');
  sub('Fallas y correcciones');
  tabla(['Prueba', 'Alerta', 'Qué falló', 'Se corrigió', 'Reportó', 'Fecha'], [18, 10, 30, 26, 14, 12], a.pruebas.flatMap((t) => (t.failureReports ?? []).map((r: Doc) => [t.title, r.severity, r.summary, [...r.researchTaskIds.map((i: string) => a.investigaciones.find((x) => x.id === i)?.title), ...r.workStepIds.map((i: string) => a.pasos.find((x) => x.id === i)?.name)].filter(Boolean).join('; '), r.createdBy, fechaCorta(r.createdAt)])), 'No se reportaron fallas.');
  titulo('8.3.5 Salidas');
  tabla(['Investigación', 'Emisión', 'Resultado', 'Cambios frente a la anterior', 'Archivo'], [20, 9, 33, 22, 18], a.emisiones.filter((r) => !r.approval || r.approval === 'Aprobada').reverse().map((r) => [a.investigaciones.find((t) => t.id === r.taskId)?.title ?? '', r.revision, r.result, r.note || 'Ninguno indicado', r.fileName || 'Sin archivo']), 'Sin resultados aprobados.');
  texto(producto.completionApprovedAt ? `Cierre aprobado por ${producto.completionApprovedBy} el ${fechaHora(producto.completionApprovedAt)}.` : 'El proyecto sigue abierto.', { antes: 2 });
  titulo('8.3.6 Cambios');
  tabla(['Pauta', 'Cambio', 'Antes', 'Ahora', 'Motivo', 'Qué afecta', 'Autorizó'], [9, 12, 18, 18, 17, 17, 17], a.cambios.map((c) => [c.code, c.action, c.before, c.after, c.reason, c.impact || 'Sin registrar', `${c.by ?? ''}, ${fechaCorta(c.date)}`]), 'No hubo cambios en las pautas.');
  titulo('Archivos de evidencia');
  tabla(['Archivo', 'Corresponde a', 'Autor', 'Fecha', 'Tamaño', 'Estado'], [34, 26, 14, 11, 9, 13], archivos.map((f) => [f.ruta, f.origen, f.autor, fechaCorta(f.fecha), f.bytes < 1048576 ? `${Math.max(1, Math.round(f.bytes / 1024))} KB` : `${(f.bytes / 1048576).toFixed(1).replace('.', ',')} MB`, f.estado]), 'Sin archivos.', (f, c) => (c === 5 && ['Alterado', 'No disponible'].includes(archivos[f].estado) ? ROJO : undefined));
  if (archivos.length) texto('La huella SHA-256 de cada archivo está en 04-Registros/indice-de-archivos.csv, dentro de la carpeta de evidencias.', { tam: 8.5, color: SUAVE });
  titulo('Histórico');
  tabla(['Fecha', 'Persona', 'Registro'], [18, 18, 64], [...(flujo.history ?? [])].reverse().map((h: Doc) => [fechaHora(h.date), h.by ?? '', h.text]), 'Sin registros.');

  const paginas = d.bufferedPageRange();
  for (let i = 0; i < paginas.count; i++) { d.switchToPage(i); d.page.margins.bottom = 0; d.font('n').fontSize(8).fillColor(SUAVE).text(`${producto.code} ${producto.name}`.slice(0, 80), X, d.page.height - 38, { width: ANCHO * 0.7, lineBreak: false }).text(`Página ${i + 1} de ${paginas.count}`, X, d.page.height - 38, { width: ANCHO, align: 'right', lineBreak: false }); }
  d.end();
  return listo;
}
