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
| `gerente` | Gerente / Director |
| `laura` | Coordinador |
| `diego` | Colaborador |
| `ana` | Solo consulta |

- Actualizarlo: descarga la versión nueva en la misma carpeta y repite `docker compose up --build`. Los datos se conservan.
- Detenerlo: `docker compose down`. Los datos se conservan.
- Empezar de cero: `docker compose down -v`. **Borra todos los datos.**
- Si el puerto 3000 está ocupado, cambia `127.0.0.1:3000:3000` por `127.0.0.1:3001:3000` en `docker-compose.yml` y abre http://localhost:3001.

## Quién hace qué

| | Superusuario | Gerente / Director | Coordinador | Colaborador | Consulta |
|---|---|---|---|---|---|
| Crear cuentas | Todas | Coordinador, colaborador y consulta | Colaborador | | |
| Desactivar cuentas y dar contraseñas nuevas | Sí | De su equipo | | | |
| Crear proyectos | Sí | Sí | Sí, sin pautas | | |
| Poner y cambiar las pautas | Sí | Sí | | | |
| Repartir investigaciones, fabricaciones y pruebas | Sí | Sí | Sí | | |
| Aprobar resultados de investigación (nunca los propios) | Sí | Sí | En sus proyectos | | |
| Verificar piezas y cerrar el proyecto | | | El asignado | | |
| Eliminar proyectos | Sí | | | | |

## Cuando venga un auditor

Abre **Auditoría ISO** en el menú y elige el proyecto arriba. La pantalla muestra, numeral por numeral (8.3.2 a 8.3.6), qué evidencia hay y qué falta.

- **Descargar todo (ZIP)**: el informe PDF, los archivos de cada investigación y de cada prueba, y los registros en CSV (se abren en Excel).
- **Solo el informe (PDF)**: el mismo informe, sin los archivos.
- Si el auditor quiere mirar en pantalla, créale una cuenta de perfil **Consulta**: ve y descarga, pero no cambia nada.

Para cerrar un proyecto hace falta al menos una prueba de tipo **Validación** (probarlo como lo usará el cliente) aprobada. NEXO reúne la evidencia; la conformidad la decide el auditor sobre todo el sistema de gestión.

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

Después mueve `respaldo-nexo` a otro disco y ponle la fecha: si la carpeta ya existe, la copia siguiente queda dentro de ella.

Para volver a una copia (reemplaza lo que haya ahora):

```bash
docker compose stop
docker compose cp ./respaldo-nexo nexo:/datos/copia
docker compose run --rm -u root nexo node restaurar.mjs
docker compose start
```

Ahí van proyectos, usuarios, archivos y cada versión guardada de cada proyecto, con quién la guardó y cuándo.

## Para quien programa

Next.js y SQLite, sin servicios externos. `app/operaciones` son las pantallas, `lib/useProyectos.ts` guarda y sincroniza, `lib/permisos.ts` revisa en el servidor qué puede cambiar cada perfil, `lib/auditoria.ts` decide qué evidencia falta y `lib/informe.ts` dibuja el PDF. Desarrollo local: `npm install && npm run dev`.
