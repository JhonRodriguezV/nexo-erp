'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';

type View = 'resumen' | 'prototipos' | 'trazabilidad' | 'compras' | 'manufactura' | 'costos';
type PartStatus = 'Diseño aprobado' | 'Ordenado' | 'En fabricación' | 'En tránsito' | 'Recibido';

type Part = {
  id: string;
  name: string;
  category: string;
  provider: string;
  qtyPerUnit: number;
  overage: number;
  unitCost: number;
  promisedDate: string;
  progress: number;
  status: PartStatus;
  weight: number;
  leadDays: number;
};

type WorkStep = {
  id: string;
  name: string;
  owner: string;
  weight: number;
  progress: number;
  plannedHours: number;
  actualHours: number;
};

type Product = {
  id: string;
  code: string;
  name: string;
  quantity: number;
  startDate: string;
  targetDate: string;
  budget: number;
  hourlyRate: number;
  status: 'En curso' | 'En riesgo' | 'En espera';
  parts: Part[];
  workSteps: WorkStep[];
};

const today = new Date('2026-08-26T12:00:00');

const initialProducts: Product[] = [
  {
    id: 'atlas', code: 'PR-024', name: 'Luminaria Atlas L-100', quantity: 100,
    startDate: '2026-08-12', targetDate: '2026-09-22', budget: 28500000, hourlyRate: 42000, status: 'En curso',
    parts: [
      { id: 'p1', name: 'Cuerpo de aluminio', category: 'Mecánica', provider: 'MetalWorks', qtyPerUnit: 1, overage: 5, unitCost: 42000, promisedDate: '2026-08-28', progress: 85, status: 'En fabricación', weight: 18, leadDays: 16 },
      { id: 'p2', name: 'Tarjeta electrónica', category: 'Electrónica', provider: 'PCB Andina', qtyPerUnit: 1, overage: 5, unitCost: 68000, promisedDate: '2026-09-02', progress: 62, status: 'En fabricación', weight: 24, leadDays: 21 },
      { id: 'p3', name: 'Vidrio templado', category: 'Óptica', provider: 'CristalTec', qtyPerUnit: 1, overage: 3, unitCost: 25000, promisedDate: '2026-08-24', progress: 100, status: 'Recibido', weight: 12, leadDays: 12 },
      { id: 'p4', name: 'Módulo LED 40 W', category: 'Electrónica', provider: 'LumenParts', qtyPerUnit: 1, overage: 3, unitCost: 38000, promisedDate: '2026-09-05', progress: 45, status: 'En fabricación', weight: 20, leadDays: 24 },
      { id: 'p5', name: 'Tornillo inox M4', category: 'Fijación', provider: 'FixPro', qtyPerUnit: 4, overage: 8, unitCost: 280, promisedDate: '2026-08-22', progress: 100, status: 'Recibido', weight: 5, leadDays: 8 },
      { id: 'p6', name: 'Empaque de silicona', category: 'Sellado', provider: 'Seal Colombia', qtyPerUnit: 1, overage: 5, unitCost: 4500, promisedDate: '2026-08-30', progress: 25, status: 'Ordenado', weight: 9, leadDays: 18 },
      { id: 'p7', name: 'Caja y protección', category: 'Empaque', provider: 'PackLab', qtyPerUnit: 1, overage: 3, unitCost: 7200, promisedDate: '2026-09-10', progress: 10, status: 'Ordenado', weight: 12, leadDays: 28 },
    ],
    workSteps: [
      { id: 'w1', name: 'Inspección de componentes', owner: 'Calidad', weight: 15, progress: 75, plannedHours: 34, actualHours: 28 },
      { id: 'w2', name: 'Ensamble electrónico', owner: 'Electrónica', weight: 30, progress: 52, plannedHours: 96, actualHours: 61 },
      { id: 'w3', name: 'Ensamble mecánico', owner: 'Producción', weight: 30, progress: 38, plannedHours: 110, actualHours: 46 },
      { id: 'w4', name: 'Pruebas y certificación', owner: 'I+D', weight: 25, progress: 12, plannedHours: 80, actualHours: 9 },
    ],
  },
  {
    id: 'delta', code: 'PR-025', name: 'Controlador Delta X2', quantity: 40,
    startDate: '2026-08-18', targetDate: '2026-10-10', budget: 36200000, hourlyRate: 48000, status: 'En riesgo',
    parts: [
      { id: 'd1', name: 'PCB multicapa', category: 'Electrónica', provider: 'Circuitos SAS', qtyPerUnit: 1, overage: 10, unitCost: 188000, promisedDate: '2026-09-12', progress: 32, status: 'En fabricación', weight: 34, leadDays: 29 },
      { id: 'd2', name: 'Gabinete ABS', category: 'Mecánica', provider: 'Moldes Uno', qtyPerUnit: 1, overage: 5, unitCost: 74000, promisedDate: '2026-09-18', progress: 20, status: 'Ordenado', weight: 22, leadDays: 34 },
      { id: 'd3', name: 'Fuente 24 V', category: 'Electrónica', provider: 'PowerLab', qtyPerUnit: 1, overage: 5, unitCost: 96000, promisedDate: '2026-09-04', progress: 65, status: 'En tránsito', weight: 18, leadDays: 17 },
      { id: 'd4', name: 'Conector industrial', category: 'Conectividad', provider: 'Conexión Pro', qtyPerUnit: 3, overage: 8, unitCost: 18000, promisedDate: '2026-09-08', progress: 45, status: 'En fabricación', weight: 16, leadDays: 21 },
      { id: 'd5', name: 'Kit de fijación', category: 'Fijación', provider: 'FixPro', qtyPerUnit: 1, overage: 5, unitCost: 8500, promisedDate: '2026-08-30', progress: 100, status: 'Recibido', weight: 10, leadDays: 10 },
    ],
    workSteps: [
      { id: 'dw1', name: 'Programación de firmware', owner: 'I+D', weight: 30, progress: 58, plannedHours: 160, actualHours: 104 },
      { id: 'dw2', name: 'Ensamble de tarjetas', owner: 'Electrónica', weight: 25, progress: 18, plannedHours: 72, actualHours: 17 },
      { id: 'dw3', name: 'Integración de gabinete', owner: 'Producción', weight: 20, progress: 5, plannedHours: 48, actualHours: 6 },
      { id: 'dw4', name: 'Pruebas funcionales', owner: 'Calidad', weight: 25, progress: 0, plannedHours: 86, actualHours: 0 },
    ],
  },
  {
    id: 'solar', code: 'PR-026', name: 'Baliza Solar Nexo', quantity: 250,
    startDate: '2026-08-22', targetDate: '2026-11-04', budget: 68700000, hourlyRate: 43000, status: 'En espera',
    parts: [
      { id: 's1', name: 'Panel solar 6 W', category: 'Energía', provider: 'Solaris', qtyPerUnit: 1, overage: 4, unitCost: 72000, promisedDate: '2026-09-22', progress: 18, status: 'Ordenado', weight: 28, leadDays: 31 },
      { id: 's2', name: 'Batería LiFePO4', category: 'Energía', provider: 'Voltio', qtyPerUnit: 1, overage: 4, unitCost: 56000, promisedDate: '2026-09-16', progress: 25, status: 'Ordenado', weight: 24, leadDays: 25 },
      { id: 's3', name: 'Carcasa IP67', category: 'Mecánica', provider: 'Moldes Uno', qtyPerUnit: 1, overage: 6, unitCost: 39000, promisedDate: '2026-09-28', progress: 12, status: 'Diseño aprobado', weight: 24, leadDays: 37 },
      { id: 's4', name: 'Óptica ámbar', category: 'Óptica', provider: 'CristalTec', qtyPerUnit: 1, overage: 3, unitCost: 14800, promisedDate: '2026-09-05', progress: 38, status: 'En fabricación', weight: 14, leadDays: 14 },
      { id: 's5', name: 'Tornillería y sellos', category: 'Fijación', provider: 'FixPro', qtyPerUnit: 1, overage: 8, unitCost: 6800, promisedDate: '2026-09-01', progress: 60, status: 'En tránsito', weight: 10, leadDays: 10 },
    ],
    workSteps: [
      { id: 'sw1', name: 'Validación energética', owner: 'I+D', weight: 25, progress: 32, plannedHours: 120, actualHours: 46 },
      { id: 'sw2', name: 'Ensamble electrónico', owner: 'Electrónica', weight: 25, progress: 0, plannedHours: 150, actualHours: 0 },
      { id: 'sw3', name: 'Ensamble final', owner: 'Producción', weight: 30, progress: 0, plannedHours: 240, actualHours: 0 },
      { id: 'sw4', name: 'Prueba exterior', owner: 'Calidad', weight: 20, progress: 0, plannedHours: 96, actualHours: 0 },
    ],
  },
];

