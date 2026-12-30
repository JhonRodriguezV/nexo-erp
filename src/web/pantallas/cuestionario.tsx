import { type FormEvent, useEffect, useRef, useState } from 'react';
import { cuantos, hoy } from '../../compartido/reglas.ts';
import type { Expediente, Persona, Riesgo } from '../../compartido/tipos.ts';
import { Campo, Cargando, dia, Enlace, ir, nombreDe, pedir, useBorrador, useDatos, useEnvio, useNexo, useTitulo } from '../base.tsx';
import type { DatosInicio } from './inicio.tsx';

interface Encargo { nombre: string; objetivo: string; cliente: string; participaCliente: boolean; debe: string[]; noDebe: string[]; sinRestricciones: boolean; normas: string[]; sinNormas: boolean; riesgo: Riesgo | ''; antecedentes: string; coordinadorId: string; unidades: number; inicio: string; fecha: string }
const vacio = (): Encargo => ({ nombre: '', objetivo: '', cliente: '', participaCliente: false, debe: [], noDebe: [], sinRestricciones: false, normas: [], sinNormas: false, riesgo: '', antecedentes: '', coordinadorId: '', unidades: 1, inicio: hoy(), fecha: '' });
const riesgos: [Riesgo, string, string][] = [['bajo', 'Es una molestia menor', 'Se arregla o se cambia sin afectar a nadie.'], ['medio', 'Detiene el trabajo', 'La operación para o se pierde dinero.'], ['alto', 'Puede hacerle daño a alguien', 'Hay riesgo para personas, aeronaves o instalaciones.']];
const NORMAS = ['OACI Anexo 14', 'RAC 14', 'FAA AC 150/5345', 'RETIE'];
const preguntas = ['¿Qué hay que hacer?', '¿Qué debe llevar o hacer?', '¿Qué no debe llevar ni hacer?', '¿Qué normas debe cumplir?', '¿Qué pasa si falla?', '¿Quién lo coordina y para cuándo?'];

