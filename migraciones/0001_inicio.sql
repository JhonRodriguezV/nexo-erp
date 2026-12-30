CREATE TABLE usuarios (
  id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  usuario TEXT NOT NULL UNIQUE,
  correo TEXT NOT NULL DEFAULT '',
  area TEXT NOT NULL DEFAULT '',
  rol TEXT NOT NULL CHECK (rol IN ('gerente','coordinador','colaborador','consulta')),
  activo INTEGER NOT NULL DEFAULT 1,
  clave TEXT NOT NULL,
  cambiarClave INTEGER NOT NULL DEFAULT 1,
  creado TEXT NOT NULL
);

CREATE TABLE sesiones (
  huella TEXT PRIMARY KEY,
  usuarioId TEXT NOT NULL REFERENCES usuarios(id),
  vence TEXT NOT NULL
);
CREATE INDEX sesiones_usuario ON sesiones(usuarioId);

CREATE TABLE intentos (
  llave TEXT PRIMARY KEY,
  fallos INTEGER NOT NULL,
  desde TEXT NOT NULL
);

CREATE TABLE proyectos (
  id TEXT PRIMARY KEY,
  numero INTEGER NOT NULL UNIQUE,
  nombre TEXT NOT NULL,
  objetivo TEXT NOT NULL,
  cliente TEXT NOT NULL DEFAULT '',
  unidades INTEGER NOT NULL DEFAULT 1,
  inicio TEXT NOT NULL,
  fecha TEXT NOT NULL,
  gerenteId TEXT NOT NULL REFERENCES usuarios(id),
  coordinadorId TEXT NOT NULL REFERENCES usuarios(id),
  riesgo TEXT NOT NULL CHECK (riesgo IN ('bajo','medio','alto')),
  antecedentes TEXT NOT NULL DEFAULT '',
  sinRestricciones INTEGER NOT NULL DEFAULT 0,
  sinNormas INTEGER NOT NULL DEFAULT 0,
  participaCliente INTEGER NOT NULL DEFAULT 0,
  recursos TEXT NOT NULL DEFAULT '',
  estado TEXT NOT NULL CHECK (estado IN ('por_revisar','devuelto','en_curso','cerrado','anulado')),
  comentario TEXT NOT NULL DEFAULT '',
  leccion TEXT NOT NULL DEFAULT '',
  creado TEXT NOT NULL,
  aceptado TEXT,
  cerrado TEXT,
  cerradoPor TEXT REFERENCES usuarios(id),
  revision INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE requisitos (
  id TEXT PRIMARY KEY,
  proyectoId TEXT NOT NULL REFERENCES proyectos(id),
  codigo TEXT NOT NULL,
  clase TEXT NOT NULL CHECK (clase IN ('debe','no_debe','norma')),
  texto TEXT NOT NULL,
  criterio TEXT NOT NULL DEFAULT '',
  version INTEGER NOT NULL DEFAULT 1,
  vigente INTEGER NOT NULL DEFAULT 1,
  UNIQUE (proyectoId, codigo)
);

CREATE TABLE disenos (
  id TEXT PRIMARY KEY,
  proyectoId TEXT NOT NULL REFERENCES proyectos(id),
  titulo TEXT NOT NULL,
  responsableId TEXT NOT NULL REFERENCES usuarios(id),
  fecha TEXT NOT NULL,
  estado TEXT NOT NULL CHECK (estado IN ('en_curso','por_aprobar','aprobado','por_corregir','anulado')),
  motivo TEXT NOT NULL DEFAULT '',
  cubre TEXT NOT NULL DEFAULT '[]',
  creado TEXT NOT NULL
);
CREATE INDEX disenos_proyecto ON disenos(proyectoId);

CREATE TABLE archivos (
  id TEXT PRIMARY KEY,
  proyectoId TEXT NOT NULL REFERENCES proyectos(id),
  nombre TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  subidoPor TEXT NOT NULL REFERENCES usuarios(id),
  creado TEXT NOT NULL
);
CREATE INDEX archivos_proyecto ON archivos(proyectoId);

CREATE TABLE entregas (
  id TEXT PRIMARY KEY,
  proyectoId TEXT NOT NULL REFERENCES proyectos(id),
  disenoId TEXT NOT NULL REFERENCES disenos(id),
  version INTEGER NOT NULL,
  resumen TEXT NOT NULL,
  cubre TEXT NOT NULL DEFAULT '[]', -- requisitos y versión que resolvía al entregarse, p. ej. ["R-01 v2"]
  archivoId TEXT REFERENCES archivos(id),
  estado TEXT NOT NULL CHECK (estado IN ('por_aprobar','aprobada','devuelta')),
  autorId TEXT NOT NULL REFERENCES usuarios(id),
  decideId TEXT REFERENCES usuarios(id),
  comentario TEXT NOT NULL DEFAULT '',
  creado TEXT NOT NULL,
  decidido TEXT,
  UNIQUE (disenoId, version)
);
CREATE INDEX entregas_proyecto ON entregas(proyectoId);

CREATE TABLE piezas (
  id TEXT PRIMARY KEY,
  proyectoId TEXT NOT NULL REFERENCES proyectos(id),
  disenoId TEXT NOT NULL REFERENCES disenos(id),
  nombre TEXT NOT NULL,
  responsableId TEXT NOT NULL REFERENCES usuarios(id),
  fabricante TEXT NOT NULL DEFAULT '',
  cantidad INTEGER NOT NULL DEFAULT 1,
  fecha TEXT NOT NULL,
  estado TEXT NOT NULL CHECK (estado IN ('por_iniciar','fabricando','en_camino','recibida','verificada','rehacer','anulada')),
  vuelta INTEGER NOT NULL DEFAULT 1,
  motivo TEXT NOT NULL DEFAULT '',
  creado TEXT NOT NULL
);
CREATE INDEX piezas_proyecto ON piezas(proyectoId);

-- requisitoId vacío = prueba en uso real (validación de todo el proyecto).
CREATE TABLE pruebas (
  id TEXT PRIMARY KEY,
  proyectoId TEXT NOT NULL REFERENCES proyectos(id),
  requisitoId TEXT REFERENCES requisitos(id),
  resultado TEXT NOT NULL CHECK (resultado IN ('cumple','no_cumple')),
  medido TEXT NOT NULL,
  participantes TEXT NOT NULL DEFAULT '',
  archivoId TEXT REFERENCES archivos(id),
  autorId TEXT NOT NULL REFERENCES usuarios(id),
  creado TEXT NOT NULL,
  vigente INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX pruebas_proyecto ON pruebas(proyectoId);

CREATE TABLE cambios (
  id TEXT PRIMARY KEY,
  proyectoId TEXT NOT NULL REFERENCES proyectos(id),
  codigo TEXT NOT NULL,
  clase TEXT NOT NULL CHECK (clase IN ('agregar','editar','quitar','fecha','otro')),
  requisitoClase TEXT,
  requisitoId TEXT REFERENCES requisitos(id),
  texto TEXT NOT NULL DEFAULT '',
  criterio TEXT NOT NULL DEFAULT '',
  fechaNueva TEXT,
  motivo TEXT NOT NULL,
  impacto TEXT NOT NULL DEFAULT '',
  disenos TEXT NOT NULL DEFAULT '[]',
  piezas TEXT NOT NULL DEFAULT '[]',
  estado TEXT NOT NULL CHECK (estado IN ('por_evaluar','por_autorizar','aprobado','rechazado')),
  pideId TEXT NOT NULL REFERENCES usuarios(id),
  evaluaId TEXT REFERENCES usuarios(id),
  decideId TEXT REFERENCES usuarios(id),
  comentario TEXT NOT NULL DEFAULT '',
  creado TEXT NOT NULL,
  decidido TEXT,
  UNIQUE (proyectoId, codigo)
);

CREATE TABLE materiales (
  id TEXT PRIMARY KEY,
  proyectoId TEXT NOT NULL REFERENCES proyectos(id),
  nombre TEXT NOT NULL,
  proveedor TEXT NOT NULL DEFAULT '',
  porUnidad REAL NOT NULL DEFAULT 1,
  extra REAL NOT NULL DEFAULT 0,
  costo REAL NOT NULL DEFAULT 0,
  fecha TEXT NOT NULL,
  estado TEXT NOT NULL CHECK (estado IN ('por_pedir','pedido','en_camino','recibido','anulado'))
);
CREATE INDEX materiales_proyecto ON materiales(proyectoId);

CREATE TABLE historial (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  proyectoId TEXT REFERENCES proyectos(id),
  usuarioId TEXT NOT NULL REFERENCES usuarios(id),
  usuarioNombre TEXT NOT NULL,
  accion TEXT NOT NULL,
  detalle TEXT NOT NULL,
  creado TEXT NOT NULL
);
CREATE INDEX historial_proyecto ON historial(proyectoId, id);

-- Candado: si dos personas guardan a la vez, la segunda se rechaza completa.
CREATE TRIGGER proyectos_candado BEFORE UPDATE ON proyectos
WHEN NEW.revision <> OLD.revision + 1
BEGIN SELECT RAISE(ABORT, 'CONFLICTO'); END;

-- El histórico solo crece: nadie lo edita ni lo borra desde la aplicación.
CREATE TRIGGER historial_sin_editar BEFORE UPDATE ON historial
BEGIN SELECT RAISE(ABORT, 'El historial no se edita'); END;
CREATE TRIGGER historial_sin_borrar BEFORE DELETE ON historial
BEGIN SELECT RAISE(ABORT, 'El historial no se borra'); END;

-- Los registros del proyecto se anulan, nunca se borran.
CREATE TRIGGER proyectos_sin_borrar BEFORE DELETE ON proyectos BEGIN SELECT RAISE(ABORT, 'Los proyectos se anulan'); END;
CREATE TRIGGER requisitos_sin_borrar BEFORE DELETE ON requisitos
WHEN (SELECT aceptado FROM proyectos WHERE id = OLD.proyectoId) IS NOT NULL
BEGIN SELECT RAISE(ABORT, 'Los requisitos aceptados se anulan'); END;
CREATE TRIGGER disenos_sin_borrar BEFORE DELETE ON disenos BEGIN SELECT RAISE(ABORT, 'Los diseños se anulan'); END;
CREATE TRIGGER entregas_sin_borrar BEFORE DELETE ON entregas BEGIN SELECT RAISE(ABORT, 'Las entregas no se borran'); END;
CREATE TRIGGER pruebas_sin_borrar BEFORE DELETE ON pruebas BEGIN SELECT RAISE(ABORT, 'Las pruebas no se borran'); END;
CREATE TRIGGER cambios_sin_borrar BEFORE DELETE ON cambios BEGIN SELECT RAISE(ABORT, 'Los cambios no se borran'); END;