const navItems: { id: View; label: string; icon: string }[] = [
  { id: 'resumen', label: 'Resumen', icon: '⌂' }, { id: 'prototipos', label: 'Prototipos', icon: '◇' },
  { id: 'trazabilidad', label: 'Trazabilidad', icon: '▦' }, { id: 'compras', label: 'Compras', icon: '↗' },
  { id: 'manufactura', label: 'Manufactura', icon: '⚙' }, { id: 'costos', label: 'Costos & datos', icon: '⌁' },
];

const viewCopy: Record<View, { eyebrow: string; title: string; subtitle: string }> = {
  resumen: { eyebrow: 'CENTRO DE CONTROL', title: 'Radar de producción', subtitle: 'Controla tiempos, entregas y costos de todos tus prototipos.' },
  prototipos: { eyebrow: 'PORTAFOLIO', title: 'Prototipos activos', subtitle: 'Cada producto con sus tiempos, presupuesto y avance independiente.' },
  trazabilidad: { eyebrow: 'INGENIERÍA & ABASTECIMIENTO', title: 'Partes y materiales', subtitle: 'De la lista de materiales a la recepción de cada componente.' },
  compras: { eyebrow: 'ABASTECIMIENTO', title: 'Control de compras', subtitle: 'Cantidades, proveedores, fechas prometidas y recepción.' },
  manufactura: { eyebrow: 'PISO DE PRODUCCIÓN', title: 'Avance de manufactura', subtitle: 'Control ponderado del trabajo y consumo real de horas.' },
  costos: { eyebrow: 'INTELIGENCIA OPERATIVA', title: 'Costos y desempeño', subtitle: 'Compara presupuesto, materiales, hora-hombre y desviaciones.' },
};

const qtyToOrder = (part: Part, quantity: number) => Math.ceil(part.qtyPerUnit * quantity * (1 + part.overage / 100));
const partCost = (part: Part, quantity: number) => qtyToOrder(part, quantity) * part.unitCost;
const weightedProgress = (rows: { progress: number; weight: number }[]) => { const weight = rows.reduce((sum, row) => sum + row.weight, 0); return weight ? Math.round(rows.reduce((sum, row) => sum + row.progress * row.weight, 0) / weight) : 0; };
const materialsCost = (product: Product) => product.parts.reduce((sum, part) => sum + partCost(part, product.quantity), 0);
const laborCost = (product: Product) => product.workSteps.reduce((sum, step) => sum + step.actualHours, 0) * product.hourlyRate;
const plannedHours = (product: Product) => product.workSteps.reduce((sum, step) => sum + step.plannedHours, 0);
const actualHours = (product: Product) => product.workSteps.reduce((sum, step) => sum + step.actualHours, 0);
const productProgress = (product: Product) => Math.round(weightedProgress(product.parts) * .46 + weightedProgress(product.workSteps) * .54);
const daysFromToday = (date: string) => Math.ceil((new Date(`${date}T12:00:00`).getTime() - today.getTime()) / 86400000);
const money = (value: number, compact = true) => compact ? value >= 1000000 ? `$${(value / 1000000).toFixed(1).replace('.', ',')} M` : `$${Math.round(value / 1000)} mil` : new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 }).format(value);
const shortDate = (date: string) => new Intl.DateTimeFormat('es-CO', { day: '2-digit', month: 'short' }).format(new Date(`${date}T12:00:00`)).replace('.', '');
const getStatus = (progress: number): PartStatus => progress >= 100 ? 'Recibido' : progress >= 75 ? 'En tránsito' : progress >= 25 ? 'En fabricación' : 'Ordenado';

