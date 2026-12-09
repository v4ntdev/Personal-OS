import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Plus, Trash2 } from 'lucide-react';
import { cx, dateKey, formatDate } from '../core';
import { db, type Priority, type Task, type TaskStatus } from '../db';
import { createEntity, softDelete, updateEntity } from '../repo';
import { useUi } from '../store';
import {
  Badge, Button, Card, EmptyState, Field, Input, Modal, PageHeader, SearchBox, Select, Tabs, Textarea,
} from '../ui';

const statusLabel: Record<TaskStatus, string> = {
  inbox: 'Inbox', todo: 'A fazer', doing: 'Em andamento', blocked: 'Bloqueada', done: 'Concluída', cancelled: 'Cancelada',
};
const statusOrder: TaskStatus[] = ['inbox', 'todo', 'doing', 'blocked', 'done', 'cancelled'];
const priorityLabel: Record<Priority, string> = { none: 'Sem prioridade', low: 'Baixa', medium: 'Média', high: 'Alta', urgent: 'Urgente' };
const priorityTone: Record<Priority, 'neutral' | 'blue' | 'amber' | 'red' | 'violet'> = {
  none: 'neutral', low: 'blue', medium: 'amber', high: 'red', urgent: 'violet',
};
const priorityRank: Record<Priority, number> = { none: 0, low: 1, medium: 2, high: 3, urgent: 4 };

type Draft = {
  title: string; description: string; status: TaskStatus; priority: Priority;
  dueDateKey: string; projectId: string; areaId: string; estimateMinutes: string;
};

const emptyDraft: Draft = {
  title: '', description: '', status: 'todo', priority: 'medium',
  dueDateKey: '', projectId: '', areaId: '', estimateMinutes: '',
};

