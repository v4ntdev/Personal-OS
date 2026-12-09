import { useEffect, useRef, useState, lazy, Suspense } from 'react';
import { HashRouter, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BookOpen, Boxes, BarChart3, CalendarDays, CheckCircle2, ChevronRight, Command, FileText, Layers,
  Goal, GraduationCap, Hexagon, LayoutDashboard, ListTodo, Menu, MessageSquare, Plus, Search, Settings, Target,
  Trash2, Wallet, X,
} from 'lucide-react';
import { cx, dateKey } from './core';
import { db } from './db';
import { ensureSeed, finishTourDemo, startTourDemo } from './seed';
import { getSetting, recordUsage } from './repo';
import { useUi } from './store';
import { DynIcon, IconButton } from './ui';
const Dashboard = lazy(() => import('./modules/Dashboard'));
const Pages = lazy(() => import('./modules/Pages'));
const PageEditor = lazy(() => import('./modules/PageEditor'));
const Databases = lazy(() => import('./modules/Databases'));
const Tasks = lazy(() => import('./modules/Tasks'));
const Projects = lazy(() => import('./modules/Projects'));
const Goals = lazy(() => import('./modules/Goals'));
const Habits = lazy(() => import('./modules/Habits'));
const CalendarPage = lazy(() => import('./modules/CalendarPage'));
const Finance = lazy(() => import('./modules/Finance'));
const Studies = lazy(() => import('./modules/Studies'));
const Knowledge = lazy(() => import('./modules/Knowledge'));
const Intelligence = lazy(() => import('./modules/Intelligence'));
const AiPage = lazy(() => import('./modules/AiPage'));
const SettingsPage = lazy(() => import('./modules/SettingsPage'));
const AreasPage = lazy(() => import('./modules/AreasPage'));
const TrashPage = lazy(() => import('./modules/TrashPage'));

const nav = [
  { group: 'Visão geral', items: [{ to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true }] },
  {
    group: 'Organizar',
    items: [
      { to: '/pages', label: 'Páginas', icon: FileText },
      { to: '/databases', label: 'Databases', icon: Boxes },
      { to: '/knowledge', label: 'Conhecimento', icon: BookOpen },
      { to: '/areas', label: 'Áreas', icon: Layers },
    ],
  },
  {
    group: 'Executar',
    items: [
      { to: '/tasks', label: 'Tarefas', icon: ListTodo, badge: 'tasks' as const },
      { to: '/projects', label: 'Projetos', icon: Target },
      { to: '/goals', label: 'Metas', icon: Goal },
      { to: '/habits', label: 'Hábitos', icon: CheckCircle2, badge: 'habits' as const },
      { to: '/calendar', label: 'Calendário', icon: CalendarDays },
    ],
  },
  {
    group: 'Vida',
    items: [
      { to: '/finance', label: 'Finanças', icon: Wallet },
      { to: '/studies', label: 'Estudos', icon: GraduationCap },
    ],
  },
  {
    group: 'Sistema',
    items: [
      { to: '/intelligence', label: 'Insights', icon: BarChart3 },
      { to: '/ai', label: 'Assistente', icon: MessageSquare },
      { to: '/settings', label: 'Configurações', icon: Settings },
      { to: '/trash', label: 'Lixeira', icon: Trash2 },
    ],
  },
];

const routeTitles: Record<string, string> = {
  '': 'Dashboard', pages: 'Páginas', databases: 'Databases', areas: 'Áreas', tasks: 'Tarefas', projects: 'Projetos',
  goals: 'Metas', habits: 'Hábitos', calendar: 'Calendário', finance: 'Finanças', studies: 'Estudos',
  knowledge: 'Conhecimento', intelligence: 'Insights', ai: 'Assistente IA', settings: 'Configurações', trash: 'Lixeira',
};