export default function Home() {
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [activeProductId, setActiveProductId] = useState('atlas');
  const [view, setView] = useState<View>('resumen');
  const [search, setSearch] = useState('');
  const [partFilter, setPartFilter] = useState('Todos');
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);
  const [showNewProduct, setShowNewProduct] = useState(false);
  const [showNewPart, setShowNewPart] = useState(false);
  const [showHours, setShowHours] = useState(false);
  const [toast, setToast] = useState('');
  const [authReady, setAuthReady] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  useEffect(() => { setIsAuthenticated(localStorage.getItem('nexo-demo-auth') === 'active' || sessionStorage.getItem('nexo-demo-auth') === 'active'); setAuthReady(true); }, []);
  useEffect(() => { const saved = localStorage.getItem('nexo-erp-products'); if (saved) { try { setProducts(JSON.parse(saved)); } catch { /* conserva los datos de muestra */ } } }, []);
  useEffect(() => { localStorage.setItem('nexo-erp-products', JSON.stringify(products)); }, [products]);
  useEffect(() => { if (!toast) return; const timer = window.setTimeout(() => setToast(''), 2600); return () => window.clearTimeout(timer); }, [toast]);

  const activeProduct = products.find((product) => product.id === activeProductId) ?? products[0];
  const selectedPart = activeProduct.parts.find((part) => part.id === selectedPartId) ?? null;
  const procurementProgress = weightedProgress(activeProduct.parts);
  const manufacturingProgress = weightedProgress(activeProduct.workSteps);
  const progress = productProgress(activeProduct);
  const received = activeProduct.parts.filter((part) => part.status === 'Recibido').length;
  const currentCost = materialsCost(activeProduct) + laborCost(activeProduct);
  const budgetUsed = Math.round(currentCost / activeProduct.budget * 100);
  const deadlineDays = daysFromToday(activeProduct.targetDate);
  const term = search.trim().toLocaleLowerCase('es');
  const filteredParts = useMemo(() => activeProduct.parts.filter((part) => { const matchesSearch = !term || `${part.name} ${part.provider} ${part.category}`.toLocaleLowerCase('es').includes(term); const late = daysFromToday(part.promisedDate) < 0 && part.status !== 'Recibido'; const matchesFilter = partFilter === 'Todos' || part.status === partFilter || (partFilter === 'Con retraso' && late); return matchesSearch && matchesFilter; }), [activeProduct, partFilter, term]);

  const saveProducts = (next: Product[]) => setProducts(next);
  const updatePart = (partId: string, patch: Partial<Part>) => saveProducts(products.map((product) => product.id === activeProduct.id ? { ...product, parts: product.parts.map((part) => part.id === partId ? { ...part, ...patch } : part) } : product));
  const updateStep = (stepId: string, patch: Partial<WorkStep>) => saveProducts(products.map((product) => product.id === activeProduct.id ? { ...product, workSteps: product.workSteps.map((step) => step.id === stepId ? { ...step, ...patch } : step) } : product));

  const handleAddProduct = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); const data = new FormData(event.currentTarget); const id = `product-${Date.now()}`;
    const product: Product = { id, code: `PR-${String(24 + products.length + 1).padStart(3, '0')}`, name: String(data.get('name')), quantity: Number(data.get('quantity')), startDate: String(data.get('startDate')), targetDate: String(data.get('targetDate')), budget: Number(data.get('budget')), hourlyRate: Number(data.get('hourlyRate')), status: 'En curso', parts: [], workSteps: [
      { id: `${id}-w1`, name: 'Preparación e inspección', owner: 'Calidad', weight: 20, progress: 0, plannedHours: 0, actualHours: 0 },
      { id: `${id}-w2`, name: 'Ensamble principal', owner: 'Producción', weight: 50, progress: 0, plannedHours: 0, actualHours: 0 },
      { id: `${id}-w3`, name: 'Pruebas y liberación', owner: 'I+D', weight: 30, progress: 0, plannedHours: 0, actualHours: 0 },
    ] };
    saveProducts([...products, product]); setActiveProductId(id); setShowNewProduct(false); setView('trazabilidad'); setToast('Prototipo creado. Ahora agrega su lista de materiales.');
  };
  const handleAddPart = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); const data = new FormData(event.currentTarget); const part: Part = { id: `part-${Date.now()}`, name: String(data.get('name')), category: String(data.get('category')), provider: String(data.get('provider')), qtyPerUnit: Number(data.get('qtyPerUnit')), overage: Number(data.get('overage')), unitCost: Number(data.get('unitCost')), promisedDate: String(data.get('promisedDate')), progress: 0, status: 'Ordenado', weight: Number(data.get('weight')), leadDays: Number(data.get('leadDays')) };
    saveProducts(products.map((product) => product.id === activeProduct.id ? { ...product, parts: [...product.parts, part] } : product)); setShowNewPart(false); setToast(`${part.name} agregado a la lista de materiales.`);
  };
  const handleAddHours = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const data = new FormData(event.currentTarget); const stepId = String(data.get('stepId')); const hours = Number(data.get('hours')); const step = activeProduct.workSteps.find((item) => item.id === stepId); if (step) updateStep(stepId, { actualHours: step.actualHours + hours }); setShowHours(false); setToast(`${hours} horas registradas correctamente.`); };
  const exportCsv = () => { const rows = [['Parte', 'Categoría', 'Proveedor', 'Cantidad por unidad', 'Extra %', 'Cantidad a comprar', 'Costo total', 'Entrega', 'Avance', 'Estado'], ...activeProduct.parts.map((part) => [part.name, part.category, part.provider, part.qtyPerUnit, part.overage, qtyToOrder(part, activeProduct.quantity), partCost(part, activeProduct.quantity), part.promisedDate, part.progress, part.status])]; const csv = rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(',')).join('\n'); const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' })); link.download = `${activeProduct.code}-materiales.csv`; link.click(); URL.revokeObjectURL(link.href); setToast('Reporte CSV descargado.'); };
  const changeView = (next: View) => { setView(next); setPartFilter('Todos'); setSelectedPartId(null); };
  const handleLogin = (remember: boolean) => { const storage = remember ? localStorage : sessionStorage; storage.setItem('nexo-demo-auth', 'active'); setIsAuthenticated(true); };
  const handleLogout = () => { localStorage.removeItem('nexo-demo-auth'); sessionStorage.removeItem('nexo-demo-auth'); setIsAuthenticated(false); setView('resumen'); };

  if (!authReady) return <div className="auth-loading"><span className="auth-logo">N</span><i /></div>;
  if (!isAuthenticated) return <DemoLogin onSuccess={handleLogin} />;

  return <main className="app-shell">
    <aside className="sidebar">
      <div className="brand"><span className="brand-mark">N</span><span>NEXO</span><small>ERP</small></div>
      <div className="workspace-label">OPERACIONES</div><nav className="nav-list" aria-label="Navegación principal">{navItems.slice(0, 5).map((item) => <button key={item.id} className={`nav-item ${view === item.id ? 'active' : ''}`} onClick={() => changeView(item.id)}><span>{item.icon}</span>{item.label}</button>)}</nav>
      <div className="workspace-label second">INTELIGENCIA</div><nav className="nav-list">{navItems.slice(5).map((item) => <button key={item.id} className={`nav-item ${view === item.id ? 'active' : ''}`} onClick={() => changeView(item.id)}><span>{item.icon}</span>{item.label}</button>)}</nav>
      <div className="sidebar-card"><div className="tiny-label">CAPACIDAD DEL MES</div><div className="capacity"><strong>76%</strong><span>304 / 400 h</span></div><div className="bar"><span style={{ width: '76%' }} /></div></div>
    </aside>
    <section className="content">
      <header className="topbar"><button className="mobile-brand" onClick={() => changeView('resumen')}><span>N</span>NEXO</button><label className="search"><span>⌕</span><input value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Buscar" placeholder="Buscar productos, partes o proveedores…" /></label><div className="product-switcher"><span>PROTOTIPO</span><select value={activeProduct.id} onChange={(event) => { setActiveProductId(event.target.value); setSelectedPartId(null); }} aria-label="Prototipo activo">{products.map((product) => <option value={product.id} key={product.id}>{product.code} · {product.name}</option>)}</select></div><div className="top-actions"><button className="icon-button" aria-label="Notificaciones"><i /></button><div className="avatar">SR</div><div className="user"><strong>Stiven R.</strong><span>Administrador</span></div><button className="logout-button" onClick={handleLogout} aria-label="Cerrar sesión" title="Cerrar sesión">↪</button></div></header>
      <nav className="mobile-nav" aria-label="Navegación móvil">{navItems.slice(0, 4).map((item) => <button key={item.id} className={view === item.id ? 'active' : ''} onClick={() => changeView(item.id)}><span>{item.icon}</span>{item.label}</button>)}</nav>
      <div className="page"><div className="eyebrow">{viewCopy[view].eyebrow}</div><div className="title-row"><div><h1>{viewCopy[view].title}</h1><p>{viewCopy[view].subtitle}</p></div><div className="page-actions">
        {(view === 'trazabilidad' || view === 'compras') && <button className="secondary-button" onClick={exportCsv}>↓ Exportar</button>}
        {view === 'manufactura' && <button className="primary-button" onClick={() => setShowHours(true)}><span>＋</span> Registrar horas</button>}
        {(view === 'prototipos' || view === 'resumen') && <button className="primary-button" onClick={() => setShowNewProduct(true)}><span>＋</span> Nuevo prototipo</button>}
        {(view === 'trazabilidad' || view === 'compras') && <button className="primary-button" onClick={() => setShowNewPart(true)}><span>＋</span> Agregar parte</button>}
      </div></div>

      {view === 'resumen' && <><ProductFocus product={activeProduct} progress={progress} /><section className="metrics-grid"><Metric label="Avance general" value={`${progress}%`} note={`${procurementProgress}% abastecimiento · ${manufacturingProgress}% manufactura`} tone="orange" /><Metric label="Partes recibidas" value={`${received} / ${activeProduct.parts.length}`} note={`${activeProduct.parts.filter((part) => part.status === 'En tránsito').length} en tránsito`} /><Metric label="Costo actual" value={money(currentCost)} note={`${budgetUsed}% del presupuesto`} tone={budgetUsed > 90 ? 'red' : ''} /><Metric label="Días disponibles" value={`${deadlineDays} días`} note={`Entrega ${shortDate(activeProduct.targetDate)}`} tone={deadlineDays < 25 ? 'red' : 'green'} /></section>
        <section className="overview-grid"><article className="panel pulse-panel"><div className="section-head"><div><h3>Pulso del proyecto</h3><p>Avance ponderado por frente de trabajo</p></div><span className="health-dot">● Salud estable</span></div><div className="pulse-body"><PulseRow label="Ingeniería y compras" value={procurementProgress} detail={`${activeProduct.parts.length} componentes`} /><PulseRow label="Manufactura" value={manufacturingProgress} detail={`${actualHours(activeProduct)} h consumidas`} /><PulseRow label="Presupuesto" value={Math.min(budgetUsed, 100)} detail={`${money(currentCost)} de ${money(activeProduct.budget)}`} neutral /></div></article>
        <article className="panel delivery-panel"><div className="section-head"><div><h3>Próximas entregas</h3><p>Compromisos con proveedores</p></div><button onClick={() => changeView('compras')}>Ver compras →</button></div><div className="delivery-list">{activeProduct.parts.filter((part) => part.status !== 'Recibido').sort((a, b) => a.promisedDate.localeCompare(b.promisedDate)).slice(0, 3).map((part) => <DeliveryItem key={part.id} part={part} onClick={() => { setView('trazabilidad'); setSelectedPartId(part.id); }} />)}</div></article></section>
        <PartsTable title="Partes críticas" subtitle="Seguimiento de los próximos compromisos de entrega" product={activeProduct} parts={filteredParts.slice(0, 5)} onSelect={setSelectedPartId} onViewAll={() => changeView('trazabilidad')} compact /></>}

      {view === 'prototipos' && <PrototypePortfolio products={products.filter((product) => !term || `${product.name} ${product.code}`.toLocaleLowerCase('es').includes(term))} activeId={activeProduct.id} onOpen={(id) => { setActiveProductId(id); changeView('resumen'); }} />}

      {view === 'trazabilidad' && <><section className="formula-banner"><div className="formula-icon">×</div><div><strong>Cálculo automático de necesidades</strong><p>Cantidad a comprar = unidades del prototipo × cantidad por unidad + porcentaje extra.</p></div><div className="formula-example"><span>LOTE ACTUAL</span><strong>{activeProduct.quantity} unidades</strong></div></section><FilterBar value={partFilter} onChange={setPartFilter} counts={{ all: activeProduct.parts.length, late: activeProduct.parts.filter((part) => daysFromToday(part.promisedDate) < 0 && part.status !== 'Recibido').length }} /><PartsTable title={`Lista de materiales · ${activeProduct.code}`} subtitle={`${activeProduct.parts.length} referencias · ${money(materialsCost(activeProduct))} comprometidos`} product={activeProduct} parts={filteredParts} onSelect={setSelectedPartId} /></>}

      {view === 'compras' && <><section className="metrics-grid three"><Metric label="Compras comprometidas" value={money(materialsCost(activeProduct))} note={`${activeProduct.parts.length} órdenes / referencias`} tone="orange" /><Metric label="Por recibir" value={`${activeProduct.parts.length - received}`} note={`${activeProduct.parts.filter((part) => daysFromToday(part.promisedDate) < 0 && part.status !== 'Recibido').length} con retraso`} tone={activeProduct.parts.some((part) => daysFromToday(part.promisedDate) < 0 && part.status !== 'Recibido') ? 'red' : ''} /><Metric label="Proveedores" value={`${new Set(activeProduct.parts.map((part) => part.provider)).size}`} note="Activos en este prototipo" tone="green" /></section><div className="supplier-strip"><span>FLUJO DE COMPRAS</span><b>Diseño aprobado</b><i>→</i><b>Orden emitida</b><i>→</i><b>Fabricación</b><i>→</i><b>Tránsito</b><i>→</i><b>Recepción</b></div><FilterBar value={partFilter} onChange={setPartFilter} counts={{ all: activeProduct.parts.length, late: activeProduct.parts.filter((part) => daysFromToday(part.promisedDate) < 0 && part.status !== 'Recibido').length }} /><PurchaseTable product={activeProduct} parts={filteredParts} onSelect={setSelectedPartId} /></>}

      {view === 'manufactura' && <><section className="manufacture-hero"><div><span>AVANCE PONDERADO</span><strong>{manufacturingProgress}%</strong><p>Cada operación aporta un porcentaje definido al producto terminado.</p></div><div className="gauge" style={{ '--progress': `${manufacturingProgress * 3.6}deg` } as React.CSSProperties}><span>{manufacturingProgress}<small>%</small></span></div><div className="hours-summary"><span>HORAS PLAN / REAL</span><strong>{plannedHours(activeProduct)} h <i>/</i> {actualHours(activeProduct)} h</strong><p>{Math.round(actualHours(activeProduct) / Math.max(plannedHours(activeProduct), 1) * 100)}% de las horas planeadas consumidas</p></div></section><section className="panel work-panel"><div className="section-head"><div><h3>Ruta de manufactura</h3><p>Actualiza el porcentaje al recibir reportes del equipo</p></div><span className="weight-note">Σ ponderación: {activeProduct.workSteps.reduce((sum, step) => sum + step.weight, 0)}%</span></div><div className="work-list">{activeProduct.workSteps.map((step, index) => <div className="work-row" key={step.id}><div className="work-number">{String(index + 1).padStart(2, '0')}</div><div className="work-info"><strong>{step.name}</strong><span>{step.owner} · Peso {step.weight}%</span></div><div className="work-hours"><span>HORAS</span><strong>{step.actualHours} / {step.plannedHours}</strong></div><div className="work-control"><div><span>Avance</span><strong>{step.progress}%</strong></div><input type="range" min="0" max="100" step="5" value={step.progress} aria-label={`Avance de ${step.name}`} onChange={(event) => updateStep(step.id, { progress: Number(event.target.value) })} /></div><span className={`work-state ${step.progress === 100 ? 'done' : ''}`}>{step.progress === 100 ? 'Completo' : step.progress > 0 ? 'En proceso' : 'Pendiente'}</span></div>)}</div></section></>}
      {view === 'costos' && <CostsView products={products} activeProduct={activeProduct} />}
      </div>
    </section>
    {selectedPart && <PartDrawer part={selectedPart} product={activeProduct} onClose={() => setSelectedPartId(null)} onUpdate={(patch) => { updatePart(selectedPart.id, patch); setToast('Avance y estado actualizados.'); }} />}
    {showNewProduct && <NewProductModal onClose={() => setShowNewProduct(false)} onSubmit={handleAddProduct} />}{showNewPart && <NewPartModal product={activeProduct} onClose={() => setShowNewPart(false)} onSubmit={handleAddPart} />}{showHours && <HoursModal product={activeProduct} onClose={() => setShowHours(false)} onSubmit={handleAddHours} />}
    {toast && <div className="toast" role="status"><span>✓</span>{toast}</div>}
  </main>;
}

