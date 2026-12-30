// Quién es quién y a quién puede administrar. Lo usan el servidor y las pantallas.
export type Rol = 'superadmin' | 'manager' | 'coordinator' | 'member' | 'viewer';
export const ROLES: Rol[] = ['superadmin', 'manager', 'coordinator', 'member', 'viewer'];
export const nombreRol: Record<Rol, string> = { superadmin: 'Superusuario', manager: 'Gerente / Director', coordinator: 'Coordinador', member: 'Colaborador', viewer: 'Consulta' };

/** Perfiles que cada uno puede crear. */
export const puedeCrear: Record<Rol, Rol[]> = {
  superadmin: ['manager', 'coordinator', 'member', 'viewer', 'superadmin'],
  manager: ['coordinator', 'member', 'viewer'],
  coordinator: ['member'],
  member: [],
  viewer: [],
};
/** Desactivar cuentas y dar contraseñas nuevas: el superusuario y, sobre su equipo, el gerente. */
export const puedeAdministrar = (yo: Rol, otro: Rol) => (yo === 'superadmin' || yo === 'manager') && otro !== 'superadmin' && puedeCrear[yo].includes(otro);

/** Gerencia: define qué debe cumplir cada proyecto. El coordinador puede crearlo, pero sin pautas. */
export const ponePautas = (rol: Rol) => rol === 'superadmin' || rol === 'manager';
export const dirigeProyectos = (rol: Rol) => ponePautas(rol) || rol === 'coordinator';

/** Nadie aprueba su propio resultado: lo aprueba el coordinador del proyecto o la gerencia. */
export const puedeAprobar = (yo: { id: string; role: Rol }, coordinadorId: string | undefined, autorId: string | undefined) =>
  !!yo.id && yo.id !== autorId && (ponePautas(yo.role) || (yo.role === 'coordinator' && yo.id === coordinadorId));
