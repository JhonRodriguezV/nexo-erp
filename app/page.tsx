'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';

type Role = 'superadmin' | 'coordinator' | 'member' | 'viewer';
type StageKey = 'research' | 'fabrication' | 'shipping';
type StageStatus = 'pending' | 'active' | 'completed';
type TaskStatus = 'Pendiente' | 'En curso' | 'Bloqueada' | 'Terminada';
type Priority = 'Baja' | 'Media' | 'Alta' | 'Crítica';
type View = 'dashboard' | 'workflow' | 'tasks' | 'users' | 'history' | 'roadmap';

type User = { id: string; name: string; username: string; email: string; password: string; role: Role; area: string; active: boolean };
type ProjectTask = { id: string; title: string; description: string; stage: StageKey; assigneeId: string; startDate: string; dueDate: string; status: TaskStatus; progress: number; priority: Priority; createdBy: string; createdAt: string };
type ProjectStage = { key: StageKey; ownerId: string; status: StageStatus; startedAt: string | null; completedAt: string | null };
type ShippingInfo = { carrier: string; trackingNumber: string; shippedAt: string; estimatedArrival: string; arrivedAt: string };
type HistoryItem = { id: string; at: string; userId: string; action: string; detail: string; stage?: StageKey; taskId?: string };
type EmailNotice = { id: string; at: string; to: string; subject: string; status: 'Preparado' | 'Enviado' };
type Project = { id: string; code: string; name: string; description: string; startDate: string; targetDate: string; ownerId: string; stages: ProjectStage[]; tasks: ProjectTask[]; shipping: ShippingInfo; history: HistoryItem[] };
type ERPState = { users: User[]; projects: Project[]; emails: EmailNotice[] };

const roleLabels: Record<Role, string> = { superadmin: 'Superusuario', coordinator: 'Coordinador', member: 'Colaborador', viewer: 'Consulta' };
const stageLabels: Record<StageKey, { label: string; short: string; description: string; number: string }> = {
  research: { label: 'Investigación', short: 'I+D', description: 'Definición, diseño, validaciones y documentación técnica.', number: '01' },
  fabrication: { label: 'Fabricación de prototipado', short: 'Prototipado', description: 'Construcción, ensamble, recepción y verificación coordinada de la pieza.', number: '02' },
  shipping: { label: 'Envío', short: 'Logística', description: 'Despacho, número de guía, seguimiento y confirmación de llegada.', number: '03' },
};

const todayIso = () => new Date().toISOString().slice(0, 10);
const nowIso = () => new Date().toISOString();
const makeId = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const initialState: ERPState = {
  users: [
    { id: 'u-admin', name: 'Stiven Rodríguez', username: 'admin', email: 'skytechagl@gmail.com', password: 'Nexo2026!', role: 'superadmin', area: 'Dirección', active: true },
    { id: 'u-laura', name: 'Laura Méndez', username: 'laura', email: 'laura@nexo.local', password: 'Nexo2026!', role: 'coordinator', area: 'I+D', active: true },
    { id: 'u-diego', name: 'Diego Ruiz', username: 'diego', email: 'diego@nexo.local', password: 'Nexo2026!', role: 'member', area: 'Producción', active: true },
    { id: 'u-ana', name: 'Ana Torres', username: 'ana', email: 'ana@nexo.local', password: 'Nexo2026!', role: 'viewer', area: 'Administración', active: true },
  ],
  projects: [{
    id: 'project-atlas', code: 'PR-024', name: 'Luminaria Atlas L-100', description: 'Desarrollo y entrega del prototipo funcional para validación del cliente.', startDate: '2026-08-20', targetDate: '2026-10-30', ownerId: 'u-laura',
    stages: [
      { key: 'research', ownerId: 'u-laura', status: 'active', startedAt: '2026-08-20', completedAt: null },
      { key: 'fabrication', ownerId: 'u-diego', status: 'pending', startedAt: null, completedAt: null },
      { key: 'shipping', ownerId: 'u-laura', status: 'pending', startedAt: null, completedAt: null },
    ],
    tasks: [
      { id: 't-01', title: 'Validar requerimientos técnicos', description: 'Confirmar potencia, protección IP y dimensiones finales.', stage: 'research', assigneeId: 'u-laura', startDate: '2026-08-20', dueDate: '2026-08-28', status: 'Terminada', progress: 100, priority: 'Alta', createdBy: 'u-admin', createdAt: '2026-08-20T13:00:00.000Z' },
      { id: 't-02', title: 'Aprobar diseño mecánico', description: 'Revisión de planos, tolerancias y puntos de fijación.', stage: 'research', assigneeId: 'u-laura', startDate: '2026-08-24', dueDate: '2026-09-04', status: 'En curso', progress: 70, priority: 'Crítica', createdBy: 'u-admin', createdAt: '2026-08-20T13:05:00.000Z' },
      { id: 't-03', title: 'Completar ficha de materiales', description: 'Cerrar la lista técnica preliminar y sus alternativas.', stage: 'research', assigneeId: 'u-diego', startDate: '2026-08-25', dueDate: '2026-09-08', status: 'En curso', progress: 45, priority: 'Alta', createdBy: 'u-laura', createdAt: '2026-08-21T15:00:00.000Z' },
      { id: 't-04', title: 'Fabricar cuerpo de aluminio', description: 'Mecanizado, acabado y control dimensional.', stage: 'fabrication', assigneeId: 'u-diego', startDate: '2026-09-09', dueDate: '2026-09-25', status: 'Pendiente', progress: 0, priority: 'Alta', createdBy: 'u-laura', createdAt: '2026-08-22T14:00:00.000Z' },
      { id: 't-05', title: 'Ensamblar electrónica y óptica', description: 'Integración eléctrica y primera prueba de encendido.', stage: 'fabrication', assigneeId: 'u-diego', startDate: '2026-09-26', dueDate: '2026-10-09', status: 'Pendiente', progress: 0, priority: 'Media', createdBy: 'u-laura', createdAt: '2026-08-22T14:05:00.000Z' },
      { id: 't-06', title: 'Pruebas finales y liberación', description: 'Pruebas eléctricas, térmicas, IP y acta de liberación.', stage: 'fabrication', assigneeId: 'u-laura', startDate: '2026-10-10', dueDate: '2026-10-20', status: 'Pendiente', progress: 0, priority: 'Crítica', createdBy: 'u-admin', createdAt: '2026-08-22T14:10:00.000Z' },
      { id: 't-07', title: 'Preparar empaque y documentos', description: 'Lista de empaque, certificado y protección del prototipo.', stage: 'shipping', assigneeId: 'u-diego', startDate: '2026-10-21', dueDate: '2026-10-24', status: 'Pendiente', progress: 0, priority: 'Media', createdBy: 'u-laura', createdAt: '2026-08-22T14:15:00.000Z' },
      { id: 't-08', title: 'Despachar y confirmar recepción', description: 'Registrar guía, monitorear el envío y confirmar llegada.', stage: 'shipping', assigneeId: 'u-laura', startDate: '2026-10-24', dueDate: '2026-10-30', status: 'Pendiente', progress: 0, priority: 'Alta', createdBy: 'u-admin', createdAt: '2026-08-22T14:20:00.000Z' },
    ],
    shipping: { carrier: '', trackingNumber: '', shippedAt: '', estimatedArrival: '', arrivedAt: '' },
    history: [
      { id: 'h-03', at: '2026-08-25T16:30:00.000Z', userId: 'u-laura', action: 'Avance actualizado', detail: 'Aprobar diseño mecánico pasó de 45% a 70%.', stage: 'research', taskId: 't-02' },
      { id: 'h-02', at: '2026-08-22T14:20:00.000Z', userId: 'u-admin', action: 'Plan de trabajo creado', detail: 'Se definieron 8 tareas para las tres etapas del proyecto.' },
      { id: 'h-01', at: '2026-08-20T13:00:00.000Z', userId: 'u-admin', action: 'Proyecto iniciado', detail: 'Se abrió PR-024 y comenzó la etapa de investigación.', stage: 'research' },
    ],
  }],
  emails: [{ id: 'e-01', at: '2026-08-25T16:30:00.000Z', to: 'skytechagl@gmail.com', subject: 'NEXO · Avance actualizado en PR-024', status: 'Preparado' }],
};

