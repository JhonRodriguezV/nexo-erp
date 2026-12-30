import { createContext, type FormEvent, type ReactNode, useCallback, useContext, useEffect, useId, useRef, useState } from 'react';
import { hoy } from '../compartido/reglas.ts';
import type { Etapa } from '../compartido/reglas.ts';
import type { Persona, Usuario } from '../compartido/tipos.ts';

// ---------- Servidor ----------
export class ErrorNexo extends Error { estado: number; constructor(m: string, estado: number) { super(m); this.estado = estado; } }
export async function pedir<T = unknown>(ruta: string, cuerpo?: unknown, metodo = cuerpo === undefined ? 'GET' : 'POST'): Promise<T> {
  let r: Response;
  try { r = await fetch(`/api${ruta}`, { method: metodo, body: cuerpo === undefined ? undefined : cuerpo instanceof File ? cuerpo : JSON.stringify(cuerpo) }); }
  catch { throw new ErrorNexo('No hay conexión. Lo que escribiste sigue aquí; intenta de nuevo.', 0); }
  const d = (await r.json().catch(() => ({ error: 'El servidor no respondió bien. Intenta de nuevo.' }))) as T & { error?: string };
  if (!r.ok) { if (r.status === 401 && ruta !== '/entrar') window.dispatchEvent(new Event('nexo-salir')); throw new ErrorNexo(d.error ?? 'No se pudo completar.', r.status); }
  return d;
}
export const subirArchivo = async (proyectoId: string, f: File) => (await pedir<{ id: string }>(`/archivos/${proyectoId}?nombre=${encodeURIComponent(f.name)}`, f, 'PUT')).id;

export function useDatos<T>(ruta: string) {
  const [datos, setDatos] = useState<T | null>(null); const [error, setError] = useState('');
  const cargar = useCallback(() => pedir<T>(ruta).then((d) => { setDatos(d); setError(''); }, (e: Error) => setError(e.message)), [ruta]);
  useEffect(() => { void cargar(); const alVolver = () => { if (!document.hidden) void cargar(); }; document.addEventListener('visibilitychange', alVolver); return () => document.removeEventListener('visibilitychange', alVolver); }, [cargar]);
  return { datos, error, cargar };
}

// ---------- Contexto ----------
interface Nexo { yo: Usuario; avisar: (t: string) => void }
export const ContextoNexo = createContext<Nexo | null>(null);
export const useNexo = () => { const c = useContext(ContextoNexo); if (!c) throw new Error('Falta el contexto'); return c; };

// ---------- Navegación ----------
export const ir = (a: string) => { history.pushState(null, '', a); dispatchEvent(new PopStateEvent('popstate')); scrollTo(0, 0); };
export function useRuta() {
  const [r, setR] = useState(location.pathname);
  useEffect(() => { const f = () => setR(location.pathname); addEventListener('popstate', f); return () => removeEventListener('popstate', f); }, []);
  return r;
}
export function Enlace({ a, actual, className, children }: { a: string; actual?: boolean; className?: string; children: ReactNode }) {
  return <a href={a} className={className} aria-current={actual ? 'page' : undefined} onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); ir(a); }}>{children}</a>;
}
export function useTitulo(t: string) { useEffect(() => { document.title = `${t} | NEXO`; }, [t]); }

/** Guarda lo escrito en este equipo mientras no se envía, para no perderlo. */
export function useBorrador<T>(llave: string, inicial: T) {
  const [v, setV] = useState<T>(() => { try { const s = localStorage.getItem(llave); return s ? { ...inicial, ...JSON.parse(s) } as T : inicial; } catch { return inicial; } });
  useEffect(() => { try { localStorage.setItem(llave, JSON.stringify(v)); } catch { /* sin almacenamiento no hay borrador */ } }, [llave, v]);
  const olvidar = () => { try { localStorage.removeItem(llave); } catch { /* nada que limpiar */ } };
  return [v, setV, olvidar] as const;
}

