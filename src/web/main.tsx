import '@fontsource-variable/overpass';
import './estilos.css';
import { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Usuario } from '../compartido/tipos.ts';
import { Cargando, ContextoNexo, Enlace, pedir, useRuta } from './base.tsx';
import { CambiarClave, Entrar } from './pantallas/entrar.tsx';
import { Equipo } from './pantallas/equipo.tsx';
import { Expediente } from './pantallas/expediente.tsx';
import { Inicio } from './pantallas/inicio.tsx';
import { Cuestionario } from './pantallas/cuestionario.tsx';
import { Proyecto } from './pantallas/proyecto.tsx';

function App() {
  const [sesion, setSesion] = useState<{ usuario: Usuario | null; instalar: boolean } | null>(null);
  const [fallo, setFallo] = useState(''); const [aviso, setAviso] = useState(''); const ruta = useRuta();
  const cargar = useCallback(() => pedir<{ usuario: Usuario | null; instalar: boolean }>('/yo').then((s) => { setSesion(s); setFallo(''); }, (e: Error) => setFallo(e.message)), []);
  useEffect(() => { void cargar(); addEventListener('nexo-salir', cargar); return () => removeEventListener('nexo-salir', cargar); }, [cargar]);
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(''), 4000); return () => clearTimeout(t); }, [aviso]);
  if (!sesion) return <Cargando error={fallo} reintentar={cargar} />;
  const yo = sesion.usuario;
  if (!yo) return <Entrar instalar={sesion.instalar} listo={cargar} />;
  if (yo.cambiarClave) return <CambiarClave primera listo={cargar} />;
  const partes = ruta.split('/').filter(Boolean);
  const pantalla = partes[0] === 'proyectos' && partes[1] === 'nuevo' ? <Cuestionario />
    : partes[0] === 'proyectos' && partes[2] === 'expediente' ? <Expediente id={partes[1]} />
      : partes[0] === 'proyectos' && partes[2] === 'corregir' ? <Cuestionario id={partes[1]} />
        : partes[0] === 'proyectos' && partes[1] ? <Proyecto key={partes[1]} id={partes[1]} pestana={partes[2]} />
          : partes[0] === 'equipo' ? <Equipo /> : partes[0] === 'clave' ? <CambiarClave listo={() => setAviso('Contraseña cambiada.')} /> : <Inicio />;
  return <ContextoNexo.Provider value={{ yo, avisar: setAviso }}>
    <header className="barra"><div><Enlace a="/" className="marca"><img src="/icono.svg" alt="" />NEXO</Enlace><Enlace a="/" actual={!partes.length || partes[0] === 'proyectos'}>Proyectos</Enlace><Enlace a="/equipo" actual={partes[0] === 'equipo'}>Equipo</Enlace>
      <span className="yo"><Enlace a="/clave" actual={partes[0] === 'clave'}>{yo.nombre.split(' ')[0]}</Enlace><button onClick={() => void pedir('/salir', {}).finally(() => { history.replaceState(null, '', '/'); void cargar(); })}>Salir</button></span></div></header>
    <main>{pantalla}</main>{aviso && <div className="aviso" role="status">{aviso}</div>}
  </ContextoNexo.Provider>;
}
createRoot(document.getElementById('raiz')!).render(<App />);