function Splash({ error }: { error?: string }) {
  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}>
      <div style={{ textAlign: 'center', maxWidth: 440 }}>
        <div style={{ width: 46, height: 46, borderRadius: 13, background: 'linear-gradient(145deg,#8b7cf6,#5b4bd6)', display: 'grid', placeItems: 'center', margin: '0 auto 16px', color: '#fff' }}>
          <Hexagon size={22} strokeWidth={1.8} />
        </div>
        <h1 style={{ fontSize: 20, fontWeight: 600, letterSpacing: '-0.02em' }}>Personal OS</h1>
        <p style={{ color: 'var(--text-2)', fontSize: 13, marginTop: 6 }}>
          {error ?? 'Preparando seu workspace local…'}
        </p>
        {error && <p style={{ color: 'var(--text-3)', fontSize: 12, marginTop: 12 }}>Se estiver em navegação privada, o IndexedDB pode estar bloqueado.</p>}
      </div>
    </div>
  );
}

type TourStep = {
  to: string;
  selector: string;
  title: string;
  body: string;
  placement?: 'right' | 'bottom' | 'left' | 'top';
};

const tourSteps: TourStep[] = [
  { to: '/', selector: '[data-tour="sidebar"]', title: 'Navegação principal', body: 'Aqui você acessa todas as áreas do seu Personal OS. Tudo organizado por contexto: organizar, executar, vida e sistema.', placement: 'right' },
  { to: '/', selector: '[data-tour="dashboard"]', title: 'Dashboard', body: 'Sua visão do dia: captura rápida, prioridades, métricas e sinais do que precisa de atenção.', placement: 'bottom' },
  { to: '/', selector: '[data-tour="search"]', title: 'Busca rápida', body: 'Use a busca ou Ctrl+K para pular para qualquer área, página ou ação em segundos.', placement: 'bottom' },
  { to: '/pages', selector: '[data-tour="pages"]', title: 'Páginas', body: 'Crie documentos e notas com blocos. Ideal para ideias, rotinas e referências pessoais.', placement: 'bottom' },
  { to: '/databases', selector: '[data-tour="databases"]', title: 'Databases', body: 'Estruture informações em coleções com propriedades e registros quando listas simples não bastam.', placement: 'bottom' },
  { to: '/tasks', selector: '[data-tour="tasks"]', title: 'Tarefas', body: 'Capture, priorize e acompanhe o que fazer. Filtre por hoje, inbox, projeto, área e status.', placement: 'bottom' },
  { to: '/projects', selector: '[data-tour="projects"]', title: 'Projetos', body: 'Agrupe tarefas e acompanhe progresso de iniciativas maiores com clareza.', placement: 'bottom' },
  { to: '/goals', selector: '[data-tour="goals"]', title: 'Metas', body: 'Defina objetivos, prazos e evolução. Conecte metas ao seu trabalho diário.', placement: 'bottom' },
  { to: '/habits', selector: '[data-tour="habits"]', title: 'Hábitos', body: 'Registre check-ins diários ou semanais e construa consistência ao longo do tempo.', placement: 'bottom' },
  { to: '/calendar', selector: '[data-tour="calendar"]', title: 'Calendário', body: 'Visualize eventos e prazos em uma grade mensal para planejar sua semana.', placement: 'bottom' },
  { to: '/finance', selector: '[data-tour="finance"]', title: 'Finanças', body: 'Controle contas, categorias e lançamentos. Começa zerado para você preencher com seus dados.', placement: 'bottom' },
  { to: '/studies', selector: '[data-tour="studies"]', title: 'Estudos', body: 'Organize matérias, metas de minutos e sessões de estudo.', placement: 'bottom' },
  { to: '/knowledge', selector: '[data-tour="knowledge"]', title: 'Conhecimento', body: 'Busque em páginas, tarefas, projetos e metas a partir de um só lugar.', placement: 'bottom' },
  { to: '/areas', selector: '[data-tour="areas"]', title: 'Áreas', body: 'Crie seus próprios contextos e vincule páginas, projetos, metas, tarefas e hábitos. O workspace começa sem áreas predefinidas.', placement: 'bottom' },
  { to: '/intelligence', selector: '[data-tour="intelligence"]', title: 'Insights', body: 'Relatórios semanais locais, achados e recomendações baseados no seu uso — com privacidade.', placement: 'bottom' },
  { to: '/ai', selector: '[data-tour="ai"]', title: 'Assistente IA', body: 'Converse com o assistente para organizar, priorizar e executar. Pedidos de mudança são validados antes de serem aplicados no workspace, e exclusões pedem confirmação.', placement: 'bottom' },
  { to: '/settings', selector: '[data-tour="settings"]', title: 'Configurações', body: 'Backup/import, reset, observador, relatórios e integrações. Seus dados ficam neste dispositivo.', placement: 'bottom' },
];

