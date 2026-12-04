import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowRight, Check, Flame, Plus } from 'lucide-react';
import {
  addDays, cx, dateKey, formatDate, formatDateLong, formatMinor, formatMinutes, greeting,
  startOfWeekKey,
} from '../core';
import { db, type Habit, type Task } from '../db';
import { createEntity, restoreEntity, softDelete, updateEntity } from '../repo';
import { useUi } from '../store';
import {
  ArrowCta, Badge, Button, Card, EmptyState, Input, PageHeader, Progress, SectionHeader, StatCard,
} from '../ui';

export default function Dashboard() {
  const navigate = useNavigate();
  const notify = useUi((s) => s.notify);
  const [capture, setCapture] = useState('');
  const [chartPeriod, setChartPeriod] = useState<7 | 30 | 90>(7);
  const [chartMetric, setChartMetric] = useState<'tasks' | 'study' | 'expenses'>('tasks');
  const today = dateKey();

  const tasks = useLiveQuery(() => db.tasks.filter((t) => t.deletedAt === null).toArray(), [], [] as Task[]);
  const projects = useLiveQuery(() => db.projects.filter((p) => p.deletedAt === null).toArray(), [], []);
  const habits = useLiveQuery(() => db.habits.filter((h) => h.deletedAt === null && h.archivedAt === null).toArray(), [], [] as Habit[]);
  const entries = useLiveQuery(() => db.habitEntries.filter((e) => e.deletedAt === null).toArray(), [], []);
  const pages = useLiveQuery(async () => {
    const rows = await db.pages.filter((p) => p.deletedAt === null && p.archivedAt === null).toArray();
    return rows.sort((a, b) => b.updatedAt - a.updatedAt);
  }, [], []);
  const accounts = useLiveQuery(() => db.financeAccounts.filter((a) => a.deletedAt === null && a.archivedAt === null).toArray(), [], []);
  const transactions = useLiveQuery(() => db.financeTransactions.filter((t) => t.deletedAt === null).toArray(), [], []);
  const sessions = useLiveQuery(() => db.studySessions.filter((s) => s.deletedAt === null).toArray(), [], []);
  const reports = useLiveQuery(() => db.reports.orderBy('generatedAt').reverse().limit(1).toArray(), [], []);

  const openTasks = (tasks ?? []).filter((t) => !['done', 'cancelled'].includes(t.status));
  const todayTasks = openTasks
    .filter((t) => t.dueDateKey === today || t.status === 'doing')
    .sort((a, b) => (a.dueDateKey ?? '9999').localeCompare(b.dueDateKey ?? '9999'))
    .slice(0, 5);
  const overdue = openTasks.filter((t) => t.dueDateKey && t.dueDateKey < today).length;
  const income = (transactions ?? []).filter((t) => t.kind === 'income').reduce((s, t) => s + t.amountMinor, 0);
  const expense = (transactions ?? []).filter((t) => t.kind === 'expense').reduce((s, t) => s + t.amountMinor, 0);
  const opening = (accounts ?? []).reduce((s, a) => s + a.openingBalanceMinor, 0);
  const balance = opening + income - expense;
  const weekStart = startOfWeekKey();
  const weekStudy = (sessions ?? []).filter((s) => s.startAt >= new Date(`${weekStart}T00:00:00`).getTime()).reduce((sum, s) => sum + s.minutes, 0);
  const habitsToday = (habits ?? []).map((h) => ({
    habit: h,
    done: (entries ?? []).some((e) => e.habitId === h.id && e.dateKey === today),
  }));
  const doneToday = habitsToday.filter((h) => h.done).length;

  const chart = Array.from({ length: chartPeriod }, (_, i) => {
    const key = addDays(today, -(chartPeriod - 1) + i);
    let value = 0;
    if (chartMetric === 'tasks') {
      value = (tasks ?? []).filter((task) => task.completedAt && dateKey(new Date(task.completedAt)) === key).length;
    } else if (chartMetric === 'study') {
      value = (sessions ?? []).filter((session) => dateKey(new Date(session.startAt)) === key).reduce((sum, session) => sum + session.minutes, 0);
    } else {
      value = (transactions ?? []).filter((transaction) => transaction.kind === 'expense' && transaction.dateKey === key).reduce((sum, transaction) => sum + transaction.amountMinor, 0) / 100;
    }
    return { key, value };
  });
  const chartMax = Math.max(1, ...chart.map((point) => point.value));
  const chartTotal = chart.reduce((sum, point) => sum + point.value, 0);
  const chartPoints = chart.map((point, index) => ({
    x: 24 + (index / Math.max(1, chart.length - 1)) * 552,
    y: 142 - (point.value / chartMax) * 112,
    ...point,
  }));
  const chartLine = chartPoints.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(' ');
  const chartArea = `${chartLine} L 576 150 L 24 150 Z`;
  const chartLabel = chartMetric === 'tasks' ? 'tarefas concluídas' : chartMetric === 'study' ? 'minutos estudados' : 'despesas (R$)';
  const chartFormattedTotal = chartMetric === 'expenses'
    ? formatMinor(Math.round(chartTotal * 100))
    : chartMetric === 'study' ? formatMinutes(chartTotal) : String(chartTotal);
  const chartTarget = chartMetric === 'tasks' ? '/tasks?new=1' : chartMetric === 'study' ? '/studies' : '/finance';

  const activeProjects = (projects ?? []).filter((p) => p.status === 'active').slice(0, 3);
  const projectProgress = (projectId: string) => {
    const list = (tasks ?? []).filter((t) => t.projectId === projectId && t.deletedAt === null && t.status !== 'cancelled');
    if (list.length === 0) return 0;
    return Math.round((list.filter((t) => t.status === 'done').length / list.length) * 100);
  };

  const report = reports?.[0];

  async function addCapture() {
    const title = capture.trim();
    if (!title) return;
    await createEntity(db.tasks, {
      title, description: '', status: 'inbox', priority: 'none', dueDateKey: null, startDateKey: null,
      completedAt: null, projectId: null, areaId: null, goalId: null, parentTaskId: null,
      orderIndex: String(Date.now()), estimateMinutes: null,
    }, 'task');
    setCapture('');
    notify('Captura adicionada ao inbox.', 'success');
  }

  async function complete(task: Task) {
    await updateEntity(db.tasks, task.id, { status: 'done', completedAt: Date.now() }, 'task');
    notify('Tarefa concluída.', 'success');
  }

  async function toggleHabit(habitId: string) {
    const existing = await db.habitEntries.where('[habitId+dateKey]').equals([habitId, today]).first();
    if (existing) {
      if (existing.deletedAt === null) await softDelete(db.habitEntries, existing.id, 'habitEntry');
      else await restoreEntity(db.habitEntries, existing.id, 'habitEntry');
      return;
    }
    await createEntity(db.habitEntries, {
      habitId, dateKey: today, value: 1, note: null,
    }, 'habitEntry');
  }

  return (
    <div>
      <PageHeader
        eyebrow={formatDateLong(today)}
        title={`${greeting()}, bem-vindo de volta`}
        subtitle="Sua visão de hoje: o que importa, o que está em movimento e o que precisa de atenção."
        actions={<Button variant="primary" icon={<Plus size={15} />} onClick={() => navigate('/tasks?new=1')}>Nova tarefa</Button>}
        dataTour="dashboard"
      />

      <div className="stat-grid">
        <StatCard label="Tarefas abertas" value={String(openTasks.length)} hint={`${overdue} vencida(s)`} icon="list-todo" tone="violet" />
        <StatCard label="Hábitos hoje" value={`${doneToday}/${habitsToday.length}`} hint="check-ins do dia" icon="flame" tone="amber" />
        <StatCard label="Saldo atual" value={formatMinor(balance)} hint="contas + lançamentos" icon="wallet" tone="green" />
        <StatCard label="Estudo na semana" value={formatMinutes(weekStudy)} hint="sessões registradas" icon="graduation-cap" tone="blue" />
      </div>

      <div className="dash-grid" style={{ marginTop: 14 }}>
        <div className="dash-col">
          <Card className="hero-card">
            <div className="hero-kicker">Foco do dia</div>
            <h2 className="hero-title">Poucas decisões boas, repetidas.</h2>
            <p className="hero-sub">Capture o que está solto, escolha o próximo passo e proteja um bloco de tempo para o que realmente move a semana.</p>
            <div className="hero-actions">
              <Button variant="secondary" size="sm" onClick={() => navigate('/intelligence')}>Ver relat?rio semanal</Button>
              <Button variant="secondary" size="sm" onClick={() => navigate('/pages')}>Abrir páginas</Button>
            </div>
            <div className="spotlight">
              <div><span>Projetos ativos</span><strong>{(projects ?? []).filter((p) => p.status === 'active').length}</strong></div>
              <div><span>Metas em andamento</span><strong>{useGoalsCount()}</strong></div>
              <div><span>Páginas</span><strong>{(pages ?? []).length}</strong></div>
            </div>
          </Card>

          <Card>
            <div className="spread" style={{ padding: '14px 16px 8px' }}>
              <SectionHeader title="Hoje" hint={todayTasks.length === 0 ? 'nada urgente' : `${todayTasks.length} item(ns)`} />
              <ArrowCta onClick={() => navigate('/tasks')}>Ver todas</ArrowCta>
            </div>
            {todayTasks.length === 0 ? (
              <EmptyState title="Dia sem pendências urgentes" description="Se houver algo solto, capture acima. Senão, escolha uma tarefa do backlog e avance." action={<Button size="sm" onClick={() => navigate('/tasks')}>Abrir tarefas</Button>} />
            ) : (
              <div className="list">
                {todayTasks.map((task) => (
                  <div className="list-row" key={task.id}>
                    <button className="check" aria-label={`Concluir ${task.title}`} onClick={() => complete(task)}><Check size={11} /></button>
                    <div className="row-main">
                      <div className="row-title">{task.title}</div>
                      <div className="row-sub">
                        {task.dueDateKey === today ? <span className="due-today">hoje</span> : task.dueDateKey && task.dueDateKey < today ? <span className="due-overdue">vencida</span> : <span>sem prazo</span>}
                        {task.estimateMinutes && <span>· {formatMinutes(task.estimateMinutes)}</span>}
                      </div>
                    </div>
                    <span className={cx('priority-dot', `p-${task.priority}`)} title={`Prioridade ${task.priority}`} />
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <div style={{ padding: '14px 16px 8px' }}>
              <div className="spread" style={{ alignItems: 'flex-start', gap: 12 }}>
                <SectionHeader title="Atividade do workspace" hint="dados reais dos seus registros" />
                <div className="chart-controls">
                  <select className="input" aria-label="Métrica do gráfico" value={chartMetric} onChange={(event) => setChartMetric(event.target.value as typeof chartMetric)}>
                    <option value="tasks">Tarefas</option>
                    <option value="study">Estudos</option>
                    <option value="expenses">Despesas</option>
                  </select>
                  <select className="input" aria-label="Período do gráfico" value={chartPeriod} onChange={(event) => setChartPeriod(Number(event.target.value) as 7 | 30 | 90)}>
                    <option value={7}>7 dias</option>
                    <option value={30}>30 dias</option>
                    <option value={90}>90 dias</option>
                  </select>
                </div>
              </div>
              <div className="chart-summary"><strong>{chartFormattedTotal}</strong><span>{chartLabel} no período</span></div>
            </div>
            <div style={{ padding: '0 14px 14px' }}>
              {chartTotal === 0 ? (
                <EmptyState title="Ainda não há atividade neste gráfico" description="Adicione ou atualize registros no módulo correspondente. O gráfico será atualizado automaticamente." action={<Button size="sm" variant="secondary" onClick={() => navigate(chartTarget)}>{chartMetric === 'tasks' ? 'Adicionar tarefa' : chartMetric === 'study' ? 'Registrar estudo' : 'Adicionar lançamento'}</Button>} />
              ) : (
                <>
                  <svg className="chart-svg" viewBox="0 0 600 176" role="img" aria-label={`${chartLabel}: ${chartFormattedTotal} nos últimos ${chartPeriod} dias`}>
                    <defs>
                      <linearGradient id="dashboard-chart-fill" x1="0" x2="0" y1="0" y2="1">
                        <stop offset="0%" stopColor="var(--accent)" stopOpacity=".25" />
                        <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    {[30, 86, 142].map((y) => <line key={y} x1="24" x2="576" y1={y} y2={y} className="chart-grid-line" />)}
                    <path d={chartArea} className="chart-area-fill" />
                    <path d={chartLine} className="chart-line" />
                    {chartPoints.filter((_, index) => chartPeriod === 7 || index % (chartPeriod === 30 ? 5 : 15) === 0 || index === chartPoints.length - 1).map((point) => (
                      <circle key={point.key} cx={point.x} cy={point.y} r="3.5" className="chart-point">
                        <title>{formatDate(point.key)}: {point.value}</title>
                      </circle>
                    ))}
                    <text x="24" y="168" className="chart-axis-label">{formatDate(chart[0]?.key)}</text>
                    <text x="576" y="168" textAnchor="end" className="chart-axis-label">Hoje</text>
                  </svg>
                  <div className="spread">
                    <span className="tiny">Últimos {chartPeriod} dias · atualização automática</span>
                    <button className="chart-source-link" onClick={() => navigate(chartTarget)}>Adicionar ou editar dados ↗</button>
                  </div>
                </>
              )}
            </div>
          </Card>

          <Card>
            <div className="spread" style={{ padding: '14px 16px 8px' }}>
              <SectionHeader title="Projetos em movimento" hint="progresso por tarefas" />
              <ArrowCta onClick={() => navigate('/projects')}>Abrir</ArrowCta>
            </div>
            {activeProjects.length === 0 ? (
              <EmptyState title="Nenhum projeto ativo" description="Projetos dão contexto às tarefas e tornam o progresso visível." action={<Button size="sm" onClick={() => navigate('/projects')}>Criar projeto</Button>} />
            ) : (
              <div className="list">
                {activeProjects.map((p) => (
                  <div className="list-row" key={p.id}>
                    <div className="row-main">
                      <div className="row-title">{p.name}</div>
                      <div className="row-sub"><span>{p.dueDateKey ? `prazo ${formatDate(p.dueDateKey)}` : 'sem prazo'}</span></div>
                      <div style={{ marginTop: 7, maxWidth: 340 }}><Progress value={projectProgress(p.id)} label={`Progresso de ${p.name}`} /></div>
                    </div>
                    <div className="row-meta"><Badge tone="violet">{projectProgress(p.id)}%</Badge></div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="dash-col">
          <Card>
            <div style={{ padding: '15px 16px 12px' }}>
              <SectionHeader title="Captura rápida" hint="vai para o inbox" />
              <form className="row" onSubmit={(e) => { e.preventDefault(); void addCapture(); }} style={{ flexWrap: 'nowrap' }}>
                <Input value={capture} onChange={(e) => setCapture(e.target.value)} placeholder="O que está na sua cabeça?" aria-label="Captura rápida" />
                <Button variant="primary" type="submit" aria-label="Adicionar captura"><Plus size={15} /></Button>
              </form>
            </div>
          </Card>

          <Card>
            <div className="spread" style={{ padding: '14px 16px 8px' }}>
              <SectionHeader title="Hábitos de hoje" hint={`${doneToday} de ${habitsToday.length}`} />
              <ArrowCta onClick={() => navigate('/habits')}>Abrir</ArrowCta>
            </div>
            <div className="list">
              {habitsToday.slice(0, 4).map(({ habit, done }) => (
                <div className="list-row" key={habit.id}>
                  <button className={cx('check', done && 'on')} aria-label={`${done ? 'Desmarcar' : 'Marcar'} ${habit.name}`} onClick={() => toggleHabit(habit.id)}>{done && <Check size={11} />}</button>
                  <div className="row-main"><div className="row-title">{habit.name}</div></div>
                  <Badge tone={done ? 'green' : 'neutral'}>{done ? 'feito' : 'pendente'}</Badge>
                </div>
              ))}
              {habitsToday.length === 0 && <EmptyState title="Sem hábitos" description="Crie uma rotina simples para acompanhar consistência." action={<Button size="sm" onClick={() => navigate('/habits')}>Criar hábito</Button>} />}
            </div>
          </Card>

          <Card className="insight">
            <div className="insight-icon"><Flame size={17} /></div>
            <div>
              <h3>{report ? 'Relatório da semana pronto' : 'Inteligência local'}</h3>
              <p>{report ? `${report.findings.length} ponto(s) de atenção • gerado ${new Date(report.generatedAt).toLocaleDateString('pt-BR')}` : 'Gere uma leitura honesta da sua organização com base em evidências locais.'}</p>
              <div style={{ marginTop: 8 }}><ArrowCta onClick={() => navigate('/intelligence')}>Ver inteligência <ArrowRight size={14} /></ArrowCta></div>
            </div>
          </Card>

          <Card>
            <div style={{ padding: '14px 16px 8px' }}>
              <SectionHeader title="Recentes" hint="páginas editadas" />
            </div>
            <div className="list">
              {(pages ?? []).slice(0, 4).map((p) => (
                <button className="list-row" key={p.id} style={{ background: 'transparent', border: 0, borderTop: '1px solid var(--border-1)', textAlign: 'left', width: '100%' }} onClick={() => navigate(`/pages/${p.id}`)}>
                  <div className="row-main">
                    <div className="row-title">{p.title || 'Sem título'}</div>
                    <div className="row-sub"><span>{formatDate(dateKey(new Date(p.updatedAt)))}</span></div>
                  </div>
                </button>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

function useGoalsCount(): number {
  const goals = useLiveQuery(() => db.goals.filter((g) => g.deletedAt === null && g.status === 'active').count(), [], 0);
  return goals ?? 0;
}
