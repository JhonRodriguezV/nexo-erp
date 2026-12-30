import { useState } from 'react';
import { codigoProyecto, type Etapa } from '../../compartido/reglas.ts';
import type { Pendiente, Persona, Proyecto } from '../../compartido/tipos.ts';
import { Cargando, cuando, dia, Enlace, Mini, nombreDe, useDatos, useNexo, useTitulo } from '../base.tsx';

export interface DatosInicio { personas: Persona[]; pendientes: Pendiente[]; proyectos: { proyecto: Proyecto; ruta: Etapa[]; avance: number }[]; equipo: { id: string; pendientes: number; vencidos: number }[] }
export function ListaPendientes({ filas, proyectos }: { filas: Pendiente[]; proyectos?: Map<string, Proyecto> }) {
  return <ul className="lista">{filas.map((t) => { const p = proyectos?.get(t.proyectoId); return <li key={t.clave}><Enlace a={`/proyectos/${t.proyectoId}/${t.pestana}`} className={`pendiente ${t.vencido ? 'vencido' : ''}`}><b>{t.titulo}</b>{t.fecha ? <time dateTime={t.fecha}>{cuando(t.fecha)}</time> : <span />}<p>{p ? `${p.nombre}. ` : ''}{t.detalle}</p></Enlace></li>; })}</ul>;
}
export function Inicio() {
  useTitulo('Proyectos'); const { yo } = useNexo(); const { datos, error, cargar } = useDatos<DatosInicio>('/inicio'); const [ver, setVer] = useState<'activos' | 'terminados'>('activos');
  if (!datos) return <Cargando error={error} reintentar={cargar} />;
  const n = datos.pendientes.length; const mapa = new Map(datos.proyectos.map((p) => [p.proyecto.id, p.proyecto]));
  const terminado = (p: Proyecto) => p.estado === 'cerrado' || p.estado === 'anulado'; const filas = datos.proyectos.filter((p) => terminado(p.proyecto) === (ver === 'terminados'));
  return <div className="hoja pila-larga">
    {yo.rol !== 'consulta' && <section className="pila"><h1>{n ? `${yo.nombre.split(' ')[0]}, tienes ${n === 1 ? 'una cosa' : `${n} cosas`} por hacer` : `${yo.nombre.split(' ')[0]}, estás al día`}</h1>{n > 0 && <ListaPendientes filas={datos.pendientes} proyectos={mapa} />}</section>}
    <section className="pila"><div className="fila separa"><h2>{ver === 'activos' ? 'Proyectos en marcha' : 'Proyectos terminados'}</h2>{yo.rol === 'gerente' && <Enlace a="/proyectos/nuevo" className="boton principal">Nuevo proyecto</Enlace>}</div>
      {filas.length ? <ul className="lista">{filas.map(({ proyecto: p, ruta, avance }) => <li key={p.id}><Enlace a={`/proyectos/${p.id}`} className="proyecto"><div className="pila-corta"><h3><span className="cod">{codigoProyecto(p)}</span> {p.nombre}</h3><p className="suave chico">{p.estado === 'anulado' ? `Anulado: ${p.comentario}` : p.estado === 'cerrado' ? `Cerrado el ${dia(p.cerrado)}` : `Coordina ${nombreDe(datos.personas, p.coordinadorId)}. Entrega el ${dia(p.fecha)}.`}</p></div>{p.estado !== 'anulado' && <div className="fila"><Mini etapas={ruta} /><span className="cod">{avance}%</span></div>}</Enlace></li>)}</ul>
        : <div className="vacio"><p>{ver === 'terminados' ? 'Todavía no hay proyectos terminados.' : yo.rol === 'gerente' ? 'Crea el primero: son seis preguntas cortas.' : 'Cuando el gerente cree un proyecto, aparecerá aquí.'}</p></div>}
      <div><button className="enlace" onClick={() => setVer(ver === 'activos' ? 'terminados' : 'activos')}>{ver === 'activos' ? 'Ver proyectos terminados' : 'Volver a los proyectos en marcha'}</button></div></section></div>;
}