function Tour() {
  const open = useUi((s) => s.tourOpen);
  const close = useUi((s) => s.closeTour);
  const notify = useUi((s) => s.notify);
  const navigate = useNavigate();
  const location = useLocation();
  const [step, setStep] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [missing, setMissing] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => { if (open) { setStep(0); setReady(false); setMissing(false); } }, [open]);

  useEffect(() => {
    if (!open) return;
    const s = tourSteps[step];
    if (s && location.pathname !== s.to) navigate(s.to);
  }, [open, step, navigate, location.pathname]);

  useEffect(() => {
    if (!open) return;
    const s = tourSteps[step];
    if (!s) return;
    let frame = 0;
    let tries = 0;
    let settled = false;

    const updateRect = () => {
      const el = document.querySelector(s.selector) as HTMLElement | null;
      if (!el) return false;
      const style = window.getComputedStyle(el);
      const visible = style.display !== 'none' && style.visibility !== 'hidden' && el.getClientRects().length > 0;
      if (!visible) return false;
      setRect(el.getBoundingClientRect());
      setMissing(false);
      setReady(true);
      return true;
    };

    const measure = () => {
      const el = document.querySelector(s.selector) as HTMLElement | null;
      if (el) {
        const style = window.getComputedStyle(el);
        const visible = style.display !== 'none' && style.visibility !== 'hidden';
        if (visible) {
          if (!settled) {
            el.scrollIntoView({ block: 'center', inline: 'nearest' });
            settled = true;
          }
          if (updateRect()) return;
        }
      }
      tries += 1;
      if (tries < 60) frame = window.requestAnimationFrame(measure);
      else { setRect(null); setMissing(true); setReady(true); }
    };

    setReady(false);
    setMissing(false);
    frame = window.requestAnimationFrame(measure);

    const onLayout = () => { updateRect(); };
    window.addEventListener('resize', onLayout);
    window.addEventListener('orientationchange', onLayout);
    window.addEventListener('scroll', onLayout, true);
    window.visualViewport?.addEventListener('resize', onLayout);
    window.visualViewport?.addEventListener('scroll', onLayout);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', onLayout);
      window.removeEventListener('orientationchange', onLayout);
      window.removeEventListener('scroll', onLayout, true);
      window.visualViewport?.removeEventListener('resize', onLayout);
      window.visualViewport?.removeEventListener('scroll', onLayout);
    };
  }, [open, step, location.pathname]);

  useEffect(() => {
    if (!open || !ready) return;
    const id = window.requestAnimationFrame(() => {
      const focusable = cardRef.current?.querySelector<HTMLElement>('button:not([disabled])');
      focusable?.focus();
    });
    return () => window.cancelAnimationFrame(id);
  }, [open, ready, step]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); void finish(false); }
      if (e.key === 'ArrowRight' && !busy) { e.preventDefault(); setStep((s) => Math.min(tourSteps.length - 1, s + 1)); }
      if (e.key === 'ArrowLeft' && !busy) { e.preventDefault(); setStep((s) => Math.max(0, s - 1)); }
      if (e.key === 'Tab' && cardRef.current) {
        const focusable = Array.from(cardRef.current.querySelectorAll<HTMLElement>('button:not([disabled])'));
        if (focusable.length === 0) return;
        const first = focusable[0] as HTMLElement;
        const lastEl = focusable[focusable.length - 1] as HTMLElement;
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); lastEl.focus(); }
        else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, busy]);

  if (!open) return null;
  const current = tourSteps[step];
  const last = step === tourSteps.length - 1;
  if (!current) return null;

  async function finish(completed: boolean) {
    if (busy) return;
    setBusy(true);
    try {
      await finishTourDemo();
      close();
      navigate('/');
      notify(completed ? 'Tour concluído. Exemplos removidos e workspace restaurado.' : 'Tour encerrado. Exemplos removidos e workspace restaurado.', 'success');
    } catch {
      notify('Não foi possível restaurar o workspace. Tente novamente.', 'error');
    } finally {
      setBusy(false);
    }
  }

  const pad = 10;
  const spotlight = rect ? {
    top: Math.max(8, rect.top - pad),
    left: Math.max(8, rect.left - pad),
    width: Math.min(window.innerWidth - 16, rect.width + pad * 2),
    height: Math.min(window.innerHeight - 16, rect.height + pad * 2),
  } : null;

  const vw = window.innerWidth;
  const vh = window.visualViewport?.height ?? window.innerHeight;
  const cardW = Math.min(392, vw - 24);
  const cardH = 280;
  let cardTop = vh - cardH - 16;
  let cardLeft = vw - cardW - 16;

  if (spotlight && vw >= 760) {
    const place = current.placement ?? 'bottom';
    if (place === 'right') { cardLeft = spotlight.left + spotlight.width + 16; cardTop = spotlight.top; }
    else if (place === 'left') { cardLeft = spotlight.left - cardW - 16; cardTop = spotlight.top; }
    else if (place === 'top') { cardLeft = spotlight.left; cardTop = spotlight.top - cardH - 16; }
    else { cardLeft = spotlight.left; cardTop = spotlight.top + spotlight.height + 16; }
    if (cardLeft + cardW > vw - 12) cardLeft = vw - cardW - 12;
    if (cardLeft < 12) cardLeft = 12;
    if (cardTop + cardH > vh - 12) cardTop = vh - cardH - 12;
    if (cardTop < 12) cardTop = 12;
    const overlaps = !(cardLeft + cardW < spotlight.left || cardLeft > spotlight.left + spotlight.width || cardTop + cardH < spotlight.top || cardTop > spotlight.top + spotlight.height);
    if (overlaps) {
      cardTop = Math.max(12, spotlight.top - cardH - 16);
      if (cardTop < 12 || cardTop + cardH > vh - 12) cardTop = Math.min(vh - cardH - 12, spotlight.top + spotlight.height + 16);
    }
  } else {
    cardLeft = 12;
    cardTop = Math.max(12, vh - cardH - 12);
  }

  return (
    <div className="tour-layer" aria-live="polite">
      <div className="tour-mask" onClick={() => void finish(false)} />
      {spotlight && <div className={cx('tour-spotlight', ready && 'ready')} style={{ top: spotlight.top, left: spotlight.left, width: spotlight.width, height: spotlight.height }} />}
      <div ref={cardRef} className={cx('tour-card card', ready && 'ready')} style={{ top: cardTop, left: cardLeft, width: cardW }} role="dialog" aria-modal="true" aria-label="Tour do Personal OS">
        <div className="tour-progress"><span style={{ width: `${((step + 1) / tourSteps.length) * 100}%` }} /></div>
        <div className="tour-step-badge">Passo {step + 1}/{tourSteps.length}</div>
        <div className="eyebrow">Tour guiado</div>
        <h2 className="tour-title">{current.title}</h2>
        <p className="tour-body">{current.body}</p>
        {missing && <p className="tiny" style={{ marginTop: 10, color: 'var(--text-2)' }}>Este destaque não está visível nesta tela. Você pode avançar ou ajustar a janela.</p>}
        <p className="tiny" style={{ marginTop: 10 }}>Exemplos aparecem só durante o tour. Ao concluir ou pular, eles são removidos e seu workspace anterior é restaurado.</p>
        <div className="tour-actions">
          <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void finish(false)}>Pular</button>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-secondary btn-sm" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0 || busy}>Anterior</button>
            {last ? (
              <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => void finish(true)}>{busy ? 'Restaurando...' : 'Concluir'}</button>
            ) : (
              <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => setStep((s) => Math.min(tourSteps.length - 1, s + 1))}>Próximo</button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