function DemoLogin({ onSuccess }: { onSuccess: (remember: boolean) => void }) {
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const user = String(data.get('user')).trim();
    const password = String(data.get('password'));
    if (user === 'admin' && password === 'Nexo2026!') { onSuccess(data.get('remember') === 'on'); return; }
    setError('El usuario o la contraseña no son correctos.');
  };
  return <main className="login-page">
    <section className="login-story">
      <div className="login-brand"><span>N</span><strong>NEXO</strong><small>ERP</small></div>
      <div className="story-copy"><span className="story-eyebrow">OPERACIONES CONECTADAS</span><h1>Del diseño a la entrega,<br /><em>todo bajo control.</em></h1><p>Gestiona prototipos, proveedores, manufactura y costos desde un único centro de operaciones.</p><div className="story-points"><span><i>01</i>Trazabilidad de cada componente</span><span><i>02</i>Costos y horas en tiempo real</span><span><i>03</i>Decisiones basadas en datos</span></div></div>
      <div className="story-footer"><span>● Sistema operativo</span><small>Entorno de demostración · v1.0</small></div>
      <div className="tech-grid" aria-hidden="true"><i /><i /><i /><i /></div>
    </section>
    <section className="login-access">
      <div className="demo-badge"><i /> ENTORNO DE PRUEBA</div>
      <form className="login-card" onSubmit={handleSubmit}>
        <div className="login-heading"><span>ACCESO SEGURO</span><h2>Bienvenido de nuevo</h2><p>Ingresa tus credenciales para acceder al centro de control.</p></div>
        <label><span>USUARIO</span><div className="login-field"><i>◎</i><input name="user" required autoComplete="username" placeholder="Ingresa tu usuario" onChange={() => setError('')} autoFocus /></div></label>
        <label><span>CONTRASEÑA</span><div className="login-field"><i>◇</i><input name="password" required type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Ingresa tu contraseña" onChange={() => setError('')} /><button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}>{showPassword ? 'Ocultar' : 'Ver'}</button></div></label>
        {error && <div className="login-error" role="alert"><span>!</span>{error}</div>}
        <label className="remember-row"><input name="remember" type="checkbox" /><span>Recordarme en este navegador</span><small>Acceso de prueba</small></label>
        <button className="login-submit" type="submit">Ingresar a NEXO <span>→</span></button>
        <p className="login-note"><i>i</i> Esta pantalla es una demostración y no debe usarse todavía para información confidencial.</p>
      </form>
      <footer className="access-footer">© 2026 NEXO ERP <span>·</span> Control de prototipos</footer>
    </section>
  </main>;
}

