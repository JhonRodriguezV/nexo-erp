# NEXO ERP

Control de investigaciones, fabricación de prototipado, pruebas, compras y rendimiento del equipo.

## Verlo en tu computador con Docker

```bash
git clone -b nexo-mejorado https://github.com/JhonRodriguezV/nexo-erp.git
cd nexo-erp
docker compose up --build
```

Cuando diga `Ready`, abre **http://localhost:3000**. Perfiles de prueba, todos con la contraseña que está en `docker-compose.yml`:

| Usuario | Perfil |
|---|---|
| `admin` | Superusuario |
| `laura` | Coordinador |
| `diego` | Colaborador |
| `ana` | Solo consulta |

- Detenerlo: `docker compose down`. Los datos se conservan.
- Empezar de cero: `docker compose down -v`. **Borra todos los datos.**
- Si el puerto 3000 está ocupado, cambia `127.0.0.1:3000:3000` por `127.0.0.1:3001:3000` en `docker-compose.yml` y abre http://localhost:3001.

## Antes de usarlo de verdad

1. En `docker-compose.yml` cambia `NEXO_DEMO` a `"no"` y borra `NEXO_CLAVE_DEMO` **antes del primer arranque**. Si ya lo arrancaste con perfiles de prueba, ejecuta primero `docker compose down -v`.
2. Al abrirlo, NEXO pide crear la cuenta principal.
3. Para que entren otras personas hace falta un servidor con dominio y HTTPS delante de NEXO. No abras el puerto directamente a internet.

## Copia de seguridad

```bash
docker compose stop
docker compose cp nexo:/datos ./respaldo-nexo
docker compose start
```

Ahí van proyectos, usuarios, archivos ZIP y cada versión guardada de cada proyecto, con quién la guardó y cuándo.

## Para quien programa

Next.js y SQLite, sin servicios externos. `app/operaciones` son las pantallas, `lib/useProyectos.ts` guarda y sincroniza, `lib/permisos.ts` revisa en el servidor qué puede cambiar cada perfil. Desarrollo local: `npm install && npm run dev`.