export function Cuestionario({ id }: { id?: string }) {
  useTitulo(id ? 'Corregir encargo' : 'Nuevo proyecto');
  const { yo } = useNexo(); const inicio = useDatos<DatosInicio>('/inicio'); const [previo, setPrevio] = useState<Expediente | null>(null); const [error, setError] = useState('');
  useEffect(() => { if (id) pedir<{ x: Expediente }>(`/proyectos/${id}`).then((r) => setPrevio(r.x), (e: Error) => setError(e.message)); }, [id]);
  if (yo.rol !== 'gerente') return <Cargando error="Los proyectos los crea un gerente." />;
  if (!inicio.datos || (id && !previo)) return <Cargando error={inicio.error || error} reintentar={inicio.cargar} />;
  if (previo && !['por_revisar', 'devuelto'].includes(previo.proyecto.estado)) return <Cargando error="Este encargo ya fue aceptado. Para modificarlo, pide un cambio en el proyecto." />;
  return <Preguntas personas={inicio.datos.personas} previo={previo} />;
}
function Preguntas({ personas, previo }: { personas: Persona[]; previo: Expediente | null }) {
  const { yo, avisar } = useNexo(); const p = previo?.proyecto; const de = (c: string) => previo?.requisitos.filter((r) => r.clase === c).map((r) => r.texto) ?? [];
  const base: Encargo = p ? { nombre: p.nombre, objetivo: p.objetivo, cliente: p.cliente, participaCliente: !!p.participaCliente, debe: de('debe'), noDebe: de('no_debe'), sinRestricciones: !!p.sinRestricciones, normas: de('norma'), sinNormas: !!p.sinNormas, riesgo: p.riesgo, antecedentes: p.antecedentes, coordinadorId: p.coordinadorId, unidades: p.unidades, inicio: p.inicio, fecha: p.fecha } : vacio();
  const [e, setE, olvidar] = useBorrador<Encargo>(p ? `nexo-encargo-${p.id}-${p.revision}` : `nexo-encargo-${yo.id}`, base);
  const [paso, setPaso] = useState(p ? 6 : 0); const { error, ocupado, enviar, setError } = useEnvio(); const titulo = useRef<HTMLHeadingElement>(null);
  const poner = (c: Partial<Encargo>) => { setE((a) => ({ ...a, ...c })); setError(''); };
  useEffect(() => { titulo.current?.focus(); scrollTo(0, 0); }, [paso]);
  const coordinadores = personas.filter((g) => g.activo && g.rol === 'coordinador');
  const falta = [
    !e.nombre.trim() ? 'Ponle un nombre al proyecto.' : !e.objetivo.trim() ? 'Escribe para qué sirve.' : '',
    e.debe.length ? '' : 'Agrega al menos una cosa.', e.noDebe.length || e.sinRestricciones ? '' : 'Agrega una restricción o marca que no hay.', e.normas.length || e.sinNormas ? '' : 'Agrega una norma o marca que no aplica ninguna.',
    e.riesgo ? '' : 'Elige una opción.', !e.coordinadorId ? 'Elige quién coordina.' : !e.fecha || e.fecha < e.inicio ? 'Revisa la fecha de entrega.' : !(e.unidades >= 1) ? 'Revisa las unidades.' : '',
  ];
  const seguir = (ev: FormEvent) => {
    ev.preventDefault();
    if (paso < 6) { if (falta[paso]) setError(falta[paso]); else { setError(''); setPaso(paso + 1); } return; }
    const mal = falta.findIndex(Boolean); if (mal >= 0) { setPaso(mal); setError(falta[mal]); return; }
    void enviar(async () => { const r = await pedir<{ id?: string }>(p ? `/proyectos/${p.id}/corregir_encargo` : '/proyectos', e); olvidar(); avisar(`Encargo enviado a ${nombreDe(personas, e.coordinadorId)}.`); ir(`/proyectos/${p?.id ?? r.id}`); });
  };
  const cuerpo = [
    <><Campo nombre="Nombre del proyecto"><input value={e.nombre} maxLength={120} onChange={(x) => poner({ nombre: x.target.value })} placeholder="Ej. Baliza solar de borde" /></Campo>
      <Campo nombre="¿Para qué sirve?" ayuda="Una o dos frases."><textarea value={e.objetivo} maxLength={600} onChange={(x) => poner({ objetivo: x.target.value })} placeholder="Ej. Marcar el borde de la calle de rodaje sin tender cable." /></Campo>
      <Campo nombre="¿Para quién es? (opcional)"><input value={e.cliente} maxLength={120} onChange={(x) => poner({ cliente: x.target.value })} placeholder="Cliente o área" /></Campo>
      <label className="marca-campo"><input type="checkbox" checked={e.participaCliente} onChange={(x) => poner({ participaCliente: x.target.checked })} /><span>El cliente va a participar en las revisiones o pruebas</span></label></>,
    <ListaRapida tipo="" valores={e.debe} poner={(debe) => poner({ debe })} ejemplo="Ej. Encender sola durante 12 horas" />,
    <><ListaRapida tipo="no" valores={e.noDebe} poner={(noDebe) => poner({ noDebe, sinRestricciones: false })} ejemplo="Ej. Pesar más de 5 kg" />{!e.noDebe.length && <label className="marca-campo"><input type="checkbox" checked={e.sinRestricciones} onChange={(x) => poner({ sinRestricciones: x.target.checked })} /><span>No hay restricciones</span></label>}</>,
    <><ListaRapida tipo="norma" valores={e.normas} poner={(normas) => poner({ normas, sinNormas: false })} ejemplo="Ej. OACI Anexo 14, capítulo 5" sugeridas={NORMAS} />{!e.normas.length && <label className="marca-campo"><input type="checkbox" checked={e.sinNormas} onChange={(x) => poner({ sinNormas: x.target.checked })} /><span>No aplica ninguna norma</span></label>}</>,
    <><fieldset><legend className="oculto">Qué pasa si falla</legend><div className="opciones">{riesgos.map(([k, t, d]) => <label className="opcion" key={k}><input type="radio" name="riesgo" checked={e.riesgo === k} onChange={() => poner({ riesgo: k })} /><span><b>{t}</b><small>{d}</small></span></label>)}</div></fieldset>
      <Campo nombre="¿Se parece a algo que ya hicimos? (opcional)" ayuda="Sirve para no repetir errores."><textarea value={e.antecedentes} maxLength={600} onChange={(x) => poner({ antecedentes: x.target.value })} placeholder="Ej. A la baliza de 2024, que tuvo problemas de humedad." /></Campo></>,
    <>{coordinadores.length ? <Campo nombre="Coordinador" ayuda="Revisa el encargo, reparte el trabajo y verifica."><select value={e.coordinadorId} onChange={(x) => poner({ coordinadorId: x.target.value })}><option value="">Elige una persona</option>{coordinadores.map((g) => <option key={g.id} value={g.id}>{g.nombre}</option>)}</select></Campo> : <p className="nota">Todavía no hay coordinadores. <Enlace a="/equipo">Agrega uno en Equipo</Enlace>; lo que llevas escrito queda guardado.</p>}
      <div className="dos"><Campo nombre="Empieza"><input type="date" value={e.inicio} onChange={(x) => poner({ inicio: x.target.value })} /></Campo><Campo nombre="Se entrega"><input type="date" min={e.inicio} value={e.fecha} onChange={(x) => poner({ fecha: x.target.value })} /></Campo><Campo nombre="Unidades"><input type="number" min={1} step={1} inputMode="numeric" value={e.unidades || ''} onChange={(x) => poner({ unidades: Number(x.target.value) })} /></Campo></div></>,
  ];
  const resumen: [string, string[]][] = [
    [`${e.nombre}. ${e.objetivo}`, [e.cliente && `Para ${e.cliente}`, e.participaCliente && 'El cliente participa en revisiones o pruebas'].filter((t): t is string => !!t)], ['', e.debe], ['', e.noDebe.length ? e.noDebe : ['Sin restricciones']], ['', e.normas.length ? e.normas : ['No aplica ninguna']],
    [riesgos.find((r) => r[0] === e.riesgo)?.[1] ?? '', e.antecedentes ? [e.antecedentes] : []], [`${nombreDe(personas, e.coordinadorId)}. ${cuantos(e.unidades, 'unidad', 'unidades')}, del ${dia(e.inicio)} al ${dia(e.fecha)}.`, []],
  ];
  return <div className="hoja angosta"><form className="pregunta" onSubmit={seguir}>
    <div className="pila-corta"><p className="suave">{paso < 6 ? `Pregunta ${paso + 1} de 6` : 'Último paso'}</p><div className="avance"><i style={{ width: `${(paso / 6) * 100}%` }} /></div></div>
    {p?.comentario && <p className="nota"><b>El coordinador pregunta:</b> {p.comentario}</p>}
    <h1 ref={titulo} tabIndex={-1} style={{ outline: 'none' }}>{paso < 6 ? preguntas[paso] : '¿Está todo bien?'}</h1>
    {paso < 6 ? <div className="pila" key={paso}>{cuerpo[paso]}</div> : <ul className="lista">{resumen.map(([t, l], i) => <li key={preguntas[i]} className="item"><div className="fila separa"><h3>{preguntas[i]}</h3><button type="button" className="enlace" onClick={() => setPaso(i)}>Cambiar<span className="oculto">: {preguntas[i]}</span></button></div>{t && <p>{t}</p>}{l.map((s) => <p key={s}>{s}</p>)}</li>)}</ul>}
    {error && <p className="error" role="alert">{error}</p>}
    <div className="pies">{paso > 0 ? <button type="button" className="boton" onClick={() => { setError(''); setPaso(paso - 1); }}>Atrás</button> : <Enlace a="/" className="boton">Salir</Enlace>}<button className="boton principal" disabled={ocupado}>{paso < 6 ? 'Seguir' : ocupado ? 'Enviando…' : 'Enviar al coordinador'}</button></div></form></div>;
}
function ListaRapida({ valores, poner, ejemplo, tipo, sugeridas = [] }: { valores: string[]; poner: (v: string[]) => void; ejemplo: string; tipo: '' | 'no' | 'norma'; sugeridas?: string[] }) {
  const [t, setT] = useState(''); const caja = useRef<HTMLInputElement>(null);
  const agregar = (s: string) => { const l = s.trim(); if (l && !valores.includes(l)) poner([...valores, l]); setT(''); caja.current?.focus(); };
  return <div className="pila"><label className="campo"><span className="suave" style={{ fontWeight: 400 }}>Escribe una cosa a la vez y presiona Enter.</span><span className="rapida"><input ref={caja} value={t} maxLength={300} placeholder={ejemplo} onChange={(e) => setT(e.target.value)} onBlur={() => { if (t.trim()) agregar(t); }} onKeyDown={(e) => { if (e.key === 'Enter' && t.trim()) { e.preventDefault(); agregar(t); } }} /><button type="button" className="boton" onMouseDown={(e) => e.preventDefault()} onClick={() => agregar(t)}>Agregar</button></span></label>
    {sugeridas.some((s) => !valores.includes(s)) && <div className="sugerencias">{sugeridas.filter((s) => !valores.includes(s)).map((s) => <button type="button" key={s} onClick={() => poner([...valores, s])}>{s}</button>)}</div>}
    {valores.length > 0 && <ul className={`puntos ${tipo}`}>{valores.map((s) => <li key={s}><span>{s}</span><button type="button" className="quitar" aria-label={`Quitar: ${s}`} onClick={() => poner(valores.filter((o) => o !== s))}>×</button></li>)}</ul>}</div>;
}
