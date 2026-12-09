import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Archive, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { db, type Area } from '../db';
import { clearAreaReferences } from '../lib/relations';
import { createEntity, restoreEntity, softDelete, updateEntity } from '../repo';
import { useUi } from '../store';
import { Badge, Button, Card, DynIcon, EmptyState, Field, Input, Modal, PageHeader, Select, Tabs, Textarea } from '../ui';

type Draft = { name: string; description: string; icon: string; color: string };
const empty: Draft = { name: '', description: '', icon: 'layers', color: 'violet' };
const colors = [
  { value: 'violet', label: 'Violeta' }, { value: 'blue', label: 'Azul' },
  { value: 'teal', label: 'Verde-azulado' }, { value: 'green', label: 'Verde' },
  { value: 'amber', label: 'Âmbar' }, { value: 'rose', label: 'Rosa' },
];

export default function AreasPage() {
  const notify = useUi((s) => s.notify);
  const [tab, setTab] = useState<'active' | 'archived'>('active');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Area | null>(null);
  const [draft, setDraft] = useState<Draft>(empty);

  const areas = useLiveQuery(() => db.areas.filter((area) => area.deletedAt === null).toArray(), [], []);
  const tasks = useLiveQuery(() => db.tasks.filter((row) => row.deletedAt === null).toArray(), [], []);
  const projects = useLiveQuery(() => db.projects.filter((row) => row.deletedAt === null).toArray(), [], []);
  const goals = useLiveQuery(() => db.goals.filter((row) => row.deletedAt === null).toArray(), [], []);
  const pages = useLiveQuery(() => db.pages.filter((row) => row.deletedAt === null).toArray(), [], []);
  const habits = useLiveQuery(() => db.habits.filter((row) => row.deletedAt === null).toArray(), [], []);

  const visible = useMemo(() => (areas ?? [])
    .filter((area) => tab === 'active' ? area.archivedAt === null : area.archivedAt !== null)
    .sort((a, b) => a.orderIndex.localeCompare(b.orderIndex)), [areas, tab]);

  function openCreate() { setEditing(null); setDraft(empty); setOpen(true); }
  function openEdit(area: Area) {
    setEditing(area);
    setDraft({ name: area.name, description: area.description ?? '', icon: area.icon ?? 'layers', color: area.color ?? 'violet' });
    setOpen(true);
  }

  async function save() {
    const name = draft.name.trim();
    if (!name) { notify('Informe um nome para a área.', 'error'); return; }
    const duplicate = (areas ?? []).some((area) => area.id !== editing?.id && area.deletedAt === null && area.name.trim().toLocaleLowerCase() === name.toLocaleLowerCase());
    if (duplicate) { notify('Já existe uma área com esse nome.', 'error'); return; }
    const payload = { name, description: draft.description.trim() || null, icon: draft.icon.trim() || 'layers', color: draft.color };
    if (editing) {
      await updateEntity(db.areas, editing.id, payload, 'area');
      notify('Área atualizada.', 'success');
    } else {
      const orderIndex = String(((areas ?? []).length + 1) * 1000).padStart(6, '0');
      await createEntity(db.areas, { ...payload, orderIndex, archivedAt: null }, 'area');
      notify('Área criada.', 'success');
    }
    setOpen(false);
  }

  async function toggleArchive(area: Area) {
    const archivedAt = area.archivedAt === null ? Date.now() : null;
    await updateEntity(db.areas, area.id, { archivedAt }, 'area');
    notify(archivedAt ? 'Área arquivada. Seus registros foram preservados.' : 'Área restaurada.', 'success');
  }

  async function remove(area: Area) {
    if (!window.confirm(`Excluir a área "${area.name}"? Ela irá para a Lixeira. Os registros vinculados serão preservados, mas ficarão sem área.`)) return;
    const linked = await clearAreaReferences(area.id);
    await softDelete(db.areas, area.id, 'area');
    setOpen(false);
    notify(linked > 0 ? `Área movida para a Lixeira. ${linked} registro(s) ficaram sem área.` : 'Área movida para a Lixeira.', 'success', { actionLabel: 'Desfazer', onAction: () => { void restoreEntity(db.areas, area.id, 'area'); } });
  }

  function linkedCount(areaId: string) {
    return (tasks ?? []).filter((row) => row.areaId === areaId).length
      + (projects ?? []).filter((row) => row.areaId === areaId).length
      + (goals ?? []).filter((row) => row.areaId === areaId).length
      + (pages ?? []).filter((row) => row.areaId === areaId).length
      + (habits ?? []).filter((row) => row.areaId === areaId).length;
  }

  return (
    <div>
      <PageHeader
        eyebrow="Organizar"
        title="Áreas"
        subtitle="Crie e mantenha os contextos que organizam suas páginas, projetos, metas, tarefas e hábitos."
        actions={<Button variant="primary" icon={<Plus size={15} />} onClick={openCreate}>Nova área</Button>}
        dataTour="areas"
      />
      <Tabs value={tab} onChange={setTab} tabs={[
        { id: 'active', label: 'Ativas', count: (areas ?? []).filter((area) => area.archivedAt === null).length },
        { id: 'archived', label: 'Arquivadas', count: (areas ?? []).filter((area) => area.archivedAt !== null).length },
      ]} />

      {visible.length === 0 ? (
        <Card>
          <EmptyState
            icon="layers"
            title={tab === 'active' ? 'Seu workspace começa sem áreas' : 'Nenhuma área arquivada'}
            description={tab === 'active' ? 'Crie áreas para separar contextos como pessoal, trabalho, estudos ou qualquer organização que faça sentido para você.' : 'As áreas arquivadas aparecem aqui e podem ser restauradas quando quiser.'}
            action={tab === 'active' ? <Button size="sm" variant="primary" onClick={openCreate}>Criar primeira área</Button> : undefined}
          />
        </Card>
      ) : (
        <div className="area-grid">
          {visible.map((area) => (
            <Card key={area.id} className="area-card">
              <div className="area-card-head">
                <div className={`area-icon tone-${area.color ?? 'violet'}`}><DynIcon name={area.icon} size={18} /></div>
                <Badge tone={area.archivedAt ? 'neutral' : 'green'}>{area.archivedAt ? 'Arquivada' : 'Ativa'}</Badge>
              </div>
              <h2>{area.name}</h2>
              <p>{area.description || 'Sem descrição definida.'}</p>
              <div className="area-meta"><strong>{linkedCount(area.id)}</strong><span>registros vinculados</span></div>
              <div className="area-actions">
                <Button size="sm" variant="secondary" icon={<Pencil size={13} />} onClick={() => openEdit(area)}>Editar</Button>
                <Button size="sm" variant="ghost" icon={area.archivedAt ? <RotateCcw size={13} /> : <Archive size={13} />} onClick={() => void toggleArchive(area)}>{area.archivedAt ? 'Restaurar' : 'Arquivar'}</Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Editar área' : 'Criar área'} footer={
        <>
          {editing && <Button variant="danger" icon={<Trash2 size={14} />} onClick={() => void remove(editing)}>Excluir</Button>}
          <Button variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button>
          <Button variant="primary" onClick={() => void save()}>{editing ? 'Salvar alterações' : 'Criar área'}</Button>
        </>
      }>
        <Field label="Nome da área"><Input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Ex.: Pessoal, Trabalho, Criatividade…" autoFocus /></Field>
        <Field label="Descrição"><Textarea value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} placeholder="O que pertence a este contexto?" /></Field>
        <div className="grid-2">
          <Field label="Ícone (nome Lucide)"><Input value={draft.icon} onChange={(event) => setDraft({ ...draft, icon: event.target.value })} placeholder="layers" /></Field>
          <Field label="Cor"><Select value={draft.color} onChange={(event) => setDraft({ ...draft, color: event.target.value })}>{colors.map((color) => <option key={color.value} value={color.value}>{color.label}</option>)}</Select></Field>
        </div>
        <p className="tiny">Arquivar não apaga os registros vinculados. Excluir remove apenas a área; os itens continuam existindo sem área.</p>
      </Modal>
    </div>
  );
}