function Metric({ label, value, note, tone = '' }: { label: string; value: string; note: string; tone?: string }) { return <article className={`metric ${tone}`}><span>{label}</span><strong>{value}</strong><small>{note}</small></article>; }
function ProductFocus({ product, progress }: { product: Product; progress: number }) { return <section className="focus-card"><div className="focus-head"><div className="product-id"><div className="product-icon">{product.name.split(' ').slice(0, 2).map((word) => word[0]).join('')}</div><div><div className="focus-kicker">PROTOTIPO ACTIVO · {product.code}</div><h2>{product.name}</h2></div></div><div className="focus-actions"><span className={`status-pill ${product.status === 'En riesgo' ? 'risk' : ''}`}>● {product.status}</span></div></div><div className="focus-grid"><div><span className="data-label">UNIDADES</span><strong>{product.quantity}</strong></div><div><span className="data-label">INICIO</span><strong>{shortDate(product.startDate)} 2026</strong></div><div><span className="data-label">FECHA OBJETIVO</span><strong>{shortDate(product.targetDate)} 2026</strong></div><div className="progress-block"><div className="progress-title"><span>Avance del prototipo</span><strong>{progress}%</strong></div><div className="main-progress"><span style={{ width: `${progress}%` }} /></div></div></div></section>; }
function PulseRow({ label, value, detail, neutral = false }: { label: string; value: number; detail: string; neutral?: boolean }) { return <div className="pulse-row"><div><strong>{label}</strong><span>{detail}</span></div><div className="pulse-progress"><i><b className={neutral ? 'neutral' : ''} style={{ width: `${Math.min(value, 100)}%` }} /></i><strong>{value}%</strong></div></div>; }
function DeliveryItem({ part, onClick }: { part: Part; onClick: () => void }) { const days = daysFromToday(part.promisedDate); return <button className="delivery-item" onClick={onClick}><span className={`date-box ${days < 0 ? 'late' : ''}`}><strong>{shortDate(part.promisedDate).split(' ')[0]}</strong><small>{shortDate(part.promisedDate).split(' ')[1]}</small></span><span><strong>{part.name}</strong><small>{part.provider}</small></span><em>{days < 0 ? `${Math.abs(days)} d tarde` : days === 0 ? 'Hoy' : `en ${days} d`}</em></button>; }
function FilterBar({ value, onChange, counts }: { value: string; onChange: (value: string) => void; counts: { all: number; late: number } }) { const filters = ['Todos', 'Ordenado', 'En fabricación', 'En tránsito', 'Recibido', 'Con retraso']; return <div className="filter-bar"><div>{filters.map((filter) => <button key={filter} onClick={() => onChange(filter)} className={value === filter ? 'active' : ''}>{filter}{filter === 'Todos' ? <span>{counts.all}</span> : filter === 'Con retraso' && counts.late ? <span className="alert-count">{counts.late}</span> : null}</button>)}</div><small>Selecciona una fila para actualizar su avance</small></div>; }

