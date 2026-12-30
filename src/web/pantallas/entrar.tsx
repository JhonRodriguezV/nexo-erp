import { type FormEvent } from 'react';
import { Campo, ir, Luz, pedir, useEnvio, useTitulo, v } from '../base.tsx';

export function Entrar({ instalar, listo }: { instalar: boolean; listo: () => Promise<unknown> }) {
  useTitulo(instalar ? 'Primera vez' : 'Entrar'); const { error, ocupado, enviar } = useEnvio();
  const envio = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    void enviar(async () => { await pedir(instalar ? '/instalar' : '/entrar', { usuario: v(f, 'usuario'), clave: v(f, 'clave'), nombre: v(f, 'nombre'), codigo: v(f, 'codigo') }); await listo(); });
  };
  return <main className="entrada"><section><h1>Del encargo a la entrega, sin perder el rumbo.</h1><div className="ruta" aria-hidden="true">{(['Encargo', 'Diseño', 'Prototipo', 'Pruebas', 'Cierre'] as const).map((n, i) => <span key={n}><Luz luz={i < 2 ? 'lista' : i === 2 ? 'actual' : 'pendiente'} />{n}</span>)}</div></section>
    <section><form className="pila" onSubmit={envio}><h2>{instalar ? 'Crea la cuenta del gerente' : 'Entra a NEXO'}</h2>
      {instalar && <><Campo nombre="Código de instalación" ayuda="El que configuraste al publicar NEXO."><input name="codigo" type="password" required autoComplete="off" /></Campo><Campo nombre="Tu nombre"><input name="nombre" required autoComplete="name" /></Campo></>}
      <Campo nombre="Usuario"><input name="usuario" required autoComplete="username" autoCapitalize="none" spellCheck={false} /></Campo>
      <Campo nombre="Contraseña" ayuda={instalar ? 'Mínimo 10 caracteres.' : undefined}><input name="clave" type="password" required autoComplete={instalar ? 'new-password' : 'current-password'} minLength={instalar ? 10 : undefined} /></Campo>
      {error && <p className="error" role="alert">{error}</p>}<button className="boton principal" disabled={ocupado}>{ocupado ? 'Entrando…' : instalar ? 'Crear cuenta y entrar' : 'Entrar'}</button>
      {!instalar && <p className="suave chico">¿Olvidaste tu contraseña? Pídele a un gerente que te la restablezca.</p>}</form></section></main>;
}
export function CambiarClave({ primera, listo }: { primera?: boolean; listo: () => unknown }) {
  useTitulo('Contraseña'); const { error, ocupado, enviar, setError } = useEnvio();
  const envio = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    if (v(f, 'nueva') !== v(f, 'otra')) { setError('Las dos contraseñas nuevas no son iguales.'); return; }
    void enviar(async () => { await pedir('/clave', { actual: v(f, 'actual'), nueva: v(f, 'nueva') }); await listo(); if (!primera) ir('/'); });
  };
  return <div className="hoja angosta"><form className="pila" onSubmit={envio}><h1>{primera ? 'Elige tu contraseña' : 'Cambiar contraseña'}</h1>{primera && <p>La que te dieron es temporal. Elige una que solo tú conozcas.</p>}
    <Campo nombre={primera ? 'Contraseña temporal' : 'Contraseña actual'}><input name="actual" type="password" required autoComplete="current-password" /></Campo>
    <Campo nombre="Contraseña nueva" ayuda="Mínimo 10 caracteres. Una frase corta funciona bien."><input name="nueva" type="password" required minLength={10} autoComplete="new-password" /></Campo>
    <Campo nombre="Repite la contraseña nueva"><input name="otra" type="password" required autoComplete="new-password" /></Campo>
    {error && <p className="error" role="alert">{error}</p>}<div><button className="boton principal" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar contraseña'}</button></div></form></div>;
}