const formatDate = (value: string, includeTime = false) => {
  if (!value) return 'Sin registrar';
  const date = new Date(value.length === 10 ? `${value}T12:00:00` : value);
  return new Intl.DateTimeFormat('es-CO', includeTime ? { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' } : { day: '2-digit', month: 'short', year: 'numeric' }).format(date).replaceAll('.', '');
};
const initials = (name: string) => name.split(' ').slice(0, 2).map((word) => word[0]).join('').toUpperCase();
const taskProgress = (tasks: ProjectTask[]) => tasks.length ? Math.round(tasks.reduce((sum, task) => sum + task.progress, 0) / tasks.length) : 0;
const isLate = (task: ProjectTask) => task.status !== 'Terminada' && task.dueDate < todayIso();

export default function Home() {
  const [state, setState] = useState<ERPState>(initialState);
  const [ready, setReady] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [view, setView] = useState<View>('dashboard');
  const [stage, setStage] = useState<StageKey>('research');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Todas' | TaskStatus | 'Vencidas'>('Todas');
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [showUserModal, setShowUserModal] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [toast, setToast] = useState('');

  useEffect(() => {
    const saved = localStorage.getItem('nexo-erp-local-v3');
    if (saved) { try { setState(JSON.parse(saved)); } catch { /* conserva datos iniciales */ } }
    const userId = localStorage.getItem('nexo-user') || sessionStorage.getItem('nexo-user');
    const requestedView = new URLSearchParams(window.location.search).get('view');
    setCurrentUserId(userId);
    if (requestedView === 'users' || requestedView === 'roadmap') setView(requestedView);
    else if (userId) { window.location.replace('/operaciones?view=resumen'); return; }
    setReady(true);
  }, []);
  useEffect(() => { if (ready) localStorage.setItem('nexo-erp-local-v3', JSON.stringify(state)); }, [state, ready]);
  useEffect(() => { if (!toast) return; const timer = window.setTimeout(() => setToast(''), 3200); return () => window.clearTimeout(timer); }, [toast]);

  const currentUser = state.users.find((user) => user.id === currentUserId && user.active) ?? null;
  const project = state.projects[0];
  const usersById = useMemo(() => Object.fromEntries(state.users.map((user) => [user.id, user])), [state.users]);
  const canManage = currentUser?.role === 'superadmin' || currentUser?.role === 'coordinator';
  const isSuper = currentUser?.role === 'superadmin';
  const filteredTasks = project.tasks.filter((task) => {
    const term = search.trim().toLocaleLowerCase('es');
    const matchesTerm = !term || `${task.title} ${task.description} ${usersById[task.assigneeId]?.name ?? ''}`.toLocaleLowerCase('es').includes(term);
    const matchesStatus = statusFilter === 'Todas' || (statusFilter === 'Vencidas' ? isLate(task) : task.status === statusFilter);
    return matchesTerm && matchesStatus;
  });
  const editingTask = project.tasks.find((task) => task.id === editingTaskId) ?? null;
  const projectProgress = Math.round(taskProgress(project.tasks.filter((task) => task.stage === 'research')) * .3 + taskProgress(project.tasks.filter((task) => task.stage === 'fabrication')) * .5 + taskProgress(project.tasks.filter((task) => task.stage === 'shipping')) * .2);

  const updateProject = (producer: (current: Project) => Project) => setState((current) => ({ ...current, projects: current.projects.map((item) => item.id === project.id ? producer(item) : item) }));
  const addHistory = (current: Project, action: string, detail: string, extra: Partial<HistoryItem> = {}): Project => ({ ...current, history: [{ id: makeId('history'), at: nowIso(), userId: currentUser!.id, action, detail, ...extra }, ...current.history] });
  const queueEmail = (userId: string, subject: string) => {
    const recipient = usersById[userId];
    if (recipient) setState((current) => ({ ...current, emails: [{ id: makeId('email'), at: nowIso(), to: recipient.email, subject, status: 'Preparado' }, ...current.emails] }));
  };

  const handleLogin = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const username = String(form.get('username')).trim().toLocaleLowerCase('es');
    const user = state.users.find((item) => item.active && item.username.toLocaleLowerCase('es') === username && item.password === String(form.get('password')));
    if (!user) { setToast('Usuario o contraseña incorrectos.'); return; }
    (form.get('remember') === 'on' ? localStorage : sessionStorage).setItem('nexo-user', user.id);
    setCurrentUserId(user.id); const requestedView = new URLSearchParams(window.location.search).get('view'); if (requestedView === 'users' && user.role === 'superadmin') { setView('users'); return; } window.location.href = '/operaciones?view=resumen';
  };
  const logout = () => { localStorage.removeItem('nexo-user'); sessionStorage.removeItem('nexo-user'); setCurrentUserId(null); setView('dashboard'); };

  const saveTask = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!currentUser || !canManage) return;
    const form = new FormData(event.currentTarget);
    const startDate = String(form.get('startDate') || editingTask?.startDate);
    const dueDate = String(form.get('dueDate') || editingTask?.dueDate);
    if (startDate < project.startDate) { setToast(`La tarea no puede iniciar antes del ${formatDate(project.startDate)}.`); return; }
    if (dueDate < startDate) { setToast('La fecha final no puede ser anterior a la fecha inicial.'); return; }
    if (dueDate > project.targetDate) { setToast(`La tarea no puede superar la fecha objetivo del ${formatDate(project.targetDate)}.`); return; }
    const assigneeId = String(form.get('assigneeId'));
    const taskStage = String(form.get('stage')) as StageKey;
    const title = String(form.get('title')).trim();
    const description = String(form.get('description')).trim();
    const priority = String(form.get('priority')) as Priority;
    if (editingTask) {
      updateProject((current) => {
        const original = current.tasks.find((task) => task.id === editingTask.id)!;
        const nextTask = { ...original, title, description, assigneeId, stage: taskStage, priority, startDate: isSuper ? startDate : original.startDate, dueDate: isSuper ? dueDate : original.dueDate };
        return addHistory({ ...current, tasks: current.tasks.map((task) => task.id === original.id ? nextTask : task) }, 'Tarea editada', `${title} fue actualizada por ${currentUser.name}.`, { taskId: original.id, stage: taskStage });
      });
      if (assigneeId !== editingTask.assigneeId) queueEmail(assigneeId, `NEXO · Te asignaron ${title}`);
      setToast('Tarea actualizada y registrada en el histórico.');
    } else {
      const task: ProjectTask = { id: makeId('task'), title, description, assigneeId, stage: taskStage, startDate, dueDate, status: 'Pendiente', progress: 0, priority, createdBy: currentUser.id, createdAt: nowIso() };
      updateProject((current) => addHistory({ ...current, tasks: [...current.tasks, task] }, 'Tarea creada', `${title} fue asignada a ${usersById[assigneeId]?.name}.`, { taskId: task.id, stage: taskStage }));
      queueEmail(assigneeId, `NEXO · Nueva tarea asignada: ${title}`);
      setToast('Tarea creada; el correo de asignación quedó preparado.');
    }
    setShowTaskModal(false); setEditingTaskId(null);
  };

  const updateTaskProgress = (task: ProjectTask, progress: number) => {
    if (!currentUser) return;
    const allowed = isSuper || currentUser.role === 'coordinator' || (currentUser.role === 'member' && task.assigneeId === currentUser.id);
    if (!allowed) { setToast('Tu perfil no tiene permiso para modificar esta tarea.'); return; }
    const status: TaskStatus = progress === 100 ? 'Terminada' : progress > 0 ? 'En curso' : 'Pendiente';
    updateProject((current) => addHistory({ ...current, tasks: current.tasks.map((item) => item.id === task.id ? { ...item, progress, status } : item) }, 'Avance actualizado', `${task.title} cambió a ${progress}% (${status}).`, { taskId: task.id, stage: task.stage }));
    if (progress === 100) queueEmail(project.ownerId, `NEXO · Tarea terminada: ${task.title}`);
  };
  const updateTaskStatus = (task: ProjectTask, status: TaskStatus) => {
    if (!currentUser) return;
    const allowed = isSuper || currentUser.role === 'coordinator' || (currentUser.role === 'member' && task.assigneeId === currentUser.id);
    if (!allowed) { setToast('Tu perfil no tiene permiso para cambiar el estado.'); return; }
    const progress = status === 'Terminada' ? 100 : status === 'Pendiente' ? 0 : task.progress === 100 ? 90 : task.progress;
    updateProject((current) => addHistory({ ...current, tasks: current.tasks.map((item) => item.id === task.id ? { ...item, status, progress } : item) }, 'Estado actualizado', `${task.title} cambió a “${status}”.`, { taskId: task.id, stage: task.stage }));
    queueEmail(project.ownerId, `NEXO · ${task.title}: ${status}`);
  };
  const deleteTask = (task: ProjectTask) => {
    if (!isSuper || !currentUser) { setToast('Solo el superusuario puede eliminar tareas.'); return; }
    if (!window.confirm(`¿Eliminar la tarea “${task.title}”? El registro permanecerá en el histórico.`)) return;
    updateProject((current) => addHistory({ ...current, tasks: current.tasks.filter((item) => item.id !== task.id) }, 'Tarea eliminada', `${task.title} fue eliminada por el superusuario.`, { stage: task.stage }));
    setToast('Tarea eliminada; la acción quedó registrada.');
  };

  const advanceStage = () => {
    if (!currentUser || !canManage) return;
    const activeStage = project.stages.find((item) => item.key === stage)!;
    const progress = taskProgress(project.tasks.filter((task) => task.stage === stage));
    if (progress < 100) { setToast('Todas las tareas de la etapa deben estar terminadas para avanzar.'); return; }
    const order: StageKey[] = ['research', 'fabrication', 'shipping'];
    if (stage === 'shipping') {
      if (!project.shipping.trackingNumber || !project.shipping.arrivedAt) { setToast('Para cerrar el envío debes registrar la guía y la fecha real de llegada.'); return; }
      updateProject((current) => addHistory({ ...current, stages: current.stages.map((item) => item.key === 'shipping' ? { ...item, status: 'completed', completedAt: todayIso() } : item) }, 'Proyecto completado', `El proyecto llegó a destino el ${formatDate(project.shipping.arrivedAt)}.`, { stage: 'shipping' }));
      setToast('Proyecto completado y entrega confirmada.'); return;
    }
    if (activeStage.status === 'completed') return;
    const nextKey = order[order.indexOf(stage) + 1];
    updateProject((current) => addHistory({ ...current, stages: current.stages.map((item) => item.key === stage ? { ...item, status: 'completed', completedAt: todayIso() } : item.key === nextKey ? { ...item, status: 'active', startedAt: todayIso() } : item) }, 'Etapa completada', `${stageLabels[stage].label} terminó; ${stageLabels[nextKey].label} quedó habilitada.`, { stage: nextKey }));
    queueEmail(project.stages.find((item) => item.key === nextKey)!.ownerId, `NEXO · Inicia la etapa de ${stageLabels[nextKey].label}`);
    setStage(nextKey); setToast(`${stageLabels[nextKey].label} quedó habilitada.`);
  };

  const saveShipping = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!currentUser || !canManage) return;
    const form = new FormData(event.currentTarget);
    const shippedAt = String(form.get('shippedAt')); const estimatedArrival = String(form.get('estimatedArrival')); const arrivedAt = String(form.get('arrivedAt'));
    if (shippedAt && shippedAt < project.startDate) { setToast('La fecha de despacho no puede ser anterior al inicio del proyecto.'); return; }
    if (estimatedArrival && (!shippedAt || estimatedArrival < shippedAt)) { setToast('La llegada estimada no puede ser anterior al despacho.'); return; }
    if (arrivedAt && (!shippedAt || arrivedAt < shippedAt)) { setToast('La llegada real no puede ser anterior al despacho.'); return; }
    const shipping: ShippingInfo = { carrier: String(form.get('carrier')).trim(), trackingNumber: String(form.get('trackingNumber')).trim(), shippedAt, estimatedArrival, arrivedAt };
    updateProject((current) => addHistory({ ...current, shipping }, arrivedAt ? 'Llegada registrada' : 'Envío actualizado', arrivedAt ? `Entrega confirmada el ${formatDate(arrivedAt)} con guía ${shipping.trackingNumber}.` : `Se registró la guía ${shipping.trackingNumber || 'pendiente'}.`, { stage: 'shipping' }));
    queueEmail(project.ownerId, arrivedAt ? `NEXO · Entrega confirmada (${project.code})` : `NEXO · Datos de envío actualizados (${project.code})`); setToast('Información logística guardada en el histórico.');
  };

  const addUser = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isSuper || !currentUser) return;
    const form = new FormData(event.currentTarget); const username = String(form.get('username')).trim().toLocaleLowerCase('es');
    if (state.users.some((user) => user.username.toLocaleLowerCase('es') === username)) { setToast('Ese nombre de usuario ya existe.'); return; }
    const user: User = { id: makeId('user'), name: String(form.get('name')).trim(), username, email: String(form.get('email')).trim(), password: String(form.get('password')), role: String(form.get('role')) as Role, area: String(form.get('area')).trim(), active: true };
    setState((current) => ({ ...current, users: [...current.users, user], emails: [{ id: makeId('email'), at: nowIso(), to: user.email, subject: 'NEXO ERP · Tu cuenta fue creada', status: 'Preparado' }, ...current.emails], projects: current.projects.map((item) => item.id === project.id ? addHistory(item, 'Usuario creado', `${user.name} fue agregado con perfil ${roleLabels[user.role]}.`) : item) }));
    setShowUserModal(false); setToast('Usuario creado; el correo de bienvenida quedó preparado.');
  };
  const toggleUser = (user: User) => { if (!isSuper || user.role === 'superadmin') return; setState((current) => ({ ...current, users: current.users.map((item) => item.id === user.id ? { ...item, active: !item.active } : item) })); setToast(user.active ? 'Usuario desactivado.' : 'Usuario reactivado.'); };

  if (!ready) return <div className="loading-screen"><span>N</span><i /></div>;
  if (!currentUser) return <LoginScreen onSubmit={handleLogin} />;

  return <main className="erp-shell"><aside className="sidebar"><button className="brand" onClick={() => { window.location.href = '/operaciones?view=resumen'; }}><span>N</span><strong>NEXO</strong><small>ERP</small></button><div className="workspace"><span>ESPACIO DE TRABAJO</span><strong>Proyectos Skytech</strong></div><nav className="main-nav" aria-label="Navegación principal"><NavButton active={false} icon="⌂" label="Resumen" onClick={() => { window.location.href = '/operaciones?view=resumen'; }} /><NavButton active={false} icon="◇" label="Proyectos y operaciones" onClick={() => { window.location.href = '/operaciones?view=proyectos'; }} /><NavButton active={false} icon="✓" label="Todas las tareas" onClick={() => { window.location.href = '/operaciones?view=pendientes'; }} />{isSuper && <NavButton active={view === 'users'} icon="♙" label="Usuarios y permisos" onClick={() => { setView('users'); window.history.replaceState(null, '', '/?view=users'); }} />}</nav><div className="nav-divider"><span>PRÓXIMOS MÓDULOS</span></div><nav className="main-nav muted"><NavButton active={view === 'roadmap'} icon="↗" label="Compras y manufactura" onClick={() => setView('roadmap')} /></nav><div className="role-card"><span className={`avatar role-${currentUser.role}`}>{initials(currentUser.name)}</span><div><strong>{currentUser.name}</strong><small>{roleLabels[currentUser.role]}</small></div><button onClick={logout} title="Cerrar sesión">↪</button></div></aside><section className="workspace-content"><header className="topbar"><div className="mobile-logo"><span>N</span><strong>NEXO</strong></div><label className="global-search"><span>⌕</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar usuarios…" /></label><div className="project-selector"><small>ADMINISTRACIÓN</small><strong>{view === 'users' ? 'Usuarios y permisos' : 'Configuración del ERP'}</strong></div><button className="notification-button" onClick={() => setShowNotifications(!showNotifications)} aria-label="Notificaciones"><span>✉</span>{state.emails.length > 0 && <i>{state.emails.length}</i>}</button>{showNotifications && <NotificationPanel emails={state.emails} onClose={() => setShowNotifications(false)} />}</header><div className="page-content">{view === 'users' && isSuper && <UsersView users={state.users} onNew={() => setShowUserModal(true)} onToggle={toggleUser} />}{view === 'roadmap' && <RoadmapView />}</div></section>{showUserModal && <UserModal onClose={() => setShowUserModal(false)} onSubmit={addUser} />}{toast && <div className="toast" role="status"><span>✓</span>{toast}</div>}</main>;
}