function PartsTable({ title, subtitle, product, parts, onSelect, onViewAll, compact = false }: { title: string; subtitle: string; product: Product; parts: Part[]; onSelect: (id: string) => void; onViewAll?: () => void; compact?: boolean }) {
  return <section className="parts-card"><div className="section-head"><div><h3>{title}</h3><p>{subtitle}</p></div>{onViewAll && <button onClick={onViewAll}>Ver todas <span>→</span></button>}</div><div className={`parts-table ${compact ? 'compact' : ''}`}><div className="table-row table-header"><span>PARTE / MATERIAL</span><span>PROVEEDOR</span>{!compact && <><span>BASE</span><span>EXTRA</span><span>A COMPRAR</span></>}<span>ENTREGA</span><span>AVANCE</span><span>ESTADO</span></div>{parts.length ? parts.map((part) => { const late = daysFromToday(part.promisedDate) < 0 && part.status !== 'Recibido'; return <button className="table-row" key={part.id} onClick={() => onSelect(part.id)}><span className="part-name"><i />{part.name}<small>{part.category}</small></span><span>{part.provider}</span>{!compact && <><span>{part.qtyPerUnit * product.quantity}</span><span>+{part.overage}%</span><span className="qty-cell">{qtyToOrder(part, product.quantity)} <small>uds.</small></span></>}<span className={late ? 'late-text' : ''}>{shortDate(part.promisedDate)}{late && <small>{Math.abs(daysFromToday(part.promisedDate))} d tarde</small>}</span><span className="row-progress"><b><i style={{ width: `${part.progress}%` }} /></b>{part.progress}%</span><span><em className={`status-tag status-${part.status.toLowerCase().replaceAll(' ', '-')}`}>{part.status}</em></span></button>; }) : <div className="empty-state"><span>◇</span><strong>No hay partes en esta vista</strong><p>Ajusta los filtros o agrega el primer componente.</p></div>}</div></section>;
}
function PurchaseTable({ product, parts, onSelect }: { product: Product; parts: Part[]; onSelect: (id: string) => void }) { return <section className="parts-card purchase-card"><div className="table-row purchase-header"><span>ORDEN / COMPONENTE</span><span>PROVEEDOR</span><span>CANTIDAD</span><span>VALOR</span><span>LEAD TIME</span><span>PROMESA</span><span>ESTADO</span></div>{parts.map((part, index) => <button className="table-row purchase-row" key={part.id} onClick={() => onSelect(part.id)}><span className="order-cell"><small>OC-{activeOrder(product.code, index)}</small><strong>{part.name}</strong></span><span>{part.provider}</span><span className="qty-cell">{qtyToOrder(part, product.quantity)} uds.</span><span>{money(partCost(part, product.quantity))}</span><span>{part.leadDays} días</span><span className={daysFromToday(part.promisedDate) < 0 && part.status !== 'Recibido' ? 'late-text' : ''}>{shortDate(part.promisedDate)}</span><span><em className={`status-tag status-${part.status.toLowerCase().replaceAll(' ', '-')}`}>{part.status}</em></span></button>)}</section>; }
function activeOrder(code: string, index: number) { return `${code.replace('PR-', '')}-${String(index + 1).padStart(2, '0')}`; }