export default function Tasks() {
  const [params, setParams] = useSearchParams();
  const notify = useUi((s) => s.notify);
  const [tab, setTab] = useState<'today' | 'all' | 'inbox' | 'done'>('today');
  const [query, setQuery] = useState('');
  const [priority, setPriority] = useState<'all' | Priority>('all');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);

  const tasks = useLiveQuery(() => db.tasks.filter((t) => t.deletedAt === null).toArray(), [], [] as Task[]);
  const projects = useLiveQuery(() => db.projects.filter((p) => p.deletedAt === null).toArray(), [], []);
  const areas = useLiveQuery(() => db.areas.filter((a) => a.deletedAt === null).toArray(), [], []);
  const today = dateKey();

  useEffect(() => {
    if (params.get('new') === '1') {
      setDraft(emptyDraft);
      setEditing(null);
      setOpen(true);
      setParams({}, { replace: true });
    }
  }, [params, setParams]);

  const filtered = useMemo(() => {
    let list = (tasks ?? []).filter((t) => {
      if (tab === 'today') return !['done', 'cancelled'].includes(t.status) && (t.dueDateKey === today || t.status === 'doing');
      if (tab === 'inbox') return t.status === 'inbox';
      if (tab === 'done') return t.status === 'done';
      return !['done', 'cancelled'].includes(t.status);
    });
    if (priority !== 'all') list = list.filter((t) => t.priority === priority);
    if (query.trim()) {
      const q = query.toLowerCase();
      list = list.filter((t) => t.title.toLowerCase().includes(q) || t.description.toLowerCase().includes(q));
    }
    return list.sort((a, b) =>
      (a.dueDateKey ?? '9999-12-31').localeCompare(b.dueDateKey ?? '9999-12-31')
      || priorityRank[b.priority] - priorityRank[a.priority]
      || a.title.localeCompare(b.title, 'pt-BR'));
  }, [tasks, tab, priority, query, today]);

  const grouped = useMemo(() => {
    const groups = new Map<TaskStatus, Task[]>();
    for (const status of statusOrder) {
      const list = filtered.filter((t) => t.status === status);
      if (list.length > 0) groups.set(status, list);
    }
    return groups;
  }, [filtered]);

  function openCreate() {
    setEditing(null);
    setDraft(emptyDraft);
    setOpen(true);
  }

  function openEdit(task: Task) {
    setEditing(task);
    setDraft({
      title: task.title, description: task.description, status: task.status, priority: task.priority,
      dueDateKey: task.dueDateKey ?? '', projectId: task.projectId ?? '', areaId: task.areaId ?? '',
      estimateMinutes: task.estimateMinutes ? String(task.estimateMinutes) : '',
    });
    setOpen(true);
  }

  async function save() {
    const title = draft.title.trim();
    if (!title) { notify('Informe um título para a tarefa.', 'error'); return; }
    const estimateMinutes = draft.estimateMinutes.trim() ? Math.floor(Number(draft.estimateMinutes)) : null;
    if (estimateMinutes !== null && (!Number.isFinite(estimateMinutes) || estimateMinutes < 0)) {
      notify('A estimativa deve ser um número de minutos maior ou igual a zero.', 'error');
      return;
    }
    const payload = {
      title,
      description: draft.description.trim(),
      status: draft.status,
      priority: draft.priority,
      dueDateKey: draft.dueDateKey || null,
      projectId: draft.projectId || null,
      areaId: draft.areaId || null,
      estimateMinutes,
    };
    if (editing) {
      await updateEntity(db.tasks, editing.id, { ...payload, completedAt: payload.status === 'done' ? (editing.completedAt ?? Date.now()) : null }, 'task');
      notify('Tarefa atualizada.', 'success');
    } else {
      await createEntity(db.tasks, {
        ...payload, startDateKey: null, completedAt: payload.status === 'done' ? Date.now() : null,
        goalId: null, parentTaskId: null, orderIndex: String(Date.now()),
      }, 'task');
      notify('Tarefa criada.', 'success');
    }
    setOpen(false);
  }

  async function toggle(task: Task) {
    const done = task.status === 'done';
    await updateEntity(db.tasks, task.id, { status: done ? 'todo' : 'done', completedAt: done ? null : Date.now() }, 'task');
  }

  async function remove(task: Task) {
    if (!window.confirm(`Excluir "${task.title}"? Ela irá para a Lixeira.`)) return;
    await softDelete(db.tasks, task.id, 'task');
    setOpen(false);
    notify('Tarefa movida para a Lixeira.', 'success', { actionLabel: 'Desfazer', onAction: () => { void import('../repo').then((m) => m.restoreEntity(db.tasks, task.id, 'task')); } });
  }

  async function clearCompleted() {
    const done = tasks.filter((t) => t.status === 'done' || t.status === 'cancelled');
    if (!done.length) { notify('Nenhuma tarefa concluída para limpar.', 'info'); return; }
    if (!window.confirm(`Excluir ${done.length} tarefa(s) concluída(s)/cancelada(s)? Elas irão para a lixeira.`)) return;
    for (const t of done) await softDelete(db.tasks, t.id, 'task');
    notify(`${done.length} tarefa(s) movida(s) para a lixeira.`, 'success');
  }

  const counts = {
    today: (tasks ?? []).filter((t) => !['done', 'cancelled'].includes(t.status) && (t.dueDateKey === today || t.status === 'doing')).length,
    all: (tasks ?? []).filter((t) => !['done', 'cancelled'].includes(t.status)).length,
    inbox: (tasks ?? []).filter((t) => t.status === 'inbox').length,
    done: (tasks ?? []).filter((t) => t.status === 'done').length,
  };

  return (
    <div>
      <PageHeader
        eyebrow="Executar"
        title="Tarefas"
        subtitle="Capture, priorize e conclua. A lista reflete o estado real, não uma intenção."
        actions={<>
          {tab === 'done' && tasks.some((x) => x.status === 'done' || x.status === 'cancelled') && <Button variant="ghost" icon={<Trash2 size={14} />} onClick={clearCompleted}>Limpar concluídas</Button>}
          <Button variant="primary" icon={<Plus size={15} />} onClick={openCreate}>Nova tarefa</Button>
        </>}
        dataTour="tasks"
      />

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'today', label: 'Hoje', count: counts.today },
          { id: 'all', label: 'Abertas', count: counts.all },
          { id: 'inbox', label: 'Inbox', count: counts.inbox },
          { id: 'done', label: 'Concluídas', count: counts.done },
        ]}
      />

      <div className="toolbar">
        <SearchBox value={query} onChange={setQuery} placeholder="Buscar tarefas…" />
        <div style={{ width: 170 }}>
          <Select value={priority} onChange={(e) => setPriority(e.target.value as 'all' | Priority)} aria-label="Filtrar prioridade">
            <option value="all">Todas as prioridades</option>
            {Object.entries(priorityLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </div>
        <span className="tiny" style={{ marginLeft: 'auto' }}>{filtered.length} tarefa(s)</span>
      </div>

      {filtered.length === 0 ? (
        <Card><EmptyState title={tab === 'done' ? 'Nada concluído ainda' : 'Lista limpa'} description={tab === 'today' ? 'Nenhuma tarefa para hoje. Escolha algo do backlog ou aproveite o espaço.' : 'Crie uma tarefa ou ajuste os filtros.'} action={<Button variant="primary" size="sm" onClick={openCreate}>Criar tarefa</Button>} /></Card>
      ) : (
        <Card>
          {[...grouped.entries()].map(([status, list]) => (
            <div className="task-group" key={status}>
              <div className="group-head">{statusLabel[status]} <span className="count">{list.length}</span></div>
              {list.map((task) => {
                const project = (projects ?? []).find((p) => p.id === task.projectId);
                const area = (areas ?? []).find((a) => a.id === task.areaId);
                const overdue = task.dueDateKey && task.dueDateKey < today && !['done', 'cancelled'].includes(task.status);
                return (
                  <div className="list-row task-row" key={task.id} onClick={() => openEdit(task)} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') openEdit(task); }}>
                    <button
                      className={cx('check', task.status === 'done' && 'on')}
                      aria-label={task.status === 'done' ? `Reabrir ${task.title}` : `Concluir ${task.title}`}
                      onClick={(e) => { e.stopPropagation(); void toggle(task); }}
                    >
                      {task.status === 'done' && <Check size={11} />}
                    </button>
                    <div className="row-main">
                      <div className={cx('row-title', task.status === 'done' && 'done')}>{task.title}</div>
                      <div className="row-sub">
                        {project && <span>{project.name}</span>}
                        {area && <span>· {area.name}</span>}
                        {task.dueDateKey && <span className={overdue ? 'due-overdue' : task.dueDateKey === today ? 'due-today' : ''}>· {formatDate(task.dueDateKey)}</span>}
                        {task.estimateMinutes && <span>· {task.estimateMinutes} min</span>}
                      </div>
                    </div>
                    <div className="row-meta">
                      <Badge tone={priorityTone[task.priority]}>{priorityLabel[task.priority]}</Badge>
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </Card>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Editar tarefa' : 'Nova tarefa'}
        description="Título curto, próximo passo claro. Datas são opcionais."
        footer={
          <>
            {editing && <Button variant="danger" onClick={() => remove(editing)} icon={<Trash2 size={14} />}>Excluir</Button>}
            <Button variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button>
            <Button variant="primary" onClick={save}>{editing ? 'Salvar' : 'Criar tarefa'}</Button>
          </>
        }
      >
        <Field label="Título" htmlFor="task-title">
          <Input id="task-title" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="Ex.: Revisar proposta do projeto" autoFocus onKeyDown={(e) => { if (e.key === 'Enter') void save(); }} />
        </Field>
        <Field label="Descrição" hint="Opcional. Contexto ou critério de conclusão.">
          <Textarea value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} placeholder="O que precisa estar pronto?" />
        </Field>
        <div className="grid-2">
          <Field label="Status">
            <Select value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value as TaskStatus })}>
              {statusOrder.map((s) => <option key={s} value={s}>{statusLabel[s]}</option>)}
            </Select>
          </Field>
          <Field label="Prioridade">
            <Select value={draft.priority} onChange={(e) => setDraft({ ...draft, priority: e.target.value as Priority })}>
              {Object.entries(priorityLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
          </Field>
          <Field label="Prazo">
            <Input type="date" value={draft.dueDateKey} onChange={(e) => setDraft({ ...draft, dueDateKey: e.target.value })} />
          </Field>
          <Field label="Estimativa (min)">
            <Input type="number" min={0} value={draft.estimateMinutes} onChange={(e) => setDraft({ ...draft, estimateMinutes: e.target.value })} placeholder="25" />
          </Field>
          <Field label="Projeto">
            <Select value={draft.projectId} onChange={(e) => setDraft({ ...draft, projectId: e.target.value })}>
              <option value="">Sem projeto</option>
              {(projects ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </Field>
          <Field label="Área">
            <Select value={draft.areaId} onChange={(e) => setDraft({ ...draft, areaId: e.target.value })}>
              <option value="">Sem área</option>
              {(areas ?? []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
          </Field>
        </div>
      </Modal>
    </div>
  );
}
