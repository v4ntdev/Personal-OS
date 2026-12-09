import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { cx, dateKey, formatDate, monthStart, parseDateKey } from '../core';
import { db, type CalendarEvent } from '../db';
import { createEntity, restoreEntity, softDelete, updateEntity } from '../repo';
import { useUi } from '../store';
import { Badge, Button, Card, EmptyState, Field, IconButton, Input, Modal, PageHeader, Select, Textarea } from '../ui';

type Draft = { title: string; description: string; dateKey: string; startTime: string; endTime: string; allDay: boolean; areaId: string };
const empty = (day?: string): Draft => ({ title: '', description: '', dateKey: day ?? dateKey(), startTime: '', endTime: '', allDay: false, areaId: '' });

export default function CalendarPage() {
  const notify = useUi((s) => s.notify);
  const [params, setParams] = useSearchParams();
  const [month, setMonth] = useState(() => monthStart());
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<CalendarEvent | null>(null);
  const [draft, setDraft] = useState<Draft>(empty());

  const events = useLiveQuery(() => db.events.filter((e) => e.deletedAt === null).toArray(), [], [] as CalendarEvent[]);
  const tasks = useLiveQuery(() => db.tasks.filter((t) => t.deletedAt === null && !!t.dueDateKey && !['done', 'cancelled'].includes(t.status)).toArray(), [], []);
  const areas = useLiveQuery(() => db.areas.filter((a) => a.deletedAt === null).toArray(), [], []);

  useEffect(() => {
    if (params.get('new') === '1') { setEditing(null); setDraft(empty()); setOpen(true); setParams({}, { replace: true }); }
  }, [params, setParams]);

  const monthLabel = month.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const start = new Date(first);
  const day = start.getDay();
  start.setDate(start.getDate() - ((day + 6) % 7));
  const cells = Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return dateKey(d);
  });
  const today = dateKey();

  const byDay = useMemo(() => {
    const map = new Map<string, { id: string; title: string; tone: string; onClick: () => void }[]>();
    for (const e of events ?? []) {
      const list = map.get(e.dateKey) ?? [];
      list.push({ id: e.id, title: e.startTime ? `${e.startTime} ${e.title}` : e.title, tone: 'violet', onClick: () => openEdit(e) });
      map.set(e.dateKey, list);
    }
    for (const t of tasks ?? []) {
      if (!t.dueDateKey) continue;
      const list = map.get(t.dueDateKey) ?? [];
      list.push({ id: `task-${t.id}`, title: `Tarefa: ${t.title}`, tone: t.dueDateKey < today ? 'amber' : 'blue', onClick: () => { window.location.hash = '#/tasks'; } });
      map.set(t.dueDateKey, list);
    }
    return map;
  }, [events, tasks, today]);

  function openCreate(dayKey?: string) { setEditing(null); setDraft(empty(dayKey)); setOpen(true); }
  function openEdit(e: CalendarEvent) {
    setEditing(e);
    setDraft({ title: e.title, description: e.description, dateKey: e.dateKey, startTime: e.startTime ?? '', endTime: e.endTime ?? '', allDay: e.allDay, areaId: e.areaId ?? '' });
    setOpen(true);
  }

  async function save() {
    const title = draft.title.trim();
    if (!title) { notify('Informe um título para o evento.', 'error'); return; }
    if (!draft.dateKey) { notify('Informe a data do evento.', 'error'); return; }
    if (!draft.allDay && draft.startTime && draft.endTime && draft.endTime < draft.startTime) {
      notify('O horário final não pode ser anterior ao início.', 'error');
      return;
    }
    const payload = { title, description: draft.description.trim(), dateKey: draft.dateKey, startTime: draft.allDay ? null : (draft.startTime || null), endTime: draft.allDay ? null : (draft.endTime || null), allDay: draft.allDay, areaId: draft.areaId || null, location: null };
    if (editing) { await updateEntity(db.events, editing.id, payload, 'event'); notify('Evento atualizado.', 'success'); }
    else { await createEntity(db.events, payload, 'event'); notify('Evento criado.', 'success'); }
    setOpen(false);
  }

  async function remove(e: CalendarEvent) {
    if (!window.confirm(`Excluir "${e.title}"? Ele irá para a Lixeira.`)) return;
    await softDelete(db.events, e.id, 'event');
    setOpen(false);
    notify('Evento movido para a Lixeira.', 'success', { actionLabel: 'Desfazer', onAction: () => { void restoreEntity(db.events, e.id, 'event'); } });
  }

  const upcoming = (events ?? []).filter((e) => e.dateKey >= today).sort((a, b) => (a.dateKey + (a.startTime ?? '')).localeCompare(b.dateKey + (b.startTime ?? ''))).slice(0, 6);

  return (
    <div>
      <PageHeader eyebrow="Executar" title="Calendário" subtitle="Eventos e prazos no mesmo lugar. Tarefas com prazo aparecem automaticamente." actions={<Button variant="primary" icon={<Plus size={15} />} onClick={() => openCreate()}>Novo evento</Button>} />

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <Card className="card-pad">
          <div className="calendar-head">
            <div className="calendar-title">{monthLabel}</div>
            <div className="row">
              <IconButton label="Mês anterior" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft size={16} /></IconButton>
              <Button variant="ghost" size="sm" onClick={() => setMonth(monthStart())}>Hoje</Button>
              <IconButton label="Próximo mês" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight size={16} /></IconButton>
            </div>
          </div>
          <div className="calendar-grid">
            {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((d) => <div className="calendar-dow" key={d}>{d}</div>)}
            {cells.map((k) => {
              const d = parseDateKey(k);
              const inMonth = d.getMonth() === month.getMonth();
              const items = byDay.get(k) ?? [];
              return (
                <div key={k} className={cx('calendar-cell', !inMonth && 'out', k === today && 'today')}>
                  <div className="calendar-day-number">{d.getDate()}</div>
                  {items.slice(0, 3).map((it) => (
                    <button key={it.id} className={cx('event-pill', it.tone)} onClick={it.onClick} style={{ border: 0, cursor: 'pointer' }}>{it.title}</button>
                  ))}
                  {items.length > 3 && <span className="calendar-more">+{items.length - 3} mais</span>}
                  <button className="day-add" onClick={() => openCreate(k)}>+ adicionar</button>
                </div>
              );
            })}
          </div>
        </Card>

        <Card>
          <div style={{ padding: '14px 16px 8px' }} className="section-header"><h2>Próximos eventos</h2><span>{upcoming.length}</span></div>
          {upcoming.length === 0 ? <EmptyState title="Agenda livre" description="Crie um evento ou adicione prazo em uma tarefa." /> : (
            <div className="list">
              {upcoming.map((e) => (
                <button key={e.id} className="list-row" style={{ width: '100%', background: 'transparent', border: 0, borderTop: '1px solid var(--border-1)', textAlign: 'left' }} onClick={() => openEdit(e)}>
                  <div className="row-main">
                    <div className="row-title">{e.title}</div>
                    <div className="row-sub"><span>{formatDate(e.dateKey, { weekday: 'short', day: '2-digit', month: 'short' })}</span>{e.startTime && <span>· {e.startTime}{e.endTime ? `–${e.endTime}` : ''}</span>}</div>
                  </div>
                  <Badge tone="violet">evento</Badge>
                </button>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Editar evento' : 'Novo evento'} footer={
        <>
          {editing && <Button variant="danger" icon={<Trash2 size={14} />} onClick={() => remove(editing)}>Excluir</Button>}
          <Button variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button>
          <Button variant="primary" onClick={save}>{editing ? 'Salvar' : 'Criar evento'}</Button>
        </>
      }>
        <Field label="Título" htmlFor="event-title"><Input id="event-title" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="Ex.: Reunião de planejamento" autoFocus /></Field>
        <Field label="Descrição"><Textarea value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></Field>
        <div className="grid-2">
          <Field label="Data"><Input type="date" value={draft.dateKey} onChange={(e) => setDraft({ ...draft, dateKey: e.target.value })} /></Field>
          <Field label="Área"><Select value={draft.areaId} onChange={(e) => setDraft({ ...draft, areaId: e.target.value })}><option value="">Sem área</option>{(areas ?? []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>
          <Field label="Início"><Input type="time" value={draft.startTime} disabled={draft.allDay} onChange={(e) => setDraft({ ...draft, startTime: e.target.value })} /></Field>
          <Field label="Fim"><Input type="time" value={draft.endTime} disabled={draft.allDay} onChange={(e) => setDraft({ ...draft, endTime: e.target.value })} /></Field>
        </div>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13 }}><input type="checkbox" checked={draft.allDay} onChange={(e) => setDraft({ ...draft, allDay: e.target.checked })} /> Dia inteiro</label>
      </Modal>
    </div>
  );
}