function PrototypePortfolio({ products, activeId, onOpen }: { products: Product[]; activeId: string; onOpen: (id: string) => void }) { const totalBudget = products.reduce((sum, product) => sum + product.budget, 0); return <><section className="portfolio-summary"><div><span>PROYECTOS ACTIVOS</span><strong>{products.length}</strong></div><div><span>PRESUPUESTO TOTAL</span><strong>{money(totalBudget)}</strong></div><div><span>UNIDADES EN PLAN</span><strong>{products.reduce((sum, product) => sum + product.quantity, 0)}</strong></div><div><span>HORAS REGISTRADAS</span><strong>{products.reduce((sum, product) => sum + actualHours(product), 0)} h</strong></div></section><section className="prototype-grid">{products.map((product) => { const cost = materialsCost(product) + laborCost(product); const productPct = productProgress(product); return <article className={`prototype-card ${product.id === activeId ? 'selected' : ''}`} key={product.id}><div className="prototype-top"><div className="prototype-code">{product.name.split(' ').map((word) => word[0]).slice(0, 2).join('')}</div><span className={`portfolio-status ${product.status === 'En riesgo' ? 'risk' : ''}`}>● {product.status}</span></div><small>{product.code}</small><h2>{product.name}</h2><p>{product.quantity} unidades · entrega {shortDate(product.targetDate)}</p><div className="prototype-progress"><span><b>Avance total</b><strong>{productPct}%</strong></span><i><b style={{ width: `${productPct}%` }} /></i></div><div className="prototype-data"><div><span>COSTO / PRESUPUESTO</span><strong>{money(cost)} <i>/ {money(product.budget)}</i></strong></div><div><span>PARTES RECIBIDAS</span><strong>{product.parts.filter((part) => part.status === 'Recibido').length} / {product.parts.length}</strong></div></div><button onClick={() => onOpen(product.id)}>Abrir prototipo <span>→</span></button></article>; })}</section></>; }

function CostsView({ products, activeProduct }: { products: Product[]; activeProduct: Product }) { const material = materialsCost(activeProduct); const labor = laborCost(activeProduct); const total = material + labor; const variance = activeProduct.budget - total; return <><section className="cost-hero"><div><span>COSTO REAL A LA FECHA</span><strong>{money(total, false)}</strong><p className={variance < 0 ? 'negative' : ''}>{variance >= 0 ? `${money(variance)} disponibles` : `${money(Math.abs(variance))} sobre presupuesto`}</p></div><div className="budget-ring" style={{ '--progress': `${Math.min(total / activeProduct.budget * 360, 360)}deg` } as React.CSSProperties}><span><strong>{Math.round(total / activeProduct.budget * 100)}%</strong><small>ejecutado</small></span></div><div className="cost-breakdown"><div><i className="orange" /><span>Materiales<strong>{money(material)}</strong></span><em>{Math.round(material / Math.max(total, 1) * 100)}%</em></div><div><i /><span>Hora-hombre<strong>{money(labor)}</strong></span><em>{Math.round(labor / Math.max(total, 1) * 100)}%</em></div></div></section><section className="cost-grid"><article className="panel comparison-panel"><div className="section-head"><div><h3>Comparativo por prototipo</h3><p>Presupuesto versus costo comprometido</p></div><span className="chart-legend"><i /> Costo <i /> Presupuesto</span></div><div className="bar-chart">{products.map((product) => { const cost = materialsCost(product) + laborCost(product); const max = Math.max(...products.map((item) => item.budget)); return <div className="chart-row" key={product.id}><span>{product.code}</span><div><i style={{ width: `${cost / max * 100}%` }} /><b style={{ width: `${product.budget / max * 100}%` }} /></div><strong>{money(cost)}</strong></div>; })}</div></article><article className="panel kpi-panel"><div className="section-head"><div><h3>Productividad</h3><p>Indicadores del prototipo activo</p></div></div><div className="kpi-list"><div><span>Costo por unidad</span><strong>{money(total / activeProduct.quantity, false)}</strong></div><div><span>Horas por unidad</span><strong>{(actualHours(activeProduct) / activeProduct.quantity).toFixed(1)} h</strong></div><div><span>Valor hora-hombre</span><strong>{money(activeProduct.hourlyRate, false)}</strong></div><div><span>Avance por hora invertida</span><strong>{(productProgress(activeProduct) / Math.max(actualHours(activeProduct), 1)).toFixed(2)} pts</strong></div></div></article></section><section className="panel cost-table-panel"><div className="section-head"><div><h3>Análisis consolidado</h3><p>Datos comparables para decisiones de producción</p></div></div><div className="cost-table"><div className="cost-row header"><span>PROTOTIPO</span><span>UNIDADES</span><span>MATERIALES</span><span>MANO DE OBRA</span><span>COSTO TOTAL</span><span>COSTO / UNIDAD</span><span>DESVIACIÓN</span></div>{products.map((product) => { const cost = materialsCost(product) + laborCost(product); const deviation = (cost / product.budget - 1) * 100; return <div className="cost-row" key={product.id}><span><strong>{product.name}</strong><small>{product.code}</small></span><span>{product.quantity}</span><span>{money(materialsCost(product))}</span><span>{money(laborCost(product))}</span><span><strong>{money(cost)}</strong></span><span>{money(cost / product.quantity, false)}</span><span className={deviation > 0 ? 'negative' : 'positive'}>{deviation > 0 ? '+' : ''}{deviation.toFixed(1)}%</span></div>; })}</div></section></>; }

