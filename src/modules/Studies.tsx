import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Clock, Pencil, Plus, Trash2 } from 'lucide-react';
import { dateKey, formatDate, formatMinutes } from '../core';
import { db, type StudySession, type StudySubject } from '../db';
import { createEntity, softDelete, updateEntity } from '../repo';
import { restoreStudySubject, softDeleteStudySubject } from '../lib/relations';
import { useUi } from '../store';
import { Button, Card, EmptyState, Field, Input, Modal, PageHeader, Progress, Select } from '../ui';

type SessionDraft = { subjectId: string; minutes: string; topic: string; date: string };

const emptySession = (subjectId = ''): SessionDraft => ({
  subjectId,
  minutes: '30',
  topic: '',
  date: dateKey(),
});

export default function Studies() {
  const notify = useUi((s) => s.notify);
  const subjects = useLiveQuery(
    () => db.studySubjects.filter((s) => s.deletedAt === null && s.archivedAt === null).toArray(),
    [],
    [] as StudySubject[],
  );
  const sessions = useLiveQuery(
    () => db.studySessions.filter((s) => s.deletedAt === null).toArray(),
    [],
    [] as StudySession[],
  );

  const [subjectOpen, setSubjectOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<StudySubject | null>(null);
  const [subjectName, setSubjectName] = useState('');
  const [subjectTarget, setSubjectTarget] = useState('180');

  const [sessionOpen, setSessionOpen] = useState(false);
  const [editingSession, setEditingSession] = useState<StudySession | null>(null);
  const [draft, setDraft] = useState<SessionDraft>(emptySession());

  const orderedSessions = useMemo(
    () => [...(sessions ?? [])].sort((a, b) => b.startAt - a.startAt),
    [sessions],
  );
  const weekAgo = Date.now() - 7 * 86400000;
  const weekMinutes = orderedSessions
    .filter((s) => s.startAt >= weekAgo)
    .reduce((sum, s) => sum + s.minutes, 0);

  const bySubject = useMemo(() => (subjects ?? []).map((s) => {
    const mins = orderedSessions
      .filter((x) => x.subjectId === s.id && x.startAt >= weekAgo)
      .reduce((sum, x) => sum + x.minutes, 0);
    return { subject: s, mins };
  }), [subjects, orderedSessions, weekAgo]);

  function openSubjectCreate() {
    setEditingSubject(null);
    setSubjectName('');
    setSubjectTarget('180');
    setSubjectOpen(true);
  }

  function openSubjectEdit(subject: StudySubject) {
    setEditingSubject(subject);
    setSubjectName(subject.name);
    setSubjectTarget(subject.targetMinutesPerWeek === null ? '' : String(subject.targetMinutesPerWeek));
    setSubjectOpen(true);
  }

  function closeSubject() {
    setSubjectOpen(false);
    setEditingSubject(null);
  }

  async function saveSubject() {
    const name = subjectName.trim();
    if (!name) {
      notify('Informe o nome da matéria.', 'error');
      return;
    }
    const duplicate = (subjects ?? []).some(
      (subject) => subject.id !== editingSubject?.id && subject.name.trim().toLocaleLowerCase() === name.toLocaleLowerCase(),
    );
    if (duplicate) {
      notify('Já existe uma matéria com esse nome.', 'error');
      return;
    }

    const target = subjectTarget.trim() ? Math.floor(Number(subjectTarget)) : null;
    if (target !== null && (!Number.isFinite(target) || target < 0)) {
      notify('A meta semanal deve ser um número de minutos válido.', 'error');
      return;
    }

    const payload = {
      name,
      color: editingSubject?.color ?? 'violet',
      areaId: editingSubject?.areaId ?? null,
      targetMinutesPerWeek: target,
      archivedAt: null,
    };

    if (editingSubject) {
      await updateEntity(db.studySubjects, editingSubject.id, payload, 'studySubject');
      notify('Matéria atualizada.', 'success');
    } else {
      await createEntity(db.studySubjects, payload, 'studySubject');
      notify('Matéria criada.', 'success');
    }
    closeSubject();
  }

  async function removeSubject(subject: StudySubject) {
    if (!window.confirm(`Excluir a matéria "${subject.name}"? Ela e as sessões irão para a Lixeira.`)) return;
    await softDeleteStudySubject(subject.id);
    if (editingSubject?.id === subject.id) closeSubject();
    if (editingSession?.subjectId === subject.id) closeSession();
    notify('Matéria movida para a Lixeira.', 'success', { actionLabel: 'Desfazer', onAction: () => { void restoreStudySubject(subject.id); } });
  }

  function openSessionCreate() {
    setEditingSession(null);
    setDraft(emptySession(subjects?.[0]?.id ?? ''));
    setSessionOpen(true);
  }

  function openSessionEdit(session: StudySession) {
    setEditingSession(session);
    setDraft({
      subjectId: session.subjectId,
      minutes: String(session.minutes),
      topic: session.topic ?? '',
      date: dateKey(new Date(session.startAt)),
    });
    setSessionOpen(true);
  }

  function closeSession() {
    setSessionOpen(false);
    setEditingSession(null);
  }

  async function saveSession() {
    const minutes = Math.floor(Number(draft.minutes));
    if (!draft.subjectId) {
      notify('Selecione uma matéria.', 'error');
      return;
    }
    if (!Number.isFinite(minutes) || minutes <= 0) {
      notify('Informe uma duração maior que zero.', 'error');
      return;
    }

    const startAt = new Date(`${draft.date || dateKey()}T12:00:00`).getTime();
    const payload = {
      subjectId: draft.subjectId,
      startAt,
      minutes,
      topic: draft.topic.trim() || null,
      notes: editingSession?.notes ?? null,
    };

    if (editingSession) {
      await updateEntity(db.studySessions, editingSession.id, payload, 'studySession');
      notify('Sessão atualizada.', 'success');
    } else {
      await createEntity(db.studySessions, payload, 'studySession');
      notify('Sessão registrada.', 'success');
    }
    closeSession();
  }

  async function removeSession(id: string) {
    if (!window.confirm('Excluir esta sessão? Ela irá para a Lixeira.')) return;
    await softDelete(db.studySessions, id, 'studySession');
    closeSession();
    notify('Sessão movida para a Lixeira.', 'success', { actionLabel: 'Desfazer', onAction: () => { void import('../repo').then((m) => m.restoreEntity(db.studySessions, id, 'studySession')); } });
  }

  return (
    <div>
      <PageHeader
        eyebrow="Vida"
        title="Estudos"
        subtitle="Matérias, sessões e tempo real de estudo. Sem gamificação vazia — só acompanhamento honesto."
        actions={
          <>
            <Button variant="secondary" icon={<Plus size={15} />} onClick={openSubjectCreate}>Nova matéria</Button>
            <Button variant="primary" icon={<Plus size={15} />} onClick={openSessionCreate}>Registrar sessão</Button>
          </>
        }
        dataTour="studies"
      />

      <div className="stat-grid" style={{ marginBottom: 14 }}>
        <Card className="stat-card stat-violet"><div className="stat-top"><span className="stat-label">Esta semana</span></div><strong className="stat-value">{formatMinutes(weekMinutes)}</strong><span className="stat-hint">últimos 7 dias</span></Card>
        <Card className="stat-card stat-blue"><div className="stat-top"><span className="stat-label">Matérias</span></div><strong className="stat-value">{(subjects ?? []).length}</strong><span className="stat-hint">ativas</span></Card>
        <Card className="stat-card stat-green"><div className="stat-top"><span className="stat-label">Sessões</span></div><strong className="stat-value">{orderedSessions.length}</strong><span className="stat-hint">total registrado</span></Card>
        <Card className="stat-card stat-amber"><div className="stat-top"><span className="stat-label">Média por sessão</span></div><strong className="stat-value">{orderedSessions.length ? formatMinutes(Math.round(orderedSessions.reduce((s, x) => s + x.minutes, 0) / orderedSessions.length)) : 'â€”'}</strong></Card>
      </div>

      <div className="grid-2">
        <Card className="card-pad">
          <div className="section-header"><h2>Matérias</h2><span>progresso semanal</span></div>
          {bySubject.length === 0 ? <EmptyState icon="graduation-cap" title="Nenhuma matéria" description="Crie uma matéria e registre sessões para acompanhar seu tempo." action={<Button size="sm" onClick={openSubjectCreate}>Criar matéria</Button>} /> : bySubject.map(({ subject, mins }) => {
            const goal = subject.targetMinutesPerWeek ?? 0;
            const pct = goal > 0 ? Math.min(100, Math.round((mins / goal) * 100)) : 0;
            return (
              <div key={subject.id} style={{ padding: '10px 0', borderTop: '1px solid var(--border-1)' }}>
                <div className="spread" style={{ marginBottom: 6, gap: 8 }}>
                  <button
                    style={{ background: 'transparent', border: 0, padding: 0, color: 'inherit', font: 'inherit', fontSize: 13.5, fontWeight: 550, textAlign: 'left', cursor: 'pointer' }}
                    onClick={() => openSubjectEdit(subject)}
                    title="Editar matéria"
                  >
                    {subject.name}
                  </button>
                  <div className="row" style={{ gap: 4 }}>
                    <span className="tiny">{formatMinutes(mins)}{goal ? ` / ${formatMinutes(goal)}` : ''}</span>
                    <button className="icon-btn" aria-label={`Editar ${subject.name}`} title="Editar matéria" onClick={() => openSubjectEdit(subject)}><Pencil size={13} /></button>
                    <button className="icon-btn" aria-label={`Excluir ${subject.name}`} title="Excluir matéria" onClick={() => void removeSubject(subject)}><Trash2 size={13} /></button>
                  </div>
                </div>
                {goal > 0 && <Progress value={pct} label={subject.name} />}
              </div>
            );
          })}
        </Card>

        <Card>
          <div className="section-header" style={{ padding: '14px 16px 0' }}><h2>Sessões recentes</h2><span>{orderedSessions.length}</span></div>
          {orderedSessions.length === 0 ? <EmptyState title="Sem sessões" description="Registre o que você estudou. O tempo real vale mais que o planejado." /> : (
            <div className="list">{orderedSessions.slice(0, 12).map((s) => {
              const subject = (subjects ?? []).find((x) => x.id === s.subjectId);
              return (
                <div className="list-row" key={s.id} onClick={() => openSessionEdit(s)} style={{ cursor: 'pointer' }}>
                  <div className="result-icon"><Clock size={14} /></div>
                  <div className="row-main">
                    <div className="row-title">{subject?.name ?? 'Matéria'}</div>
                    <div className="row-sub"><span>{formatDate(dateKey(new Date(s.startAt)))}</span>{s.topic && <span>· {s.topic}</span>}</div>
                  </div>
                  <span className="mono" style={{ fontSize: 12.5 }}>{formatMinutes(s.minutes)}</span>
                  <button className="icon-btn" aria-label="Excluir sessão" onClick={(e) => { e.stopPropagation(); void removeSession(s.id); }}><Trash2 size={14} /></button>
                </div>
              );
            })}</div>
          )}
        </Card>
      </div>

      <Modal
        open={subjectOpen}
        onClose={closeSubject}
        title={editingSubject ? 'Editar matéria' : 'Nova matéria'}
        footer={
          <>
            {editingSubject && <Button variant="danger" icon={<Trash2 size={14} />} onClick={() => void removeSubject(editingSubject)}>Excluir</Button>}
            <Button variant="ghost" onClick={closeSubject}>Cancelar</Button>
            <Button variant="primary" onClick={() => void saveSubject()}>{editingSubject ? 'Salvar' : 'Criar'}</Button>
          </>
        }
      >
        <Field label="Nome"><Input value={subjectName} onChange={(e) => setSubjectName(e.target.value)} placeholder="Ex.: TypeScript" autoFocus onKeyDown={(e) => { if (e.key === 'Enter') void saveSubject(); }} /></Field>
        <Field label="Meta semanal (minutos)" hint="Deixe vazio para não definir uma meta."><Input type="number" min={0} value={subjectTarget} onChange={(e) => setSubjectTarget(e.target.value)} /></Field>
      </Modal>

      <Modal
        open={sessionOpen}
        onClose={closeSession}
        title={editingSession ? 'Editar sessão' : 'Registrar sessão'}
        footer={
          <div className="spread">
            <div>{editingSession && <Button variant="danger" icon={<Trash2 size={14} />} onClick={() => void removeSession(editingSession.id)}>Excluir</Button>}</div>
            <div className="row">
              <Button variant="ghost" onClick={closeSession}>Cancelar</Button>
              <Button variant="primary" onClick={() => void saveSession()}>Salvar</Button>
            </div>
          </div>
        }
      >
        <Field label="Matéria"><Select value={draft.subjectId} onChange={(e) => setDraft({ ...draft, subjectId: e.target.value })}><option value="">Selecione</option>{(subjects ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>
        <div className="grid-2">
          <Field label="Data"><Input type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} /></Field>
          <Field label="Minutos"><Input type="number" min={1} value={draft.minutes} onChange={(e) => setDraft({ ...draft, minutes: e.target.value })} /></Field>
        </div>
        <Field label="Tópico (opcional)"><Input value={draft.topic} onChange={(e) => setDraft({ ...draft, topic: e.target.value })} placeholder="O que foi estudado?" /></Field>
      </Modal>
    </div>
  );
}
