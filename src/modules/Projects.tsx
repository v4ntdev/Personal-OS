import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus, Trash2 } from 'lucide-react';
import { formatDate } from '../core';
import { db, type Priority, type Project, type ProjectStatus } from '../db';
import { clearProjectReferences } from '../lib/relations';
import { createEntity, restoreEntity, softDelete, updateEntity } from '../repo';
import { useUi } from '../store';
import {
  Badge, Button, Card, EmptyState, Field, Input, Modal, PageHeader, Progress, SearchBox, Select, Tabs, Textarea,
} from '../ui';

const statusLabel: Record<ProjectStatus, string> = { planned: 'Planejado', active: 'Ativo', paused: 'Pausado', done: 'Concluído', archived: 'Arquivado' };
const priorityLabel: Record<Priority, string> = { none: 'Sem prioridade', low: 'Baixa', medium: 'Média', high: 'Alta', urgent: 'Urgente' };

type Draft = { name: string; description: string; status: ProjectStatus; priority: Priority; dueDateKey: string; areaId: string; manualProgress: string; progressMode: 'tasks' | 'manual' };

const empty: Draft = { name: '', description: '', status: 'active', priority: 'medium', dueDateKey: '', areaId: '', manualProgress: '0', progressMode: 'tasks' };

export default function Projects() {
  const notify = useUi((s) => s.notify);
  const [tab, setTab] = useState<'active' | 'all' | 'done'>('active');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);
  const [draft, setDraft] = useState<Draft>(empty);

  const projects = useLiveQuery(() => db.projects.filter((p) => p.deletedAt === null).toArray(), [], [] as Project[]);
  const tasks = useLiveQuery(() => db.tasks.filter((t) => t.deletedAt === null).toArray(), [], []);
  const areas = useLiveQuery(() => db.areas.filter((a) => a.deletedAt === null).toArray(), [], []);

  const progressOf = (p: Project) => {
    if (p.progressMode === 'manual') return p.manualProgress ?? 0;
    const list = (tasks ?? []).filter((t) => t.projectId === p.id as string && t.status !== 'cancelled');
    if (list.length === 0) return 0;
    return Math.round((list.filter((t) => t.status === 'done').length / list.length) * 100);
  };

  const filtered = useMemo(() => (projects ?? [])
    .filter((p) => tab === 'active' ? p.status === 'active' : tab === 'done' ? p.status === 'done' : true)
    .filter((p) => !query.trim() || p.name.toLowerCase().includes(query.toLowerCase()) || p.description.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => b.updatedAt - a.updatedAt), [projects, tab, query]);

  function openCreate() { setEditing(null); setDraft(empty); setOpen(true); }
  function openEdit(p: Project) {
    setEditing(p);
    setDraft({ name: p.name, description: p.description, status: p.status, priority: p.priority, dueDateKey: p.dueDateKey ?? '', areaId: p.areaId ?? '', manualProgress: String(p.manualProgress ?? 0), progressMode: p.progressMode });
    setOpen(true);
  }

  async function save() {
    const name = draft.name.trim();
    if (!name) { notify('Informe um nome para o projeto.', 'error'); return; }
    const payload = {
      name, description: draft.description.trim(), status: draft.status, priority: draft.priority,
      dueDateKey: draft.dueDateKey || null, areaId: draft.areaId || null,
      progressMode: draft.progressMode,
      manualProgress: draft.progressMode === 'manual' ? Math.max(0, Math.min(100, Number(draft.manualProgress) || 0)) : null,
    };
    if (editing) {
      await updateEntity(db.projects, editing.id, payload, 'project');
      notify('Projeto atualizado.', 'success');
    } else {
      await createEntity(db.projects, { ...payload, goalId: null, startDateKey: null, orderIndex: String(Date.now()) }, 'project');
      notify('Projeto criado.', 'success');
    }
    setOpen(false);
  }

  async function remove(p: Project) {
    if (!window.confirm(`Excluir "${p.name}"? Ele irá para a Lixeira. As tarefas continuam existindo, mas ficam sem projeto.`)) return;
    await clearProjectReferences(p.id as string);
    await softDelete(db.projects, p.id as string, 'project');
    setOpen(false);
    notify('Projeto movido para a Lixeira.', 'success', { actionLabel: 'Desfazer', onAction: () => { void restoreEntity(db.projects, p.id, 'project'); } });
  }

  return (
    <div>
      <PageHeader eyebrow="Executar" title="Projetos" subtitle="Agrupe tarefas com um resultado claro. Progresso derivado, sem números inventados." actions={<Button variant="primary" icon={<Plus size={15} />} onClick={openCreate}>Novo projeto</Button>} />

      <Tabs value={tab} onChange={setTab} tabs={[
        { id: 'active', label: 'Ativos', count: (projects ?? []).filter((p) => p.status === 'active').length },
        { id: 'all', label: 'Todos', count: (projects ?? []).length },
        { id: 'done', label: 'Concluídos', count: (projects ?? []).filter((p) => p.status === 'done').length },
      ]} />

      <div className="toolbar">
        <SearchBox value={query} onChange={setQuery} placeholder="Buscar projetos…" />
        <span className="tiny" style={{ marginLeft: 'auto' }}>{filtered.length} projeto(s)</span>
      </div>

      {filtered.length === 0 ? (
        <Card><EmptyState icon="target" title="Nenhum projeto aqui" description="Um projeto conecta tarefas a um resultado. Crie um e adicione o primeiro passo." action={<Button variant="primary" size="sm" onClick={openCreate}>Criar projeto</Button>} /></Card>
      ) : (
        <div className="grid-3">
          {filtered.map((p) => {
            const area = (areas ?? []).find((a) => a.id as string === p.areaId);
            const count = (tasks ?? []).filter((t) => t.projectId === p.id as string && t.status !== 'cancelled');
            const done = count.filter((t) => t.status === 'done').length;
            return (
              <Card key={p.id as string} className="project-card">
                <div className="spread">
                  <Badge tone={p.status === 'active' ? 'violet' : p.status === 'done' ? 'green' : 'neutral'}>{statusLabel[p.status]}</Badge>
                  <Badge tone={p.priority === 'high' || p.priority === 'urgent' ? 'red' : 'neutral'}>{priorityLabel[p.priority]}</Badge>
                </div>
                <button style={{ background: 'transparent', border: 0, padding: 0, textAlign: 'left' }} onClick={() => openEdit(p)}>
                  <h3>{p.name}</h3>
                  <p>{p.description || 'Sem descrição.'}</p>
                </button>
                <div>
                  <div className="spread" style={{ fontSize: 11.5, color: 'var(--text-3)', marginBottom: 5 }}>
                    <span>{done}/{count.length} tarefas</span><span>{progressOf(p)}%</span>
                  </div>
                  <Progress value={progressOf(p)} label={`Progresso de ${p.name}`} />
                </div>
                <div className="project-meta">
                  <span>{area?.name ?? 'Sem área'}</span>
                  <span>{p.dueDateKey ? `prazo ${formatDate(p.dueDateKey)}` : 'sem prazo'}</span>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Editar projeto' : 'Novo projeto'} footer={
        <>
          {editing && <Button variant="danger" icon={<Trash2 size={14} />} onClick={() => remove(editing)}>Excluir</Button>}
          <Button variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button>
          <Button variant="primary" onClick={save}>{editing ? 'Salvar' : 'Criar projeto'}</Button>
        </>
      }>
        <Field label="Nome" htmlFor="project-name">
          <Input id="project-name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Ex.: Lançamento do portfólio" autoFocus />
        </Field>
        <Field label="Descrição"><Textarea value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} placeholder="Qual resultado define este projeto como concluído?" /></Field>
        <div className="grid-2">
          <Field label="Status"><Select value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value as ProjectStatus })}>{Object.entries(statusLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
          <Field label="Prioridade"><Select value={draft.priority} onChange={(e) => setDraft({ ...draft, priority: e.target.value as Priority })}>{Object.entries(priorityLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
          <Field label="Prazo"><Input type="date" value={draft.dueDateKey} onChange={(e) => setDraft({ ...draft, dueDateKey: e.target.value })} /></Field>
          <Field label="Área"><Select value={draft.areaId} onChange={(e) => setDraft({ ...draft, areaId: e.target.value })}><option value="">Sem área</option>{(areas ?? []).map((a) => <option key={a.id as string} value={a.id as string}>{a.name}</option>)}</Select></Field>
          <Field label="Modo de progresso"><Select value={draft.progressMode} onChange={(e) => setDraft({ ...draft, progressMode: e.target.value as 'tasks' | 'manual' })}><option value="tasks">Pelas tarefas</option><option value="manual">Manual</option></Select></Field>
          {draft.progressMode === 'manual' && <Field label="Progresso (%)"><Input type="number" min={0} max={100} value={draft.manualProgress} onChange={(e) => setDraft({ ...draft, manualProgress: e.target.value })} /></Field>}
        </div>
      </Modal>
    </div>
  );
}
