'use client';
// Mantiene los proyectos de la pantalla iguales a los del servidor: guarda cada cambio,
// trae lo que hicieron los demás y evita que dos personas se pisen el trabajo.
import type { Rol } from './roles';
import { useCallback, useEffect, useRef, useState } from 'react';

type ConId = { id: string; code: string; requirementChanges?: { id: string }[] };
type ConHistorial = { history: { id: string }[] };
type Fila<P, F> = { producto: P; flujo: F; revision: number };
export type Persona = { id: string; name: string; username: string; email: string; area: string; cargo: string; role: Rol; active: boolean };

export class ErrorServidor extends Error { estado: number; constructor(m: string, estado: number) { super(m); this.estado = estado; } }
export async function pedir<T = unknown>(ruta: string, metodo = 'GET', cuerpo?: unknown): Promise<T> {
  let r: Response;
  try { r = await fetch(`/api/${ruta}`, { method: metodo, body: cuerpo === undefined ? undefined : cuerpo instanceof Blob ? cuerpo : JSON.stringify(cuerpo) }); }
  catch { throw new ErrorServidor('No hay conexión con NEXO. Intenta de nuevo.', 0); }
  const d = await r.json().catch(() => ({ error: 'NEXO no respondió bien. Intenta de nuevo.' }));
  if (!r.ok) throw new ErrorServidor(d.error ?? 'No se pudo completar.', r.status);
  return d as T;
}
const firmadas = <T extends { id: string }>(locales: T[] = [], servidor: T[] = []) => { const m = new Map(servidor.map((h) => [h.id, h])); return locales.map((h) => m.get(h.id) ?? h); };

const json = (producto: unknown, flujo: unknown) => JSON.stringify([producto, flujo]);

export function useProyectos<P extends ConId, F extends ConHistorial>(avisar: (t: string) => void) {
  const [estado, setEstado] = useState<'cargando' | 'fuera' | 'listo' | 'sin-conexion'>('cargando');
  const [products, setProducts] = useState<P[]>([]); const [flows, setFlows] = useState<Record<string, F>>({});
  const [yo, setYo] = useState<Persona | null>(null); const [personas, setPersonas] = useState<Persona[]>([]); const [sinGuardar, setSinGuardar] = useState(false);
  const local = useRef({ products, flows }); const guardado = useRef(new Map<string, { revision: number; json: string }>()); const ocupado = useRef(false); const avisarRef = useRef(avisar);

  const poner = useCallback((p: P[], f: Record<string, F>) => { local.current = { products: p, flows: f }; setProducts(p); setFlows(f); }, []);
  const cargar = useCallback(async (forzar?: string) => {
    try {
      const d = await pedir<{ yo: Persona; usuarios: Persona[]; proyectos: Fila<P, F>[] }>('estado');
      const antes = local.current; const listos: P[] = []; const flujos: Record<string, F> = {}; const enServidor = new Set<string>();
      for (const fila of d.proyectos) {
        const id = fila.producto.id; enServidor.add(id); const mio = antes.products.find((p) => p.id === id); const previo = guardado.current.get(id);
        // Si aquí hay algo sin guardar, se conserva; al guardarlo, el servidor dirá si choca con otro cambio.
        if (id !== forzar && mio && previo && json(mio, antes.flows[id]) !== previo.json) { listos.push(mio); flujos[id] = antes.flows[id]; continue; }
        guardado.current.set(id, { revision: fila.revision, json: json(fila.producto, fila.flujo) }); listos.push(fila.producto); flujos[id] = fila.flujo;
      }
      for (const p of antes.products) if (!enServidor.has(p.id)) { if (guardado.current.has(p.id) || p.id === forzar) guardado.current.delete(p.id); else { listos.push(p); flujos[p.id] = antes.flows[p.id]; } }
      const cambio = listos.length !== antes.products.length || listos.some((p, i) => json(p, flujos[p.id]) !== (antes.products[i] ? json(antes.products[i], antes.flows[antes.products[i].id]) : ''));
      if (cambio) poner(listos, flujos);
      setYo((a) => (JSON.stringify(a) === JSON.stringify(d.yo) ? a : d.yo)); setPersonas((a) => (JSON.stringify(a) === JSON.stringify(d.usuarios) ? a : d.usuarios)); setEstado('listo');
    } catch (e) { const s = (e as ErrorServidor).estado; setEstado((a) => (s === 401 ? 'fuera' : a === 'cargando' ? 'sin-conexion' : a)); }
  }, [poner]);

  const guardar = useCallback(async () => {
    if (ocupado.current) return; ocupado.current = true;
    try {
      for (;;) {
        const { products: ps, flows: fs } = local.current;
        const p = ps.find((x) => fs[x.id] && json(x, fs[x.id]) !== guardado.current.get(x.id)?.json); if (!p) break;
        setSinGuardar(true); const enviado = json(p, fs[p.id]);
        try {
          const r = await pedir<Fila<P, F>>(`proyectos/${p.id}`, 'PUT', { producto: p, flujo: fs[p.id], revision: guardado.current.get(p.id)?.revision ?? 0 });
          guardado.current.set(p.id, { revision: r.revision, json: json(r.producto, r.flujo) }); const a = local.current; const mio = a.products.find((x) => x.id === p.id); if (!mio) continue;
          const igual = json(mio, a.flows[p.id]) === enviado;
          const producto = igual ? r.producto : { ...mio, code: r.producto.code, requirementChanges: mio.requirementChanges && firmadas(mio.requirementChanges, r.producto.requirementChanges) };
          const flujo = igual ? r.flujo : { ...a.flows[p.id], history: firmadas(a.flows[p.id].history, r.flujo.history) };
          poner(a.products.map((x) => (x.id === p.id ? producto : x)), { ...a.flows, [p.id]: flujo });
        } catch (e) {
          const { estado: s, message } = e as ErrorServidor;
          if (s === 401) { setEstado('fuera'); return; }
          if (s === 0 || s >= 500) return; // queda pendiente y se reintenta solo
          avisarRef.current(message); await cargar(p.id);
        }
      }
      setSinGuardar(false);
    } finally { ocupado.current = false; }
  }, [cargar, poner]);

  useEffect(() => { avisarRef.current = avisar; }, [avisar]);
  useEffect(() => { local.current = { products, flows }; void Promise.resolve().then(guardar); }, [products, flows, guardar]);
  useEffect(() => {
    void Promise.resolve().then(() => cargar());
    const pulso = () => { if (!document.hidden) void guardar().then(() => cargar()); }; const reloj = setInterval(pulso, 10_000);
    const alSalir = (e: BeforeUnloadEvent) => { if (ocupado.current) e.preventDefault(); };
    document.addEventListener('visibilitychange', pulso); window.addEventListener('beforeunload', alSalir);
    return () => { clearInterval(reloj); document.removeEventListener('visibilitychange', pulso); window.removeEventListener('beforeunload', alSalir); };
  }, [cargar, guardar]);

  const eliminar = async (id: string) => { await pedir(`proyectos/${id}`, 'DELETE'); await cargar(id); };
  return { estado, products, setProducts, flows, setFlows, yo, personas, cargar, eliminar, sinGuardar };
}