// ---------- Textos ----------
export const dia = (f: string | null, anio = true) => (f ? new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', ...(anio ? { year: 'numeric' } : {}), timeZone: 'America/Bogota' }).format(new Date(f.length === 10 ? `${f}T12:00:00-05:00` : f)) : 'Sin fecha');
export const momento = (f: string) => `${dia(f)}, ${new Intl.DateTimeFormat('es-CO', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Bogota' }).format(new Date(f))}`;
export function cuando(f: string) {
  const n = Math.round((Date.parse(f) - Date.parse(hoy())) / 86400_000);
  return n === 0 ? 'Vence hoy' : n === 1 ? 'Vence mañana' : n === -1 ? 'Venció ayer' : n < 0 ? `Venció hace ${-n} días` : n < 15 ? `Vence en ${n} días` : `Vence el ${dia(f, false)}`;
}
export const pesos = (n: number) => new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(n);
export const nombreDe = (gente: Persona[], id: string | null) => gente.find((g) => g.id === id)?.nombre ?? 'Sin asignar';
export const perfiles = { gerente: 'Gerente', coordinador: 'Coordinador', colaborador: 'Colaborador', consulta: 'Solo consulta' } as const;
export const trabajan = (gente: Persona[]) => gente.filter((g) => g.activo && g.rol !== 'consulta');

// ---------- Piezas de pantalla ----------
const clasesLuz = { lista: 'lista-ok', actual: 'actual', corregir: 'corregir', pendiente: '' };
export const lecturaLuz = { lista: 'terminado', actual: 'en curso', corregir: 'por corregir', pendiente: 'pendiente' };
export const Luz = ({ luz }: { luz: Etapa['luz'] }) => <span className={`luz ${clasesLuz[luz]}`} />;
export const Mini = ({ etapas }: { etapas: Etapa[] }) => <span className="mini" role="img" aria-label={etapas.map((e) => `${e.nombre}: ${lecturaLuz[e.luz]}`).join(', ')}>{etapas.map((e) => <i key={e.clave} className={clasesLuz[e.luz]} />)}</span>;
export const Estado = ({ color = '', children }: { color?: '' | 'verde' | 'rojo' | 'ambar' | 'azul'; children: ReactNode }) => <span className={`estado ${color}`}>{children}</span>;
export function Campo({ nombre, ayuda, children }: { nombre: string; ayuda?: string; children: ReactNode }) { return <label className="campo"><span>{nombre}</span>{children}{ayuda && <small>{ayuda}</small>}</label>; }
export const Cargando = ({ error, reintentar }: { error?: string; reintentar?: () => void }) => <div className="hoja">{error ? <div className="pila"><p className="error" role="alert">{error}</p>{reintentar && <div><button className="boton" onClick={reintentar}>Intentar de nuevo</button></div>}</div> : <p className="suave" role="status">Cargando…</p>}</div>;

export function useEnvio() {
  const [error, setError] = useState(''); const [ocupado, setOcupado] = useState(false);
  const enviar = async (f: () => Promise<unknown>) => { setOcupado(true); setError(''); try { await f(); return true; } catch (e) { setError((e as Error).message); return false; } finally { setOcupado(false); } };
  return { error, ocupado, enviar, setError };
}
/** Ventana con un formulario. `alEnviar` recibe los campos; si falla, muestra el error sin perder lo escrito. */
export function Ventana({ titulo, texto, boton, peligro, cerrar, alEnviar, children }: { titulo: string; texto?: string; boton: string; peligro?: boolean; cerrar: () => void; alEnviar: (f: FormData) => Promise<unknown>; children?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null); const id = useId(); const { error, ocupado, enviar } = useEnvio();
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); return () => d?.close(); }, []);
  const envio = async (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = new FormData(e.currentTarget); if (await enviar(() => alEnviar(f))) cerrar(); };
  return <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); if (!ocupado) cerrar(); }}>
    <form className="pila" onSubmit={envio}><div className="pila-corta"><h2 id={id}>{titulo}</h2>{texto && <p className="suave">{texto}</p>}</div>{children}{error && <p className="error" role="alert">{error}</p>}
      <div className="fila separa"><button type="button" className="boton" onClick={cerrar} disabled={ocupado}>Cancelar</button><button className={`boton ${peligro ? 'peligro' : 'principal'}`} disabled={ocupado}>{ocupado ? 'Guardando…' : boton}</button></div></form></dialog>;
}
export function Marcas<T extends { id: string }>({ titulo, nombre, filas, texto, marcadas = [] }: { titulo: string; nombre: string; filas: T[]; texto: (f: T) => ReactNode; marcadas?: string[] }) {
  return filas.length ? <fieldset><legend>{titulo}</legend>{filas.map((f) => <label className="marca-campo" key={f.id}><input type="checkbox" name={nombre} value={f.id} defaultChecked={marcadas.includes(f.id)} /><span>{texto(f)}</span></label>)}</fieldset> : null;
}
export const v = (f: FormData, c: string) => String(f.get(c) ?? '');
export const vs = (f: FormData, c: string) => f.getAll(c).map(String);
export const archivoDe = (f: FormData) => { const a = f.get('archivo'); return a instanceof File && a.size ? a : null; };
