# NEXO ERP

Del encargo a la entrega: control de proyectos de diseño y prototipado, con la evidencia que pide el numeral 8.3 de ISO 9001:2026.

## Cómo se usa

| Etapa | Quién | Qué hace |
|---|---|---|
| **Encargo** | Gerente | Responde seis preguntas: qué hay que hacer, qué debe llevar, qué no, qué normas aplican, qué pasa si falla, quién coordina y para cuándo. |
| | Coordinador | Confirma que se entiende y escribe cómo se comprobará cada punto. Si algo no es claro, lo devuelve. |
| **Diseño** | Colaborador | Sube su versión. La aprueba otra persona. |
| **Prototipo** | Colaborador | Avanza la pieza con un botón. La verifica otra persona. |
| **Pruebas** | Equipo | Registra si cada punto del encargo cumple. Si falla, el diseño o la pieza vuelven a corregirse. |
| **Cierre** | Gerente | Cierra cuando todo está comprobado. |

Al entrar, cada persona ve solo lo que le toca hacer. El **Expediente ISO** de cada proyecto se imprime o se guarda en PDF.

## Dónde queda la evidencia del numeral 8.3

| Numeral | En NEXO |
|---|---|
| 8.3.2 Planificación | Responsables, fechas, recursos, participación del cliente y aprobador distinto del autor |
| 8.3.3 Entradas | Encargo: requisitos, restricciones, normas, antecedentes y consecuencias de falla, revisados por el coordinador |
| 8.3.4 Controles | Aprobación de diseños, verificación de piezas, prueba de cada requisito y prueba en uso real (validación) |
| 8.3.5 Salidas | Versiones aprobadas, con su archivo y los requisitos que cubren |
| 8.3.6 Cambios | Solicitud, impacto, autorización y efecto sobre diseños, piezas y pruebas |

NEXO aporta los registros; la conformidad la determina el sistema de gestión de la empresa y su auditor. Conviene revisar esta tabla con el texto oficial de la norma.

## Probarlo en tu computador

Necesitas [Node.js 22](https://nodejs.org) o superior.

```bash
npm install
cp .dev.vars.ejemplo .dev.vars     # escribe ahí un código de instalación
npm run dev                        # abre http://localhost:8787
```

## Publicarlo en Cloudflare

Requiere una cuenta con **Workers Paid (US$5 al mes)**. El plan gratuito limita el procesador a 10 ms por solicitud y cifrar una contraseña de forma segura necesita más.

```bash
npm install
npx wrangler login
npx wrangler d1 create nexo-erp                # copia el database_id en wrangler.jsonc
npx wrangler r2 bucket create nexo-erp-archivos
npm run publicar                               # prueba, prepara la base y publica
npx wrangler secret put CODIGO_INSTALACION     # inventa un código largo y guárdalo
```

Abre la dirección que entrega el último paso de `publicar`, escribe el código y crea la cuenta del gerente. Desde **Equipo** se agregan las demás personas. Para usar un dominio propio: panel de Cloudflare, Workers, `nexo-erp`, Settings, Domains.

Para publicar una versión nueva basta con `npm run publicar`.

## Copias de seguridad

- La base se puede devolver a cualquier minuto de los últimos 30 días: `npx wrangler d1 time-travel restore nexo-erp --timestamp=2027-01-15T10:00:00-05:00`
- Los registros de calidad suelen conservarse por años. Guarda una copia mensual fuera de Cloudflare: `npx wrangler d1 export nexo-erp --remote --output=respaldo.sql`
- Los archivos subidos están en R2 y **no** entran en esas dos copias. Descárgalos aparte.

## Seguridad

- Contraseñas cifradas con PBKDF2 (600.000 iteraciones), bloqueo tras 5 intentos y sesiones de 7 días que se cierran al desactivar a la persona.
- Los permisos se revisan en el servidor, no solo en la pantalla.
- El historial no se edita ni se borra desde la aplicación: la base de datos lo rechaza. Quien administre la cuenta de Cloudflare sí tiene acceso técnico a la base, así que limita esa cuenta.

## Para quien programa

`src/compartido/reglas.ts` contiene las reglas del proceso y lo usan tanto el servidor como las pantallas. `src/servidor/acciones.ts` contiene cada acción con sus permisos. `migraciones/` define la base: no edites una migración ya publicada, agrega otra.

```bash
npm run revisar    # tipos, estilo, reglas y compilación
npm run test:api   # recorre un proyecto completo contra el servidor local
```