function Palette() {
  const open = useUi((s) => s.paletteOpen);
  const setOpen = useUi((s) => s.setPalette);
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const pages = useLiveQuery(() => db.pages.filter((p) => p.deletedAt === null).limit(60).toArray(), [], []);
  const tasks = useLiveQuery(() => db.tasks.filter((t) => t.deletedAt === null).limit(40).toArray(), [], []);
  const projects = useLiveQuery(() => db.projects.filter((p) => p.deletedAt === null).limit(30).toArray(), [], []);
  const goals = useLiveQuery(() => db.goals.filter((g) => g.deletedAt === null).limit(30).toArray(), [], []);
  const habits = useLiveQuery(() => db.habits.filter((h) => h.deletedAt === null).limit(30).toArray(), [], []);

  const staticCmds = [
    ...nav.flatMap((g) => g.items.map((i) => ({ label: i.label, hint: g.group, to: i.to }))),
    { label: 'Nova tarefa', hint: 'Ação', to: '/tasks?new=1' },
    { label: 'Novo evento', hint: 'Ação', to: '/calendar?new=1' },
    { label: 'Exportar backup', hint: 'Ação', to: '/settings?tab=data' },
    { label: 'Abrir lixeira', hint: 'Ação', to: '/trash' },
    { label: 'Ir para finanças', hint: 'Módulo', to: '/finance' },
    { label: 'Ir para estudos', hint: 'Módulo', to: '/studies' },
  ];
  const q = query.trim().toLowerCase();
  const results = q
    ? [
        ...staticCmds.filter((c) => c.label.toLowerCase().includes(q)).map((c) => ({ ...c, icon: 'arrow-right' })),
        ...(pages ?? []).filter((p) => (p.title || '').toLowerCase().includes(q)).map((p) => ({ label: p.title || 'Sem título', hint: 'Página', to: `/pages/${p.id}`, icon: p.icon ?? 'file-text' })),
        ...(tasks ?? []).filter((t) => (t.title || '').toLowerCase().includes(q)).map((t) => ({ label: t.title || 'Sem título', hint: 'Tarefa', to: '/tasks', icon: 'check-circle-2' })),
        ...(projects ?? []).filter((p) => (p.name || '').toLowerCase().includes(q)).map((p) => ({ label: p.name || 'Sem nome', hint: 'Projeto', to: '/projects', icon: 'target' })),
        ...(goals ?? []).filter((g) => (g.title || '').toLowerCase().includes(q)).map((g) => ({ label: g.title || 'Sem título', hint: 'Meta', to: '/goals', icon: 'goal' })),
        ...(habits ?? []).filter((h) => (h.name || '').toLowerCase().includes(q)).map((h) => ({ label: h.name || 'Sem nome', hint: 'Hábito', to: '/habits', icon: 'list-todo' })),
      ].slice(0, 14)
    : staticCmds.slice(0, 10).map((c) => ({ ...c, icon: 'arrow-right' }));

  useEffect(() => {
    if (open) { setQuery(''); setIndex(0); }
  }, [open]);

  if (!open) return null;

  const go = (to: string) => {
    setOpen(false);
    navigate(to);
  };

  return (
    <div className="palette-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
      <div className="palette" role="dialog" aria-modal="true" aria-label="Command palette">
        <div className="palette-input">
          <Search size={17} />
          <input
            autoFocus
            value={query}
            placeholder="Buscar páginas ou ir para…"
            onChange={(e) => { setQuery(e.target.value); setIndex(0); }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setOpen(false);
              if (e.key === 'ArrowDown') { e.preventDefault(); setIndex((i) => Math.min(i + 1, results.length - 1)); }
              if (e.key === 'ArrowUp') { e.preventDefault(); setIndex((i) => Math.max(i - 1, 0)); }
              if (e.key === 'Enter' && results[index]) go(results[index].to);
            }}
          />
          <span className="kbd" style={{ fontSize: 10, color: 'var(--text-3)', border: '1px solid var(--border-1)', borderRadius: 4, padding: '1px 5px' }}>esc</span>
        </div>
        <div className="palette-list">
          {results.length === 0 && <div className="palette-empty">Nada encontrado. Tente outro termo.</div>}
          {results.map((r, i) => (
            <button key={`${r.to}-${r.label}`} className={cx('palette-item', i === index && 'active')} onMouseEnter={() => setIndex(i)} onClick={() => go(r.to)}>
              <DynIcon name={r.icon} size={16} />
              <span>{r.label}</span>
              <span style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--text-3)' }}>{r.hint}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function Shell() {
  const location = useLocation();
  const navigate = useNavigate();
  const { sidebarOpen, setSidebar, toast, clearToast } = useUi();
  const [ready, setReady] = useState(false);
  const [bootError, setBootError] = useState<string>();
  const [observer, setObserver] = useState(true);
  const workspace = useLiveQuery(() => db.workspaces.toCollection().first(), []);
  const openTasks = useLiveQuery(() => db.tasks.filter((t) => t.deletedAt === null && !['done', 'cancelled'].includes(t.status)).count(), [], 0);
  const habits = useLiveQuery(() => db.habits.filter((h) => h.deletedAt === null && h.archivedAt === null).count(), [], 0);
  const today = dateKey();
  const habitsDone = useLiveQuery(async () => {
    const active = await db.habits.filter((habit) => habit.deletedAt === null && habit.archivedAt === null).toArray();
    const ids = new Set(active.map((habit) => habit.id));
    const entries = await db.habitEntries.where('dateKey').equals(today).filter((entry) => entry.deletedAt === null).toArray();
    return new Set(entries.filter((entry) => ids.has(entry.habitId)).map((entry) => entry.habitId)).size;
  }, [today], 0);

  useEffect(() => {
    let cancelled = false;
    ensureSeed()
      .then(() => getSetting<boolean>('tourDemoActive', false))
      .then(async (demoActive) => {
        if (demoActive) await finishTourDemo(); // restore the pre-tour workspace if the tab was closed
        if (!cancelled) setReady(true);
        const done = await getSetting<boolean>('tourCompleted', false).catch(() => false);
        if (!done && !cancelled) {
          window.setTimeout(async () => {
            try {
              await startTourDemo();
              useUi.getState().openTour();
            } catch {
              useUi.getState().notify('Não foi possível iniciar o tour de exemplo.', 'error');
            }
          }, 350);
        }
      })
      .catch((err: unknown) => { if (!cancelled) setBootError(err instanceof Error ? err.message : 'Falha ao abrir o banco local.'); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    getSetting<boolean>('observerEnabled', true).then(setObserver).catch(() => undefined);
  }, []);

  useEffect(() => {
    let alive = true;
    const apply = (theme: string, font: string) => {
      if (!alive) return;
      const root = document.documentElement;
      const t = ['light', 'midnight'].includes(theme) ? theme : 'dark';
      const f = ['system', 'serif', 'mono'].includes(font) ? font : 'default';
      if (t === 'dark') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', t);
      if (f === 'default') root.removeAttribute('data-font'); else root.setAttribute('data-font', f);
    };
    Promise.all([
      getSetting<string>('theme', 'dark'),
      getSetting<string>('font', 'default'),
    ]).then(([theme, font]) => apply(theme, font)).catch(() => undefined);
    const onPrefs = (e: Event) => {
      const detail = (e as CustomEvent<{ theme?: string; font?: string }>).detail || {};
      // re-read to stay consistent
      Promise.all([
        getSetting<string>('theme', detail.theme || 'dark'),
        getSetting<string>('font', detail.font || 'default'),
      ]).then(([theme, font]) => apply(theme, font)).catch(() => undefined);
    };
    window.addEventListener('pos:appearance', onPrefs as EventListener);
    return () => { alive = false; window.removeEventListener('pos:appearance', onPrefs as EventListener); };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        useUi.getState().setPalette(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!ready || !observer) return;
    const timer = window.setTimeout(() => {
      recordUsage('module.open', location.pathname).catch(() => undefined);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [location.pathname, ready, observer]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(clearToast, 3600);
    return () => window.clearTimeout(timer);
  }, [toast, clearToast]);

  useEffect(() => { setSidebar(false); }, [location.pathname, setSidebar]);

  if (!ready && !bootError) return <Splash />;
  if (bootError) return <Splash error={bootError} />;

  const segments = location.pathname.split('/').filter(Boolean);
  const current = segments[0] ?? '';
  const title = routeTitles[current] ?? 'Personal OS';

  return (
    <div className="app-shell">
      {sidebarOpen && <div className="sidebar-backdrop" onClick={() => setSidebar(false)} />}
      <aside className={cx('sidebar', sidebarOpen && 'open')} aria-label="Navegação principal" data-tour="sidebar">
        <div className="brand">
          <div className="brand-mark"><Hexagon size={18} strokeWidth={1.8} /></div>
          <div>
            <span className="brand-name">{workspace?.name ?? 'Personal OS'}</span>
            <span className="brand-sub">local-first</span>
          </div>
          <IconButton label="Fechar menu" className="menu-toggle" onClick={() => setSidebar(false)} style={{ marginLeft: 'auto', display: 'none' }}><X size={17} /></IconButton>
        </div>
        <div className="sidebar-scroll">
          {nav.map((group) => (
            <div className="nav-group" key={group.group}>
              <div className="nav-label">{group.group}</div>
              {group.items.map((item) => {
                const badge = 'badge' in item ? item.badge : null;
                const count = badge === 'tasks' ? openTasks : badge === 'habits' ? Math.max(0, habits - habitsDone) : null;
                const Icon = item.icon;
                return (
                  <NavLink key={item.to} to={item.to} end={'end' in item ? item.end : false} className={({ isActive }) => cx('nav-item', isActive && 'active')}>
                    <Icon size={16} />
                    <span>{item.label}</span>
                    {count !== null && count > 0 && <span className="nav-count">{count}</span>}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </div>
        <div className="sidebar-foot">
          <button className="nav-item" style={{ width: '100%', background: 'transparent' }} onClick={() => useUi.getState().setPalette(true)}>
            <Command size={16} /><span>Busca rápida</span><span className="nav-count">⌘K</span>
          </button>
          <div className="user-row">
            <div className="user-avatar">EU</div>
            <div className="user-meta"><strong>Workspace pessoal</strong><span>Dados neste dispositivo</span></div>
          </div>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <IconButton label="Abrir menu" className="menu-toggle" onClick={() => setSidebar(true)}><Menu size={18} /></IconButton>
          <div className="crumbs">
            <span>Personal OS</span><ChevronRight size={13} /><strong>{title}</strong>
          </div>
          <div className="top-actions">
            <button className="search-box" onClick={() => useUi.getState().setPalette(true)} style={{ cursor: 'pointer', textAlign: 'left' }} data-tour="search">
              <Search size={15} /><span style={{ fontSize: 12.5 }}>Buscar…</span>
              <span style={{ marginLeft: 'auto', fontSize: 10, color: 'var(--text-3)' }}>⌘K</span>
            </button>
            <button className="btn btn-primary btn-sm" onClick={() => navigate('/tasks?new=1')}><Plus size={14} />Nova tarefa</button>
          </div>
        </header>
        <main className="content">
          <Suspense fallback={<div className="page-loading"><div className="skeleton" style={{height:32,width:220,marginBottom:16}} /><div className="skeleton" style={{height:120}} /></div>}>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/pages" element={<Pages />} />
            <Route path="/pages/:pageId" element={<PageEditor />} />
            <Route path="/databases" element={<Databases />} />
            <Route path="/areas" element={<AreasPage />} />
            <Route path="/tasks" element={<Tasks />} />
            <Route path="/projects" element={<Projects />} />
            <Route path="/goals" element={<Goals />} />
            <Route path="/habits" element={<Habits />} />
            <Route path="/calendar" element={<CalendarPage />} />
            <Route path="/finance" element={<Finance />} />
            <Route path="/studies" element={<Studies />} />
            <Route path="/knowledge" element={<Knowledge />} />
            <Route path="/intelligence" element={<Intelligence />} />
            <Route path="/ai" element={<AiPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/trash" element={<TrashPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </Suspense>
        </main>
      </div>

      <Palette />
      <Tour />
      {toast && (
        <div className={cx('toast', toast.tone)} role="status">
          <DynIcon name={toast.tone === 'error' ? 'x' : 'check'} size={15} />
          <span style={{ flex: 1 }}>{toast.message}</span>
          {toast.actionLabel && toast.onAction && <button className="btn btn-ghost btn-sm" onClick={() => { toast.onAction?.(); clearToast(); }}>{toast.actionLabel}</button>}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <HashRouter>
      <Shell />
    </HashRouter>
  );
}
