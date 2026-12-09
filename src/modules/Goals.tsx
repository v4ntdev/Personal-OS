import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus, Trash2 } from 'lucide-react';
import { formatDate } from '../core';
import { db, type Goal } from '../db';
import { clearGoalReferences } from '../lib/relations';
import { createEntity, restoreEntity, softDelete, updateEntity } from '../repo';
import { useUi } from '../store';
import {
  Badge, Button, Card, EmptyState, Field, Input, Modal, PageHeader, Progress, SearchBox, Select, Tabs, Textarea,
} from '../ui';

const goalStatus = { active: 'Ativa', paused: 'Pausada', achieved: 'Alcançada', missed: 'Não alcançada', archived: 'Arquivada' } as const;
type GoalStatus = keyof typeof goalStatus;

type Draft = { title: string; description: string; category: string; status: GoalStatus; dueDateKey: string; areaId: string; targetValue: string; currentValue: string; unit: string };
const empty: Draft = { title: '', description: '', category: '', status: 'active', dueDateKey: '', areaId: '', targetValue: '100', currentValue: '0', unit: '%' };

export default function Goals() {
  const notify = useUi((s) => s.notify);
  const [tab, setTab] = useState<'active' | 'all' | 'achieved'>('active');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Goal | null>(null);
  const [draft, setDraft] = useState<Draft>(empty);

  const goals = useLiveQuery(() => db.goals.filter((g) => g.deletedAt === null).toArray(), [], [] as Goal[]);
  const areas = useLiveQuery(() => db.areas.filter((a) => a.deletedAt === null).toArray(), [], []);
  const tasks = useLiveQuery(() => db.tasks.filter((t) => t.deletedAt === null).toArray(), [], []);

  const progress = (g: Goal) => {
    if (g.targetValue && g.targetValue > 0) return Math.max(0, Math.min(100, Math.round(((g.currentValue ?? 0) / g.targetValue) * 100)));
    const linked = (tasks ?? []).filter((t) => t.goalId === g.id && t.status !== 'cancelled');
    if (linked.length === 0) return 0;
    return Math.round((linked.filter((t) => t.status === 'done').length / linked.length) * 100);
  };

  const filtered = useMemo(() => (goals ?? [])
    .filter((g) => tab === 'active' ? g.status === 'active' : tab === 'achieved' ? g.status === 'achieved' : true)
    .filter((g) => !query.trim() || g.title.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => (a.dueDateKey ?? '9999').localeCompare(b.dueDateKey ?? '9999')), [goals, tab, query]);

  function openCreate() { setEditing(null); setDraft(empty); setOpen(true); }
  function openEdit(g: Goal) {
    setEditing(g);
    setDraft({
      title: g.title, description: g.description, category: g.category ?? '', status: g.status,
      dueDateKey: g.dueDateKey ?? '', areaId: g.areaId ?? '',
      targetValue: String(g.targetValue ?? 100), currentValue: String(g.currentValue ?? 0), unit: g.unit ?? '%',
    });
    setOpen(true);
  }

  async function save() {
    const title = draft.title.trim();
    if (!title) { notify('Informe um título para a meta.', 'error'); return; }
    const targetValue = draft.targetValue.trim() ? Number(draft.targetValue) : null;
    const currentValue = draft.currentValue.trim() ? Number(draft.currentValue) : null;
    if ((targetValue !== null && !Number.isFinite(targetValue)) || (currentValue !== null && !Number.isFinite(currentValue))) {
      notify('Alvo e valor atual devem ser números válidos.', 'error');
      return;
    }
    const payload = {
      title, description: draft.description.trim(), category: draft.category.trim() || null,
      status: draft.status, dueDateKey: draft.dueDateKey || null, areaId: draft.areaId || null,
      targetValue, currentValue,
      unit: draft.unit.trim() || null,
    };
    if (editing) {
      await updateEntity(db.goals, editing.id, payload, 'goal');
      notify('Meta atualizada.', 'success');
    } else {
      await createEntity(db.goals, { ...payload, progressMode: 'manual', orderIndex: String(Date.now()) }, 'goal');
      notify('Meta criada.', 'success');
    }
    setOpen(false);
  }

  async function remove(g: Goal) {
    if (!window.confirm(`Excluir a meta "${g.title}"? Ela irá para a Lixeira. Tarefas e projetos vinculados continuam existindo, mas ficam sem meta.`)) return;
    await clearGoalReferences(g.id);
    await softDelete(db.goals, g.id, 'goal');
    setOpen(false);
    notify('Meta movida para a Lixeira.', 'success', { actionLabel: 'Desfazer', onAction: () => { void restoreEntity(db.goals, g.id, 'goal'); } });
  }

  return (
    <div>
      <PageHeader eyebrow="Executar" title="Metas" subtitle="Objetivos mensuráveis, com progresso explícito e sem promessas de resultado." actions={<Button variant="primary" icon={<Plus size={15} />} onClick={openCreate}>Nova meta</Button>} />

      <Tabs value={tab} onChange={setTab} tabs={[
        { id: 'active', label: 'Ativas', count: (goals ?? []).filter((g) => g.status === 'active').length },
        { id: 'all', label: 'Todas', count: (goals ?? []).length },
        { id: 'achieved', label: 'Alcançadas', count: (goals ?? []).filter((g) => g.status === 'achieved').length },
      ]} />

      <div className="toolbar"><SearchBox value={query} onChange={setQuery} placeholder="Buscar metas…" /></div>

      {filtered.length === 0 ? (
        <Card><EmptyState icon="goal" title="Nenhuma meta aqui" description="Metas dão direção. Defina um alvo claro e revise o progresso semanalmente." action={<Button variant="primary" size="sm" onClick={openCreate}>Criar meta</Button>} /></Card>
      ) : (
        <Card>
          {filtered.map((g) => {
            const area = (areas ?? []).find((a) => a.id === g.areaId);
            return (
              <div className="goal-row" key={g.id}>
                <button style={{ background: 'transparent', border: 0, textAlign: 'left', padding: 0 }} onClick={() => openEdit(g)}>
                  <div className="goal-title">{g.title}</div>
                  <div className="row-sub" style={{ marginTop: 4 }}>
                    {g.category && <Badge tone="neutral">{g.category}</Badge>}
                    {area && <span>· {area.name}</span>}
                    {g.dueDateKey && <span>· até {formatDate(g.dueDateKey)}</span>}
                  </div>
                  <div style={{ marginTop: 8, maxWidth: 520 }}><Progress value={progress(g)} label={`Progresso de ${g.title}`} /></div>
                </button>
                <div className="goal-values">
                  <strong>{progress(g)}%</strong>
                  <div>{g.currentValue ?? 0} / {g.targetValue ?? '—'} {g.unit ?? ''}</div>
                  <Badge tone={g.status === 'active' ? 'violet' : g.status === 'achieved' ? 'green' : 'neutral'}>{goalStatus[g.status]}</Badge>
                </div>
              </div>
            );
          })}
        </Card>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Editar meta' : 'Nova meta'} footer={
        <>
          {editing && <Button variant="danger" icon={<Trash2 size={14} />} onClick={() => remove(editing)}>Excluir</Button>}
          <Button variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button>
          <Button variant="primary" onClick={save}>{editing ? 'Salvar' : 'Criar meta'}</Button>
        </>
      }>
        <Field label="Título" htmlFor="goal-title"><Input id="goal-title" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="Ex.: Publicar o portfólio" autoFocus /></Field>
        <Field label="Descrição"><Textarea value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} placeholder="O que muda quando esta meta for alcançada?" /></Field>
        <div className="grid-2">
          <Field label="Categoria"><Input value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })} placeholder="Carreira, saúde…" /></Field>
          <Field label="Status"><Select value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value as GoalStatus })}>{Object.entries(goalStatus).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
          <Field label="Prazo"><Input type="date" value={draft.dueDateKey} onChange={(e) => setDraft({ ...draft, dueDateKey: e.target.value })} /></Field>
          <Field label="Área"><Select value={draft.areaId} onChange={(e) => setDraft({ ...draft, areaId: e.target.value })}><option value="">Sem área</option>{(areas ?? []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>
          <Field label="Alvo"><Input type="number" value={draft.targetValue} onChange={(e) => setDraft({ ...draft, targetValue: e.target.value })} /></Field>
          <Field label="Atual"><Input type="number" value={draft.currentValue} onChange={(e) => setDraft({ ...draft, currentValue: e.target.value })} /></Field>
          <Field label="Unidade"><Input value={draft.unit} onChange={(e) => setDraft({ ...draft, unit: e.target.value })} placeholder="%, livros, R$…" /></Field>
        </div>
      </Modal>
    </div>
  );
}