function PartDrawer({ part, product, onClose, onUpdate }: { part: Part; product: Product; onClose: () => void; onUpdate: (patch: Partial<Part>) => void }) { const [progress, setProgress] = useState(part.progress); const [date, setDate] = useState(part.promisedDate); const save = () => { onUpdate({ progress, promisedDate: date, status: getStatus(progress) }); if (progress === 100) onClose(); }; return <div className="drawer-backdrop" onMouseDown={onClose}><aside className="part-drawer" onMouseDown={(event) => event.stopPropagation()}><div className="drawer-head"><div><span>DETALLE DE COMPONENTE</span><h2>{part.name}</h2><p>{part.category} · {product.code}</p></div><button onClick={onClose} aria-label="Cerrar">×</button></div><div className="drawer-status"><span className={`status-tag status-${getStatus(progress).toLowerCase().replaceAll(' ', '-')}`}>{getStatus(progress)}</span><strong>{progress}%</strong></div><div className="drawer-progress"><input type="range" min="0" max="100" step="5" value={progress} onChange={(event) => setProgress(Number(event.target.value))} aria-label="Avance de la parte" /><div><span>0%</span><span>25%</span><span>50%</span><span>75%</span><span>100%</span></div></div><section className="drawer-section"><h3>Cantidades calculadas</h3><div className="calculation"><div><span>POR UNIDAD</span><strong>{part.qtyPerUnit}</strong></div><i>×</i><div><span>LOTE</span><strong>{product.quantity}</strong></div><i>+</i><div><span>EXTRA</span><strong>{part.overage}%</strong></div><i>=</i><div className="result"><span>A COMPRAR</span><strong>{qtyToOrder(part, product.quantity)}</strong></div></div></section><section className="drawer-section detail-grid"><div><span>PROVEEDOR</span><strong>{part.provider}</strong></div><div><span>LEAD TIME</span><strong>{part.leadDays} días</strong></div><div><span>COSTO UNITARIO</span><strong>{money(part.unitCost, false)}</strong></div><div><span>COSTO TOTAL</span><strong>{money(partCost(part, product.quantity), false)}</strong></div></section><label className="date-field"><span>FECHA PROMETIDA</span><input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label><div className="drawer-timeline"><h3>Ruta del componente</h3>{['Diseño aprobado', 'Ordenado', 'En fabricación', 'En tránsito', 'Recibido'].map((status, index) => { const current = ['Diseño aprobado', 'Ordenado', 'En fabricación', 'En tránsito', 'Recibido'].indexOf(getStatus(progress)); return <div className={index <= current ? 'complete' : ''} key={status}><i>{index < current ? '✓' : index + 1}</i><span><strong>{status}</strong><small>{index <= current ? 'Etapa registrada' : 'Pendiente'}</small></span></div>; })}</div><div className="drawer-actions"><button onClick={onClose}>Cancelar</button><button className="primary-button" onClick={save}>Guardar actualización</button></div></aside></div>; }

function ModalFrame({ title, subtitle, onClose, children }: { title: string; subtitle: string; onClose: () => void; children: React.ReactNode }) { return <div className="modal-backdrop" onMouseDown={onClose}><section className="modal" onMouseDown={(event) => event.stopPropagation()}><div className="modal-head"><div><span>NEXO ERP</span><h2>{title}</h2><p>{subtitle}</p></div><button onClick={onClose} aria-label="Cerrar">×</button></div>{children}</section></div>; }
function NewProductModal({ onClose, onSubmit }: { onClose: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) { return <ModalFrame title="Nuevo prototipo" subtitle="Crea el producto y luego agrega su lista de materiales." onClose={onClose}><form className="modal-form" onSubmit={onSubmit}><label className="full"><span>Nombre del producto</span><input required name="name" placeholder="Ej. Luminaria Nova" autoFocus /></label><label><span>Unidades a fabricar</span><input required name="quantity" type="number" min="1" defaultValue="100" /></label><label><span>Presupuesto (COP)</span><input required name="budget" type="number" min="0" defaultValue="20000000" /></label><label><span>Fecha de inicio</span><input required name="startDate" type="date" defaultValue="2026-08-26" /></label><label><span>Fecha objetivo</span><input required name="targetDate" type="date" defaultValue="2026-10-15" /></label><label className="full"><span>Valor hora-hombre (COP)</span><input required name="hourlyRate" type="number" min="0" defaultValue="42000" /></label><div className="modal-actions full"><button type="button" onClick={onClose}>Cancelar</button><button className="primary-button" type="submit">Crear prototipo</button></div></form></ModalFrame>; }
function NewPartModal({ product, onClose, onSubmit }: { product: Product; onClose: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) { return <ModalFrame title="Agregar parte o material" subtitle={`Se calculará para el lote de ${product.quantity} unidades de ${product.name}.`} onClose={onClose}><form className="modal-form" onSubmit={onSubmit}><label className="full"><span>Nombre del componente</span><input required name="name" placeholder="Ej. Tornillo inox M4" autoFocus /></label><label><span>Categoría</span><input required name="category" placeholder="Mecánica" /></label><label><span>Proveedor</span><input required name="provider" placeholder="Nombre de empresa" /></label><label><span>Cantidad por unidad</span><input required name="qtyPerUnit" type="number" min="0.01" step="0.01" defaultValue="1" /></label><label><span>Porcentaje extra</span><div className="suffix-field"><input required name="overage" type="number" min="0" defaultValue="5" /><span>%</span></div></label><label><span>Costo unitario (COP)</span><input required name="unitCost" type="number" min="0" defaultValue="10000" /></label><label><span>Entrega prometida</span><input required name="promisedDate" type="date" defaultValue="2026-09-15" /></label><label><span>Lead time (días)</span><input required name="leadDays" type="number" min="0" defaultValue="15" /></label><label><span>Peso en el producto</span><div className="suffix-field"><input required name="weight" type="number" min="1" max="100" defaultValue="10" /><span>%</span></div></label><div className="modal-actions full"><button type="button" onClick={onClose}>Cancelar</button><button className="primary-button" type="submit">Agregar componente</button></div></form></ModalFrame>; }
function HoursModal({ product, onClose, onSubmit }: { product: Product; onClose: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) { return <ModalFrame title="Registrar horas de trabajo" subtitle="Las horas actualizan en tiempo real el costo de mano de obra." onClose={onClose}><form className="modal-form single" onSubmit={onSubmit}><label><span>Operación</span><select name="stepId">{product.workSteps.map((step) => <option value={step.id} key={step.id}>{step.name}</option>)}</select></label><label><span>Horas a registrar</span><input required name="hours" type="number" min="0.25" step="0.25" defaultValue="8" /></label><div className="hours-preview"><span>VALOR HORA-HOMBRE</span><strong>{money(product.hourlyRate, false)}</strong><p>El registro quedará asociado al prototipo {product.code}.</p></div><div className="modal-actions"><button type="button" onClick={onClose}>Cancelar</button><button className="primary-button" type="submit">Registrar horas</button></div></form></ModalFrame>; }
