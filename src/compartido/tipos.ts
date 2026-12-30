export type Rol = 'gerente' | 'coordinador' | 'colaborador' | 'consulta';
export type EstadoProyecto = 'por_revisar' | 'devuelto' | 'en_curso' | 'cerrado' | 'anulado';
export type ClaseRequisito = 'debe' | 'no_debe' | 'norma';
export type EstadoDiseno = 'en_curso' | 'por_aprobar' | 'aprobado' | 'por_corregir' | 'anulado';
export type EstadoPieza = 'por_iniciar' | 'fabricando' | 'en_camino' | 'recibida' | 'verificada' | 'rehacer' | 'anulada';
export type EstadoCambio = 'por_evaluar' | 'por_autorizar' | 'aprobado' | 'rechazado';
export type ClaseCambio = 'agregar' | 'editar' | 'quitar' | 'fecha' | 'otro';
export type EstadoMaterial = 'por_pedir' | 'pedido' | 'en_camino' | 'recibido' | 'anulado';
export type Riesgo = 'bajo' | 'medio' | 'alto';

export interface Usuario { id: string; nombre: string; usuario: string; correo: string; area: string; rol: Rol; activo: number; cambiarClave: number }
export interface Proyecto {
  id: string; numero: number; nombre: string; objetivo: string; cliente: string; unidades: number; inicio: string; fecha: string;
  gerenteId: string; coordinadorId: string; riesgo: Riesgo; antecedentes: string; sinRestricciones: number; sinNormas: number;
  participaCliente: number; recursos: string; estado: EstadoProyecto; comentario: string; leccion: string;
  creado: string; aceptado: string | null; cerrado: string | null; cerradoPor: string | null; revision: number;
}
export interface Requisito { id: string; proyectoId: string; codigo: string; clase: ClaseRequisito; texto: string; criterio: string; version: number; vigente: number }
export interface Diseno { id: string; proyectoId: string; titulo: string; responsableId: string; fecha: string; estado: EstadoDiseno; motivo: string; cubre: string[]; creado: string }
export interface Entrega { id: string; proyectoId: string; disenoId: string; version: number; resumen: string; cubre: string[]; archivoId: string | null; estado: 'por_aprobar' | 'aprobada' | 'devuelta'; autorId: string; decideId: string | null; comentario: string; creado: string; decidido: string | null }
export interface Pieza { id: string; proyectoId: string; disenoId: string; nombre: string; responsableId: string; fabricante: string; cantidad: number; fecha: string; estado: EstadoPieza; vuelta: number; motivo: string; creado: string }
export interface Prueba { id: string; proyectoId: string; requisitoId: string | null; resultado: 'cumple' | 'no_cumple'; medido: string; participantes: string; archivoId: string | null; autorId: string; creado: string; vigente: number }
export interface Cambio {
  id: string; proyectoId: string; codigo: string; clase: ClaseCambio; requisitoClase: ClaseRequisito | null; requisitoId: string | null; texto: string; criterio: string;
  fechaNueva: string | null; motivo: string; impacto: string; disenos: string[]; piezas: string[]; estado: EstadoCambio;
  pideId: string; evaluaId: string | null; decideId: string | null; comentario: string; creado: string; decidido: string | null;
}
export interface Material { id: string; proyectoId: string; nombre: string; proveedor: string; porUnidad: number; extra: number; costo: number; fecha: string; estado: EstadoMaterial }
export interface Archivo { id: string; proyectoId: string; nombre: string; bytes: number; subidoPor: string; creado: string }
export interface Suceso { id: number; proyectoId: string | null; usuarioId: string; usuarioNombre: string; accion: string; detalle: string; creado: string }

export interface Expediente {
  proyecto: Proyecto; requisitos: Requisito[]; disenos: Diseno[]; entregas: Entrega[]; piezas: Pieza[];
  pruebas: Prueba[]; cambios: Cambio[]; materiales: Material[]; archivos: Archivo[];
}
export type Persona = Pick<Usuario, 'id' | 'nombre' | 'area' | 'rol' | 'activo'>;
export interface Pendiente { clave: string; proyectoId: string; titulo: string; detalle: string; fecha: string | null; vencido: boolean; pestana: Pestana }
export type Pestana = 'encargo' | 'diseno' | 'prototipo' | 'pruebas' | 'cierre' | 'cambios' | 'materiales' | 'historial';