function NavButton({ active, icon, label, onClick }: { active: boolean; icon: string; label: string; onClick: () => void }) { return <button className={active ? 'active' : ''} onClick={onClick}><span>{icon}</span>{label}</button>; }

function LoginScreen({ onSubmit }: { onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  const [showPassword, setShowPassword] = useState(false);
  return <main className="login-page"><section className="login-story"><div className="login-brand"><span>N</span><strong>NEXO</strong><small>ERP</small></div><div className="login-copy"><span className="eyebrow">CONTROL OPERATIVO CON RESPONSABLES</span><h1>Del primer hallazgo<br />a la <em>entrega.</em></h1><p>Un espacio claro para coordinar tareas, proteger fechas críticas y conservar cada decisión del proyecto.</p><div className="login-features"><span><i>01</i> Permisos según el rol de cada persona</span><span><i>02</i> Investigación, fabricación y envío conectados</span><span><i>03</i> Historial y avisos sin perder información</span></div></div><small className="local-label">● VERSIÓN LOCAL DE REVISIÓN</small></section><section className="login-access"><form onSubmit={onSubmit} className="login-card"><span className="eyebrow">ACCESO SEGURO</span><h2>Bienvenido de nuevo</h2><p>Usa un perfil para comprobar lo que puede hacer cada tipo de usuario.</p><label><span>USUARIO</span><input name="username" defaultValue="admin" required autoFocus autoComplete="username" /></label><label><span>CONTRASEÑA</span><div className="password-field"><input name="password" defaultValue="Nexo2026!" required type={showPassword ? 'text' : 'password'} autoComplete="current-password" /><button type="button" onClick={() => setShowPassword(!showPassword)}>{showPassword ? 'Ocultar' : 'Ver'}</button></div></label><label className="remember"><input type="checkbox" name="remember" /><span>Recordarme en este equipo</span></label><button className="login-button" type="submit">Ingresar a NEXO <span>→</span></button><div className="demo-users"><strong>PERFILES DE PRUEBA</strong><p><b>admin</b> · Superusuario &nbsp; <b>laura</b> · Coordinador</p><p><b>diego</b> · Colaborador &nbsp; <b>ana</b> · Solo consulta</p><small>Todos usan la contraseña <b>Nexo2026!</b></small></div></form></section></main>;
}

function PageIntro({ eyebrow, title, subtitle, action }: { eyebrow: string; title: string; subtitle: string; action?: React.ReactNode }) { return <div className="page-intro"><div><span>{eyebrow}</span><h1>{title}</h1><p>{subtitle}</p></div>{action}</div>; }
function Metric({ label, value, note, tone = '' }: { label: string; value: string; note: string; tone?: string }) { return <article className={`metric ${tone}`}><span>{label}</span><strong>{value}</strong><small>{note}</small></article>; }

function Dashboard({ project, usersById, progress, onOpenWorkflow, onOpenTasks }: { project: Project; usersById: Record<string, User>; progress: number; onOpenWorkflow: (key: StageKey) => void; onOpenTasks: () => void }) {
  const late = project.tasks.filter(isLate).length; const done = project.tasks.filter((task) => task.status === 'Terminada').length; const active = project.stages.find((item) => item.status === 'active');
  return <><PageIntro eyebrow="CENTRO DE CONTROL" title="Radar del proyecto" subtitle="Qué está pasando, quién responde y cuál es el siguiente paso." /><section className="project-hero"><div className="project-main"><div className="project-code"><span>{project.code}</span><i>EN CURSO</i></div><h2>{project.name}</h2><p>{project.description}</p><div className="project-meta"><span><small>RESPONSABLE</small><strong>{usersById[project.ownerId]?.name}</strong></span><span><small>INICIO</small><strong>{formatDate(project.startDate)}</strong></span><span><small>FECHA OBJETIVO</small><strong>{formatDate(project.targetDate)}</strong></span></div></div><div className="overall-progress"><div className="progress-ring" style={{ '--progress': `${progress * 3.6}deg` } as React.CSSProperties}><span><strong>{progress}%</strong><small>avance total</small></span></div><p>Etapa actual</p><strong>{active ? stageLabels[active.key].label : 'Proyecto completado'}</strong></div></section><section className="metrics"><Metric label="Tareas completadas" value={`${done} / ${project.tasks.length}`} note={`${Math.round(done / project.tasks.length * 100)}% del plan`} tone="green" /><Metric label="Tareas vencidas" value={String(late)} note={late ? 'Requieren atención' : 'Todo a tiempo'} tone={late ? 'red' : 'green'} /><Metric label="Personas activas" value={String(new Set(project.tasks.map((task) => task.assigneeId)).size)} note="Con responsabilidades" /><Metric label="Cambios registrados" value={String(project.history.length)} note="Histórico auditable" /></section><section className="dashboard-grid"><article className="panel stage-overview"><div className="panel-head"><div><h3>Ruta del proyecto</h3><p>Una etapa se habilita cuando la anterior termina.</p></div></div><div className="stage-list">{project.stages.map((item) => { const tasks = project.tasks.filter((task) => task.stage === item.key); const pct = taskProgress(tasks); return <button key={item.key} onClick={() => onOpenWorkflow(item.key)} className={`stage-summary ${item.status}`}><span className="stage-number">{stageLabels[item.key].number}</span><div><small>{item.status === 'completed' ? 'COMPLETADA' : item.status === 'active' ? 'EN CURSO' : 'BLOQUEADA'}</small><strong>{stageLabels[item.key].label}</strong><p>{usersById[item.ownerId]?.name}</p></div><div className="stage-percent"><strong>{pct}%</strong><i><span style={{ width: `${pct}%` }} /></i></div><em>→</em></button>; })}</div></article><article className="panel attention-panel"><div className="panel-head"><div><h3>Atención prioritaria</h3><p>Tareas críticas, vencidas o bloqueadas.</p></div><button onClick={onOpenTasks}>Ver todas</button></div><div className="attention-list">{project.tasks.filter((task) => task.priority === 'Crítica' || isLate(task) || task.status === 'Bloqueada').slice(0, 4).map((task) => <div key={task.id}><span className={`priority-dot priority-${task.priority.toLowerCase().replace('í', 'i')}`} /><div><strong>{task.title}</strong><small>{stageLabels[task.stage].label} · {usersById[task.assigneeId]?.name}</small></div><em className={isLate(task) ? 'late' : ''}>{isLate(task) ? 'Vencida' : formatDate(task.dueDate)}</em></div>)}</div></article></section></>;
}

function WorkflowView({ project, usersById, stage, setStage, currentUser, canManage, isSuper, onNewTask, onEditTask, onDeleteTask, onProgress, onStatus, onAdvance, onSaveShipping }: { project: Project; usersById: Record<string, User>; stage: StageKey; setStage: (key: StageKey) => void; currentUser: User; canManage: boolean; isSuper: boolean; onNewTask: () => void; onEditTask: (task: ProjectTask) => void; onDeleteTask: (task: ProjectTask) => void; onProgress: (task: ProjectTask, progress: number) => void; onStatus: (task: ProjectTask, status: TaskStatus) => void; onAdvance: () => void; onSaveShipping: (event: FormEvent<HTMLFormElement>) => void }) {
  const item = project.stages.find((row) => row.key === stage)!; const tasks = project.tasks.filter((task) => task.stage === stage); const progress = taskProgress(tasks); const owner = usersById[item.ownerId]; const previousIncomplete = stage === 'fabrication' ? project.stages.find((row) => row.key === 'research')?.status !== 'completed' : stage === 'shipping' ? project.stages.find((row) => row.key === 'fabrication')?.status !== 'completed' : false;
  return <><PageIntro eyebrow="TRAZABILIDAD DEL PROYECTO" title="Avance por etapas" subtitle="Investigación, fabricación y envío viven en una sola pestaña, con responsables e histórico." action={canManage && <button className="primary-button" onClick={onNewTask}>＋ Nueva tarea</button>} /><div className="stage-tabs">{project.stages.map((row) => <button key={row.key} onClick={() => setStage(row.key)} className={stage === row.key ? 'active' : ''}><span className={`stage-tab-state ${row.status}`} /><b>{stageLabels[row.key].number}</b><div><strong>{stageLabels[row.key].label}</strong><small>{row.status === 'completed' ? 'Completada' : row.status === 'active' ? 'En curso' : 'Pendiente'}</small></div></button>)}</div><section className={`stage-hero stage-${item.status}`}><div className="stage-copy"><span>{stageLabels[stage].short} · ETAPA {stageLabels[stage].number}</span><h2>{stageLabels[stage].label}</h2><p>{stageLabels[stage].description}</p><div className="owner-chip"><span className={`avatar role-${owner?.role}`}>{owner ? initials(owner.name) : '—'}</span><div><small>RESPONSABLE DE ETAPA</small><strong>{owner?.name ?? 'Sin asignar'}</strong></div></div></div><div className="stage-score"><span>AVANCE DE ETAPA</span><strong>{progress}<small>%</small></strong><i><b style={{ width: `${progress}%` }} /></i><p>{tasks.filter((task) => task.status === 'Terminada').length} de {tasks.length} tareas terminadas</p></div><div className="stage-gate"><span>CONTROL DE PASO</span><strong>{previousIncomplete ? 'Etapa bloqueada' : progress === 100 ? 'Lista para avanzar' : item.status === 'completed' ? 'Etapa cerrada' : 'Trabajo en curso'}</strong><p>{previousIncomplete ? 'Primero debe terminar la etapa anterior.' : progress === 100 ? 'Las condiciones de avance están completas.' : 'Completa todas las tareas para habilitar el siguiente paso.'}</p>{item.status !== 'completed' && <button disabled={!canManage || previousIncomplete || progress < 100} onClick={onAdvance}>{stage === 'shipping' ? 'Cerrar proyecto' : `Finalizar e iniciar ${stage === 'research' ? 'fabricación' : 'envío'}`} <span>→</span></button>}</div></section>{stage === 'shipping' && <ShippingForm project={project} canManage={canManage && !previousIncomplete} onSubmit={onSaveShipping} />}<section className="panel task-section"><div className="panel-head"><div><h3>Tareas de {stageLabels[stage].label.toLowerCase()}</h3><p>Solo el responsable o un coordinador puede reportar avance.</p></div><span className="permission-note">Tu perfil: <b>{roleLabels[currentUser.role]}</b></span></div><div className="task-list">{tasks.map((task) => <TaskCard key={task.id} task={task} assignee={usersById[task.assigneeId]} currentUser={currentUser} canManage={canManage} isSuper={isSuper} locked={item.status === 'pending'} onEdit={() => onEditTask(task)} onDelete={() => onDeleteTask(task)} onProgress={(value) => onProgress(task, value)} onStatus={(value) => onStatus(task, value)} />)}</div></section></>;
}

function TaskCard({ task, assignee, currentUser, canManage, isSuper, locked, onEdit, onDelete, onProgress, onStatus }: { task: ProjectTask; assignee?: User; currentUser: User; canManage: boolean; isSuper: boolean; locked: boolean; onEdit: () => void; onDelete: () => void; onProgress: (value: number) => void; onStatus: (value: TaskStatus) => void }) {
  const editable = !locked && (canManage || (currentUser.role === 'member' && task.assigneeId === currentUser.id));
  return <article className={`task-card ${isLate(task) ? 'late' : ''} ${locked ? 'locked' : ''}`}><div className="task-top"><span className={`priority priority-${task.priority.toLowerCase().replace('í', 'i')}`}>{task.priority}</span>{isLate(task) && <span className="late-badge">VENCIDA</span>}<div className="task-actions">{canManage && <button onClick={onEdit} title="Editar tarea">✎</button>}{isSuper && <button onClick={onDelete} className="danger" title="Eliminar tarea">×</button>}</div></div><h4>{task.title}</h4><p>{task.description}</p><div className="task-person"><span className={`avatar role-${assignee?.role}`}>{assignee ? initials(assignee.name) : '—'}</span><div><small>RESPONSABLE</small><strong>{assignee?.name ?? 'Sin asignar'}</strong></div></div><div className="task-dates"><span><small>INICIA</small><strong>{formatDate(task.startDate)}</strong></span><i>→</i><span><small>VENCE</small><strong>{formatDate(task.dueDate)}</strong></span></div><div className="task-control"><div className="task-status"><small>ESTADO</small><select value={task.status} disabled={!editable} onChange={(event) => onStatus(event.target.value as TaskStatus)}><option>Pendiente</option><option>En curso</option><option>Bloqueada</option><option>Terminada</option></select></div><div className="task-progress"><span><small>AVANCE</small><strong>{task.progress}%</strong></span><input type="range" min="0" max="100" step="5" disabled={!editable} value={task.progress} onChange={(event) => onProgress(Number(event.target.value))} aria-label={`Avance de ${task.title}`} /></div></div>{locked && <div className="locked-message">La etapa anterior todavía no ha terminado.</div>}</article>;
}

function ShippingForm({ project, canManage, onSubmit }: { project: Project; canManage: boolean; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) { return <section className="panel shipping-panel"><div className="panel-head"><div><h3>Datos de despacho y llegada</h3><p>La guía y la fecha real de llegada son obligatorias para cerrar el proyecto.</p></div><span className="secure-pill">🔒 Histórico automático</span></div><form onSubmit={onSubmit} className="shipping-form"><label><span>Transportadora</span><input name="carrier" defaultValue={project.shipping.carrier} disabled={!canManage} placeholder="Ej. Coordinadora" /></label><label><span>Número de guía *</span><input name="trackingNumber" defaultValue={project.shipping.trackingNumber} disabled={!canManage} required placeholder="Ej. 987654321" /></label><label><span>Fecha de despacho *</span><input type="date" name="shippedAt" defaultValue={project.shipping.shippedAt} min={project.startDate} max={project.targetDate} disabled={!canManage} required /></label><label><span>Llegada estimada</span><input type="date" name="estimatedArrival" defaultValue={project.shipping.estimatedArrival} min={project.shipping.shippedAt || project.startDate} disabled={!canManage} /></label><label><span>Fecha real de llegada</span><input type="date" name="arrivedAt" defaultValue={project.shipping.arrivedAt} min={project.shipping.shippedAt || project.startDate} disabled={!canManage} /></label>{canManage && <button className="primary-button" type="submit">Guardar seguimiento</button>}</form></section>; }

function TasksView({ tasks, usersById, currentUser, canManage, isSuper, filter, setFilter, onNew, onOpenStage, onEdit, onDelete, onProgress }: { tasks: ProjectTask[]; usersById: Record<string, User>; currentUser: User; canManage: boolean; isSuper: boolean; filter: 'Todas' | TaskStatus | 'Vencidas'; setFilter: (value: 'Todas' | TaskStatus | 'Vencidas') => void; onNew: () => void; onOpenStage: (key: StageKey) => void; onEdit: (task: ProjectTask) => void; onDelete: (task: ProjectTask) => void; onProgress: (task: ProjectTask, progress: number) => void }) {
  const filters: Array<'Todas' | TaskStatus | 'Vencidas'> = ['Todas', 'Pendiente', 'En curso', 'Bloqueada', 'Terminada', 'Vencidas'];
  return <><PageIntro eyebrow="TRABAJO ASIGNADO" title="Todas las tareas" subtitle="Consulta responsables, fechas, prioridades y avance desde una sola vista." action={canManage && <button className="primary-button" onClick={onNew}>＋ Nueva tarea</button>} /><div className="task-filters">{filters.map((item) => <button key={item} onClick={() => setFilter(item)} className={filter === item ? 'active' : ''}>{item}</button>)}</div><section className="all-tasks">{tasks.length ? tasks.map((task) => { const assignee = usersById[task.assigneeId]; const editable = canManage || (currentUser.role === 'member' && task.assigneeId === currentUser.id); return <article key={task.id} className={`task-row ${isLate(task) ? 'late' : ''}`}><button className="stage-link" onClick={() => onOpenStage(task.stage)}><span>{stageLabels[task.stage].number}</span>{stageLabels[task.stage].label}</button><div className="task-row-main"><span className={`priority priority-${task.priority.toLowerCase().replace('í', 'i')}`}>{task.priority}</span><strong>{task.title}</strong><small>{task.description}</small></div><div className="task-row-person"><span className={`avatar role-${assignee?.role}`}>{assignee ? initials(assignee.name) : '—'}</span><div><strong>{assignee?.name}</strong><small>{assignee?.area}</small></div></div><div className="task-row-date"><small>VENCE</small><strong>{formatDate(task.dueDate)}</strong>{isLate(task) && <em>Vencida</em>}</div><div className="task-row-progress"><span><strong>{task.progress}%</strong><small>{task.status}</small></span><input type="range" min="0" max="100" step="5" value={task.progress} disabled={!editable} onChange={(event) => onProgress(task, Number(event.target.value))} /></div><div className="task-row-actions">{canManage && <button onClick={() => onEdit(task)}>Editar</button>}{isSuper && <button className="danger" onClick={() => onDelete(task)}>Eliminar</button>}</div></article>; }) : <div className="empty-state"><span>⌕</span><strong>No encontramos tareas</strong><p>Prueba otro texto o cambia el filtro seleccionado.</p></div>}</section></>;
}

function UsersView({ users, onNew, onToggle }: { users: User[]; onNew: () => void; onToggle: (user: User) => void }) { return <><PageIntro eyebrow="SEGURIDAD Y RESPONSABILIDAD" title="Usuarios y permisos" subtitle="El superusuario controla quién entra y qué acciones puede realizar." action={<button className="primary-button" onClick={onNew}>＋ Agregar usuario</button>} /><section className="permission-grid"><PermissionCard role="superadmin" title="Superusuario" detail="Usuarios, fechas críticas, eliminación y configuración total." /><PermissionCard role="coordinator" title="Coordinador" detail="Crea y asigna tareas, reporta avances y cambia de etapa." /><PermissionCard role="member" title="Colaborador" detail="Actualiza únicamente sus tareas y no modifica fechas." /><PermissionCard role="viewer" title="Consulta" detail="Visualiza proyectos e histórico, sin permisos de edición." /></section><section className="panel user-panel"><div className="panel-head"><div><h3>Equipo activo</h3><p>{users.filter((user) => user.active).length} personas con acceso al ERP.</p></div></div><div className="user-table"><div className="user-row header"><span>PERSONA</span><span>USUARIO</span><span>ÁREA</span><span>ROL</span><span>ESTADO</span><span>ACCIÓN</span></div>{users.map((user) => <div className={`user-row ${!user.active ? 'inactive' : ''}`} key={user.id}><span className="user-name"><i className={`avatar role-${user.role}`}>{initials(user.name)}</i><span><strong>{user.name}</strong><small>{user.email}</small></span></span><span>@{user.username}</span><span>{user.area}</span><span><em className={`role-badge role-${user.role}`}>{roleLabels[user.role]}</em></span><span><b className={user.active ? 'active-user' : 'inactive-user'}>{user.active ? '● Activo' : '● Inactivo'}</b></span><span>{user.role === 'superadmin' ? <small>Protegido</small> : <button onClick={() => onToggle(user)}>{user.active ? 'Desactivar' : 'Reactivar'}</button>}</span></div>)}</div></section></>; }
function PermissionCard({ role, title, detail }: { role: Role; title: string; detail: string }) { return <article className={`permission-card role-border-${role}`}><span className={`avatar role-${role}`}>{title[0]}</span><div><strong>{title}</strong><p>{detail}</p></div></article>; }

function HistoryView({ project, usersById }: { project: Project; usersById: Record<string, User> }) { return <><PageIntro eyebrow="AUDITORÍA" title="Histórico del proyecto" subtitle="Cada avance, cambio de estado y decisión importante queda registrado." /><section className="history-summary"><div><span>REGISTROS</span><strong>{project.history.length}</strong></div><div><span>ÚLTIMA ACTIVIDAD</span><strong>{formatDate(project.history[0]?.at, true)}</strong></div><div><span>COBERTURA</span><strong>Investigación → Entrega</strong></div><div><span>POLÍTICA</span><strong>No editable</strong></div></section><section className="panel history-panel"><div className="history-line">{project.history.map((item) => { const user = usersById[item.userId]; return <article key={item.id}><div className="history-marker"><span>✓</span></div><div className="history-time"><strong>{formatDate(item.at, true)}</strong><small>{item.stage ? stageLabels[item.stage].label : 'General'}</small></div><div className="history-event"><strong>{item.action}</strong><p>{item.detail}</p></div><div className="history-user"><span className={`avatar role-${user?.role}`}>{user ? initials(user.name) : 'N'}</span><div><strong>{user?.name ?? 'Sistema NEXO'}</strong><small>{user ? roleLabels[user.role] : 'Automático'}</small></div></div></article>; })}</div></section></>; }

function RoadmapView() { return <><PageIntro eyebrow="EVOLUCIÓN DEL ERP" title="Módulos que vienen después" subtitle="La base queda preparada para crecer sin mezclar procesos ni perder trazabilidad." /><section className="roadmap-grid"><article><span>01</span><i>↗</i><h2>Compras</h2><p>Solicitudes, cotizaciones, aprobaciones, órdenes, proveedores y recepción.</p><ul><li>Aprobaciones por monto</li><li>Comparativo de proveedores</li><li>Alertas de entrega</li></ul><em>PRÓXIMA FASE</em></article><article><span>02</span><i>⚙</i><h2>Manufactura</h2><p>Órdenes de producción, operaciones, tiempos, calidad y consumo real.</p><ul><li>Ruta de operaciones</li><li>Registro de horas</li><li>No conformidades</li></ul><em>FASE POSTERIOR</em></article><article className="roadmap-principle"><span>BASE TRANSVERSAL</span><h2>Una sola fuente de verdad</h2><p>Usuarios, permisos, fechas, responsables, correos e histórico servirán a todos los módulos futuros.</p><div><b>🔒 Permisos</b><b>↺ Auditoría</b><b>✉ Alertas</b></div></article></section></>; }

function NotificationPanel({ emails, onClose }: { emails: EmailNotice[]; onClose: () => void }) { return <aside className="notification-panel"><div><span>NOTIFICACIONES POR CORREO</span><button onClick={onClose}>×</button></div><p>En esta versión local quedan preparadas. Al conectar Google se enviarán automáticamente.</p><section>{emails.slice(0, 8).map((email) => <article key={email.id}><span>✉</span><div><strong>{email.subject}</strong><small>{email.to} · {formatDate(email.at, true)}</small></div><em>{email.status}</em></article>)}</section></aside>; }
function ModalFrame({ title, subtitle, onClose, children }: { title: string; subtitle: string; onClose: () => void; children: React.ReactNode }) { return <div className="modal-backdrop" onMouseDown={onClose}><section className="modal" onMouseDown={(event) => event.stopPropagation()}><div className="modal-head"><div><span>NEXO ERP</span><h2>{title}</h2><p>{subtitle}</p></div><button onClick={onClose}>×</button></div>{children}</section></div>; }

function TaskModal({ project, users, task, isSuper, defaultStage, onClose, onSubmit }: { project: Project; users: User[]; task: ProjectTask | null; isSuper: boolean; defaultStage: StageKey; onClose: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  const [startDate, setStartDate] = useState(task?.startDate ?? project.startDate);
  return <ModalFrame title={task ? 'Editar tarea' : 'Nueva tarea'} subtitle={task && !isSuper ? 'Puedes editar la tarea, pero las fechas están protegidas por el superusuario.' : 'Define un responsable, fechas coherentes y la etapa correspondiente.'} onClose={onClose}><form className="modal-form" onSubmit={onSubmit}><label className="full"><span>Título de la tarea</span><input required name="title" defaultValue={task?.title} autoFocus placeholder="Ej. Aprobar diseño mecánico" /></label><label className="full"><span>Descripción</span><textarea required name="description" defaultValue={task?.description} placeholder="Explica qué debe quedar terminado." /></label><label><span>Etapa</span><select name="stage" defaultValue={task?.stage ?? defaultStage}><option value="research">Investigación</option><option value="fabrication">Fabricación</option><option value="shipping">Envío</option></select></label><label><span>Responsable</span><select name="assigneeId" defaultValue={task?.assigneeId}>{users.filter((user) => user.active && user.role !== 'viewer').map((user) => <option value={user.id} key={user.id}>{user.name} · {user.area}</option>)}</select></label><label><span>Prioridad</span><select name="priority" defaultValue={task?.priority ?? 'Media'}><option>Baja</option><option>Media</option><option>Alta</option><option>Crítica</option></select></label><label><span>Inicio</span><input type="date" name="startDate" value={startDate} onChange={(event) => setStartDate(event.target.value)} min={project.startDate} max={project.targetDate} disabled={!!task && !isSuper} required /></label><label><span>Vencimiento</span><input type="date" name="dueDate" defaultValue={task?.dueDate ?? project.targetDate} min={startDate || project.startDate} max={project.targetDate} disabled={!!task && !isSuper} required /></label>{task && !isSuper && <div className="date-lock full"><span>🔒</span><p><strong>Fechas protegidas</strong>Solo el superusuario puede modificar el inicio o vencimiento de una tarea existente.</p></div>}<div className="modal-actions full"><button type="button" onClick={onClose}>Cancelar</button><button className="primary-button" type="submit">{task ? 'Guardar cambios' : 'Crear y notificar'}</button></div></form></ModalFrame>;
}

function UserModal({ onClose, onSubmit }: { onClose: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) { return <ModalFrame title="Agregar usuario" subtitle="La cuenta se crea con permisos limitados según el rol elegido." onClose={onClose}><form className="modal-form" onSubmit={onSubmit}><label className="full"><span>Nombre completo</span><input name="name" required autoFocus placeholder="Ej. Carlos Ramírez" /></label><label><span>Usuario</span><input name="username" required placeholder="carlos" /></label><label><span>Correo</span><input name="email" type="email" required placeholder="carlos@empresa.com" /></label><label><span>Área o equipo</span><input name="area" required placeholder="Ingeniería" /></label><label><span>Rol</span><select name="role" defaultValue="member"><option value="coordinator">Coordinador</option><option value="member">Colaborador</option><option value="viewer">Solo consulta</option></select></label><label className="full"><span>Contraseña temporal</span><input name="password" required minLength={8} defaultValue="Nexo2026!" /></label><div className="date-lock full"><span>✉</span><p><strong>Correo de bienvenida</strong>En local quedará preparado; al conectar Google se enviará automáticamente.</p></div><div className="modal-actions full"><button type="button" onClick={onClose}>Cancelar</button><button className="primary-button" type="submit">Crear usuario</button></div></form></ModalFrame>; }
