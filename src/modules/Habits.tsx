import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Check, Flame, Plus, Trash2 } from 'lucide-react';
import { addDays, cx, dateKey, weekdayShort } from '../core';
import { db, type Habit } from '../db';
import { createEntity, restoreEntity, softDelete, updateEntity } from '../repo';
import { restoreHabit, softDeleteHabit } from '../lib/relations';
import { useUi } from '../store';
import { Badge, Button, Card, EmptyState, Field, Input, Modal, PageHeader, Select } from '../ui';

type Draft = { name: string; cadence: 'daily' | 'weekly'; targetPerPeriod: string; areaId: string; icon: string };
const empty: Draft = { name: '', cadence: 'daily', targetPerPeriod: '7', areaId: '', icon: 'flame' };

export default function Habits() {
  const notify = useUi((s) => s.notify);
  const today = dateKey();
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, -6 + i));
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Habit | null>(null);
  const [draft, setDraft] = useState<Draft>(empty);

  const habits = useLiveQuery(() => db.habits.filter((h) => h.deletedAt === null && h.archivedAt === null).toArray(), [], [] as Habit[]);
  const entries = useLiveQuery(() => db.habitEntries.filter((e) => e.deletedAt === null).toArray(), [], []);
  const areas = useLiveQuery(() => db.areas.filter((a) => a.deletedAt === null).toArray(), [], []);

  const stats = useMemo(() => (habits ?? []).map((h) => {
    const set = new Set((entries ?? []).filter((e) => e.habitId === h.id).map((e) => e.dateKey));
    let streak = 0;
    for (let i = 0; i < 60; i += 1) {
      const k = addDays(today, -i);
      if (set.has(k)) streak += 1;
      else if (i > 0) break;
    }
    const doneToday = set.has(today);
    const weekCount = days.filter((d) => set.has(d)).length;
    return { habit: h, doneToday, streak, weekCount, set };
  }), [habits, entries, today]);

  function openCreate() { setEditing(null); setDraft(empty); setOpen(true); }
  function openEdit(h: Habit) { setEditing(h); setDraft({ name: h.name, cadence: h.cadence, targetPerPeriod: String(h.targetPerPeriod), areaId: h.areaId ?? '', icon: h.icon ?? 'flame' }); setOpen(true); }

  async function save() {
    const name = draft.name.trim();
    if (!name) { notify('Informe um nome para o hábito.', 'error'); return; }
    const target = Math.floor(Number(draft.targetPerPeriod));
    if (!Number.isFinite(target) || target < 1) {
      notify('A meta por período deve ser pelo menos 1.', 'error');
      return;
    }
    const payload = { name, cadence: draft.cadence, targetPerPeriod: target, areaId: draft.areaId || null, icon: draft.icon || 'flame', color: 'violet' as const };
    if (editing) {
      await updateEntity(db.habits, editing.id, payload, 'habit');
      notify('Hábito atualizado.', 'success');
    } else {
      await createEntity(db.habits, { ...payload, startDateKey: today, archivedAt: null }, 'habit');
      notify('Hábito criado.', 'success');
    }
    setOpen(false);
  }

  async function toggle(habitId: string, day: string) {
    // The compound index is unique, so even a soft-deleted entry must be
    // restored instead of creating a duplicate check-in.
    const existing = await db.habitEntries.where('[habitId+dateKey]').equals([habitId, day]).first();
    if (existing) {
      if (existing.deletedAt === null) await softDelete(db.habitEntries, existing.id, 'habitEntry');
      else await restoreEntity(db.habitEntries, existing.id, 'habitEntry');
      return;
    }
    await createEntity(db.habitEntries, { habitId, dateKey: day, value: 1, note: null }, 'habitEntry');
  }

  async function archive(h: Habit) {
    if (!window.confirm(`Arquivar "${h.name}"?`)) return;
    await updateEntity(db.habits, h.id, { archivedAt: Date.now() }, 'habit');
    setOpen(false);
    notify('Hábito arquivado.', 'success');
  }

  async function remove(h: Habit) {
    if (!window.confirm(`Excluir "${h.name}" e seus registros? Ele irá para a Lixeira.`)) return;
    await softDeleteHabit(h.id);
    setOpen(false);
    notify('Hábito movido para a Lixeira.', 'success', { actionLabel: 'Desfazer', onAction: () => { void restoreHabit(h.id); } });
  }

  return (
    <div>
      <PageHeader eyebrow="Executar" title="Hábitos" subtitle="Consistência visível, sem culpa. Marque o dia feito e acompanhe a sequência." actions={<Button variant="primary" icon={<Plus size={15} />} onClick={openCreate}>Novo hábito</Button>} />

      <div className="stat-grid" style={{ marginBottom: 14 }}>
        <Card className="stat-card"><div className="stat-top"><span className="stat-label">Hábitos ativos</span></div><strong className="stat-value">{(habits ?? []).length}</strong></Card>
        <Card className="stat-card stat-green"><div className="stat-top"><span className="stat-label">Feitos hoje</span></div><strong className="stat-value">{stats.filter((s) => s.doneToday).length}</strong></Card>
        <Card className="stat-card stat-amber"><div className="stat-top"><span className="stat-label">Melhor sequência</span></div><strong className="stat-value">{Math.max(0, ...stats.map((s) => s.streak))}d</strong></Card>
        <Card className="stat-card stat-blue"><div className="stat-top"><span className="stat-label">Check-ins em 7 dias</span></div><strong className="stat-value">{stats.reduce((sum, s) => sum + s.weekCount, 0)}</strong></Card>
      </div>

      {stats.length === 0 ? (
        <Card><EmptyState icon="flame" title="Nenhum hábito ativo" description="Comece com um hábito pequeno o suficiente para caber em um dia ruim." action={<Button variant="primary" size="sm" onClick={openCreate}>Criar hábito</Button>} /></Card>
      ) : (
        <Card>
          <div className="list-row" style={{ fontSize: 10.5, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-3)', fontWeight: 650 }}>
            <div style={{ width: 220 }}>Hábito</div>
            <div style={{ flex: 1, display: 'flex', gap: 5 }}>{days.map((d) => <span key={d} style={{ width: 30, textAlign: 'center' }}>{weekdayShort(d)}</span>)}</div>
            <div style={{ width: 90, textAlign: 'right' }}>Sequência</div>
          </div>
          {stats.map(({ habit, doneToday, streak, set }) => (
            <div className="habit-row" key={habit.id}>
              <button style={{ background: 'transparent', border: 0, padding: 0, textAlign: 'left' }} onClick={() => openEdit(habit)}>
                <div className="habit-name"><div className="habit-dot"><Flame size={14} /></div><div><div>{habit.name}</div><div className="tiny">{habit.cadence === 'daily' ? 'Diário' : 'Semanal'} · meta {habit.targetPerPeriod}</div></div></div>
              </button>
              <div className="habit-cells">
                {days.map((d) => {
                  const done = set.has(d);
                  return (
                    <button key={d} className={cx('habit-cell', done && 'done', d === today && 'today')} aria-label={`${habit.name} ${d}`} onClick={() => toggle(habit.id, d)}>
                      {done ? <Check size={13} /> : weekdayShort(d)}
                    </button>
                  );
                })}
              </div>
              <div className="streak"><Flame size={14} style={{ color: streak > 0 ? 'var(--amber)' : 'var(--text-3)' }} />{streak} dia(s){doneToday && <Badge tone="green">hoje</Badge>}</div>
            </div>
          ))}
        </Card>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Editar hábito' : 'Novo hábito'} footer={
        <>
          {editing && <Button variant="ghost" onClick={() => archive(editing)}>Arquivar</Button>}
          {editing && <Button variant="danger" icon={<Trash2 size={14} />} onClick={() => remove(editing)}>Excluir</Button>}
          <Button variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button>
          <Button variant="primary" onClick={save}>{editing ? 'Salvar' : 'Criar hábito'}</Button>
        </>
      }>
        <Field label="Nome" htmlFor="habit-name"><Input id="habit-name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Ex.: Ler 20 minutos" autoFocus /></Field>
        <div className="grid-2">
          <Field label="Cadência"><Select value={draft.cadence} onChange={(e) => setDraft({ ...draft, cadence: e.target.value as 'daily' | 'weekly' })}><option value="daily">Diário</option><option value="weekly">Semanal</option></Select></Field>
          <Field label="Meta por período"><Input type="number" min={1} max={7} value={draft.targetPerPeriod} onChange={(e) => setDraft({ ...draft, targetPerPeriod: e.target.value })} /></Field>
          <Field label="Área"><Select value={draft.areaId} onChange={(e) => setDraft({ ...draft, areaId: e.target.value })}><option value="">Sem área</option>{(areas ?? []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>
        </div>
      </Modal>
    </div>
  );
}
