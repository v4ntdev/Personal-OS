import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { RotateCcw, Trash2 } from 'lucide-react';
import { formatDate } from '../core';
import { db } from '../db';
import { hardDelete, restoreEntity } from '../repo';
import { hardDeleteDatabase, hardDeleteHabit, hardDeletePage, hardDeleteStudySubject, restoreDatabase, restoreHabit, restorePage, restoreStudySubject } from '../lib/relations';
import { useUi } from '../store';
import { Button, Card, EmptyState, PageHeader, SearchBox, Tabs } from '../ui';

type Kind = 'pages' | 'tasks' | 'projects' | 'goals' | 'habits' | 'events' | 'databases' | 'studySubjects' | 'studySessions' | 'areas' | 'financeTransactions' | 'financeAccounts';

type TrashRow = { id: string; kind: Kind; title: string; detail: string; deletedAt: number | null };

export default function TrashPage() {
  const notify = useUi((s) => s.notify);
  const [tab, setTab] = useState<Kind>('pages');
  const [q, setQ] = useState('');

  const pages = useLiveQuery(() => db.pages.filter((p) => p.deletedAt !== null).toArray(), [], []);
  const tasks = useLiveQuery(() => db.tasks.filter((t) => t.deletedAt !== null).toArray(), [], []);
  const projects = useLiveQuery(() => db.projects.filter((p) => p.deletedAt !== null).toArray(), [], []);
  const goals = useLiveQuery(() => db.goals.filter((g) => g.deletedAt !== null).toArray(), [], []);
  const habits = useLiveQuery(() => db.habits.filter((h) => h.deletedAt !== null).toArray(), [], []);
  const events = useLiveQuery(() => db.events.filter((e) => e.deletedAt !== null).toArray(), [], []);
  const databases = useLiveQuery(() => db.databases.filter((d) => d.deletedAt !== null).toArray(), [], []);
  const subjects = useLiveQuery(() => db.studySubjects.filter((s) => s.deletedAt !== null).toArray(), [], []);
  const studySessions = useLiveQuery(() => db.studySessions.filter((s) => s.deletedAt !== null).toArray(), [], []);
  const areas = useLiveQuery(() => db.areas.filter((a) => a.deletedAt !== null).toArray(), [], []);
  const financeTx = useLiveQuery(() => db.financeTransactions.filter((t) => t.deletedAt !== null).toArray(), [], []);
  const financeAccounts = useLiveQuery(() => db.financeAccounts.filter((a) => a.deletedAt !== null).toArray(), [], []);

  const rows: TrashRow[] = useMemo(() => {
    const query = q.trim().toLowerCase();
    const map: Record<Kind, TrashRow[]> = {
      pages: (pages ?? []).map((p) => ({ id: p.id, kind: 'pages', title: p.title || 'Sem título', detail: p.kind === 'note' ? 'Nota' : 'Página', deletedAt: p.deletedAt })),
      tasks: (tasks ?? []).map((t) => ({ id: t.id, kind: 'tasks', title: t.title || 'Sem título', detail: 'Tarefa', deletedAt: t.deletedAt })),
      projects: (projects ?? []).map((p) => ({ id: p.id, kind: 'projects', title: p.name || 'Sem nome', detail: 'Projeto', deletedAt: p.deletedAt })),
      goals: (goals ?? []).map((g) => ({ id: g.id, kind: 'goals', title: g.title || 'Sem título', detail: 'Meta', deletedAt: g.deletedAt })),
      habits: (habits ?? []).map((h) => ({ id: h.id, kind: 'habits', title: h.name || 'Sem nome', detail: 'Hábito', deletedAt: h.deletedAt })),
      events: (events ?? []).map((e) => ({ id: e.id, kind: 'events', title: e.title || 'Sem título', detail: `Evento · ${e.dateKey}`, deletedAt: e.deletedAt })),
      databases: (databases ?? []).map((d) => ({ id: d.id, kind: 'databases', title: d.name || 'Sem nome', detail: 'Database', deletedAt: d.deletedAt })),
      studySubjects: (subjects ?? []).map((s) => ({ id: s.id, kind: 'studySubjects', title: s.name || 'Sem nome', detail: 'Matéria', deletedAt: s.deletedAt })),
      studySessions: (studySessions ?? []).map((s) => ({ id: s.id, kind: 'studySessions', title: `${s.topic || 'Sessão de estudo'} · ${s.minutes} min`, detail: `Estudo · ${new Date(s.startAt).toLocaleDateString()}`, deletedAt: s.deletedAt })),
      areas: (areas ?? []).map((a) => ({ id: a.id, kind: 'areas', title: a.name || 'Sem nome', detail: 'Área', deletedAt: a.deletedAt })),
      financeTransactions: (financeTx ?? []).map((t) => ({ id: t.id, kind: 'financeTransactions', title: t.description || 'Sem descrição', detail: `Lançamento · ${t.dateKey}`, deletedAt: t.deletedAt })),
      financeAccounts: (financeAccounts ?? []).map((a) => ({ id: a.id, kind: 'financeAccounts', title: a.name || 'Sem nome', detail: 'Conta financeira', deletedAt: a.deletedAt })),
    };
    return (map[tab] ?? []).filter((r) => !query || r.title.toLowerCase().includes(query)).sort((a,b) => (b.deletedAt ?? 0) - (a.deletedAt ?? 0));
  }, [tab, q, pages, tasks, projects, goals, habits, events, databases, subjects, studySessions, areas, financeTx, financeAccounts]);

  async function restore(row: TrashRow) {
    try {
      if (row.kind === 'pages') await restorePage(row.id);
      else if (row.kind === 'tasks') await restoreEntity(db.tasks, row.id, 'task');
      else if (row.kind === 'projects') await restoreEntity(db.projects, row.id, 'project');
      else if (row.kind === 'goals') await restoreEntity(db.goals, row.id, 'goal');
      else if (row.kind === 'habits') await restoreHabit(row.id);
      else if (row.kind === 'events') await restoreEntity(db.events, row.id, 'event');
      else if (row.kind === 'databases') await restoreDatabase(row.id);
      else if (row.kind === 'studySubjects') await restoreStudySubject(row.id);
      else if (row.kind === 'studySessions') await restoreEntity(db.studySessions, row.id, 'studySession');
      else if (row.kind === 'areas') await restoreEntity(db.areas, row.id, 'area');
      else if (row.kind === 'financeTransactions') await restoreEntity(db.financeTransactions, row.id, 'financeTransaction');
      else if (row.kind === 'financeAccounts') await restoreEntity(db.financeAccounts, row.id, 'financeAccount');
      notify('Item restaurado.', 'success');
    } catch {
      notify('Não foi possível restaurar o item.', 'error');
    }
  }

  async function removeForever(row: TrashRow) {
    if (!window.confirm(`Excluir permanentemente "${row.title}"? Esta ação não pode ser desfeita.`)) return;
    try {
      if (row.kind === 'pages') await hardDeletePage(row.id);
      else if (row.kind === 'tasks') await hardDelete(db.tasks, row.id);
      else if (row.kind === 'projects') await hardDelete(db.projects, row.id);
      else if (row.kind === 'goals') await hardDelete(db.goals, row.id);
      else if (row.kind === 'habits') await hardDeleteHabit(row.id);
      else if (row.kind === 'events') await hardDelete(db.events, row.id);
      else if (row.kind === 'databases') await hardDeleteDatabase(row.id);
      else if (row.kind === 'studySubjects') await hardDeleteStudySubject(row.id);
      else if (row.kind === 'studySessions') await hardDelete(db.studySessions, row.id);
      else if (row.kind === 'areas') await hardDelete(db.areas, row.id);
      else if (row.kind === 'financeTransactions') await hardDelete(db.financeTransactions, row.id);
      else if (row.kind === 'financeAccounts') {
        const linked = await db.financeTransactions.where('accountId').equals(row.id).filter((t) => t.deletedAt === null).count();
        if (linked > 0) { notify(`Não é possível excluir esta conta: ${linked} lançamento(s) ainda vinculados.`, 'error'); return; }
        await hardDelete(db.financeAccounts, row.id);
      }
      notify('Item excluído permanentemente.', 'success');
    } catch {
      notify('Não foi possível excluir o item.', 'error');
    }
  }

  async function emptyCurrent() {
    if (rows.length === 0) return;
    if (!window.confirm(`Excluir permanentemente ${rows.length} item(ns) desta aba da Lixeira? Esta ação não pode ser desfeita.`)) return;
    try {
      for (const row of rows) {
        if (row.kind === 'pages') await hardDeletePage(row.id);
        else if (row.kind === 'tasks') await hardDelete(db.tasks, row.id);
        else if (row.kind === 'projects') await hardDelete(db.projects, row.id);
        else if (row.kind === 'goals') await hardDelete(db.goals, row.id);
        else if (row.kind === 'habits') await hardDeleteHabit(row.id);
        else if (row.kind === 'events') await hardDelete(db.events, row.id);
        else if (row.kind === 'databases') await hardDeleteDatabase(row.id);
        else if (row.kind === 'studySubjects') await hardDeleteStudySubject(row.id);
        else if (row.kind === 'studySessions') await hardDelete(db.studySessions, row.id);
        else if (row.kind === 'areas') await hardDelete(db.areas, row.id);
        else if (row.kind === 'financeTransactions') await hardDelete(db.financeTransactions, row.id);
        else if (row.kind === 'financeAccounts') {
          const linked = await db.financeTransactions.where('accountId').equals(row.id).filter((t) => t.deletedAt === null).count();
          if (linked > 0) { notify(`Conta "${row.title}" não foi excluída: ${linked} lançamento(s) ainda vinculados.`, 'error'); continue; }
          await hardDelete(db.financeAccounts, row.id);
        }
      }
      notify('Lixeira esvaziada nesta seção.', 'success');
    } catch {
      notify('Não foi possível esvaziar a lixeira.', 'error');
    }
  }

  const counts = {
    pages: (pages ?? []).length,
    tasks: (tasks ?? []).length,
    projects: (projects ?? []).length,
    goals: (goals ?? []).length,
    habits: (habits ?? []).length,
    events: (events ?? []).length,
    databases: (databases ?? []).length,
    studySubjects: (subjects ?? []).length,
    studySessions: (studySessions ?? []).length,
    areas: (areas ?? []).length,
    financeTransactions: (financeTx ?? []).length,
    financeAccounts: (financeAccounts ?? []).length,
  };

  return (
    <div>
      <PageHeader eyebrow="Sistema" title="Lixeira" subtitle="Itens excluídos ficam aqui até serem restaurados ou removidos permanentemente." />
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 16, flexWrap: 'wrap' }}>
        <Tabs tabs={[
          { id: 'pages', label: `Páginas (${counts.pages})` },
          { id: 'tasks', label: `Tarefas (${counts.tasks})` },
          { id: 'projects', label: `Projetos (${counts.projects})` },
          { id: 'goals', label: `Metas (${counts.goals})` },
          { id: 'habits', label: `Hábitos (${counts.habits})` },
          { id: 'events', label: `Eventos (${counts.events})` },
          { id: 'databases', label: `Databases (${counts.databases})` },
          { id: 'studySubjects', label: `Matérias (${counts.studySubjects})` },
          { id: 'studySessions', label: `Sessões (${counts.studySessions})` },
          { id: 'areas', label: `Áreas (${counts.areas})` },
          { id: 'financeTransactions', label: `Lançamentos (${counts.financeTransactions})` },
          { id: 'financeAccounts', label: `Contas (${counts.financeAccounts})` },
        ]} value={tab} onChange={(v) => setTab(v as Kind)} />
        <div style={{ marginLeft: 'auto', display:'flex', gap:8, alignItems:'center', flexWrap:'wrap' }}>
          <div style={{ minWidth: 220 }}><SearchBox value={q} onChange={setQ} placeholder="Buscar na lixeira..." /></div>
          <Button variant="ghost" icon={<Trash2 size={14} />} onClick={() => void emptyCurrent()} disabled={rows.length===0}>Esvaziar seção</Button>
        </div>
      </div>
      {rows.length === 0 ? (
        <EmptyState icon="trash-2" title="Nada na lixeira" description="Itens excluídos aparecem aqui para restauração." />
      ) : (
        <div className="stack" style={{ gap: 10 }}>
          {rows.map((row) => (
            <Card key={row.id} className="row-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'center' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 500 }}>{row.title}</div>
                  <div className="muted tiny">{row.detail}{row.deletedAt ? ` · excluído em ${formatDate(new Date(row.deletedAt).toISOString().slice(0,10))}` : ''}</div>
                </div>
                <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                  <Button variant="ghost" icon={<RotateCcw size={14} />} onClick={() => void restore(row)}>Restaurar</Button>
                  <Button variant="ghost" icon={<Trash2 size={14} />} onClick={() => void removeForever(row)}>Excluir</Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
