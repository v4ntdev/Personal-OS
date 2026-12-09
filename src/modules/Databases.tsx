import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus, Trash2 } from 'lucide-react';
import { db, type DatabaseDef, type DbRecord, type PropertyDef } from '../db';
import { createEntity, softDelete, updateEntity } from '../repo';
import { restoreDatabase, softDeleteDatabase } from '../lib/relations';
import { uid } from '../core';
import { useUi } from '../store';
import { Button, Card, EmptyState, Field, Input, Modal, PageHeader, Select } from '../ui';

type Draft = { name: string; description: string; propName: string; propType: PropertyDef['type'] };

export default function Databases() {
  const notify = useUi((s) => s.notify);
  const databases = useLiveQuery(() => db.databases.filter((d) => d.deletedAt === null && d.archivedAt === null).toArray(), [], [] as DatabaseDef[]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [openDb, setOpenDb] = useState(false);
  const [draft, setDraft] = useState<Draft>({ name: '', description: '', propName: 'Nome', propType: 'text' });
  const [recordDraft, setRecordDraft] = useState<Record<string, string>>({});
  const [openRec, setOpenRec] = useState(false);
  const [editingRecord, setEditingRecord] = useState<DbRecord | null>(null);

  const selected = (databases ?? []).find((d) => d.id === selectedId) ?? (databases ?? [])[0] ?? null;
  const records = useLiveQuery(() => selected ? db.dbRecords.where('databaseId').equals(selected.id).filter((r) => r.deletedAt === null).toArray() : Promise.resolve([] as DbRecord[]), [selected?.id], [] as DbRecord[]);

  async function createDb() {
    const name = draft.name.trim();
    if (!name) { notify('Informe um nome para a database.', 'error'); return; }
    const prop: PropertyDef = { id: uid(), name: draft.propName.trim() || 'Nome', type: draft.propType, options: [] };
    const dbDef = await createEntity(db.databases, { name, icon: 'database', description: draft.description.trim(), properties: [prop], archivedAt: null }, 'database');
    setOpenDb(false);
    setDraft({ name: '', description: '', propName: 'Nome', propType: 'text' });
    setSelectedId(dbDef.id);
    notify('Database criada.', 'success');
  }

  function openRecordCreate() {
    setEditingRecord(null);
    setRecordDraft({});
    setOpenRec(true);
  }

  function openRecordEdit(record: DbRecord) {
    setEditingRecord(record);
    setRecordDraft({ ...record.values });
    setOpenRec(true);
  }

  function closeRecord() {
    setOpenRec(false);
    setEditingRecord(null);
    setRecordDraft({});
  }

  async function saveRecord() {
    if (!selected) return;
    const dangerous = new Set(['__proto__', 'prototype', 'constructor']);
    if (Object.keys(recordDraft).some((k) => dangerous.has(k))) {
      notify('Nome de propriedade inválido.', 'error');
      return;
    }
    if (!Object.values(recordDraft).some((value) => value.trim())) {
      notify('Preencha ao menos uma propriedade do registro.', 'error');
      return;
    }
    if (editingRecord) {
      await updateEntity(db.dbRecords, editingRecord.id, { values: recordDraft }, 'dbRecord');
      notify('Registro atualizado.', 'success');
    } else {
      await createEntity(db.dbRecords, { databaseId: selected.id, values: recordDraft, orderIndex: String(Date.now()), archivedAt: null }, 'dbRecord');
      notify('Registro criado.', 'success');
    }
    closeRecord();
  }

  async function removeRecord(record: DbRecord) {
    if (!window.confirm('Excluir este registro? Ele irá para a Lixeira.')) return;
    await softDelete(db.dbRecords, record.id, 'dbRecord');
    if (editingRecord?.id === record.id) closeRecord();
    notify('Registro movido para a lixeira.', 'success', { actionLabel: 'Desfazer', onAction: () => { void import('../repo').then((m) => m.restoreEntity(db.dbRecords, record.id, 'dbRecord')); } });
  }

  async function removeDb(d: DatabaseDef) {
    if (!window.confirm(`Excluir a database "${d.name}"? Ela e seus registros irão para a Lixeira.`)) return;
    await softDeleteDatabase(d.id);
    if (selectedId === d.id) setSelectedId(null);
    notify('Database movida para a Lixeira.', 'success', { actionLabel: 'Desfazer', onAction: () => { void restoreDatabase(d.id); } });
  }

  const cols = selected?.properties ?? [];

  return (
    <div>
      <PageHeader eyebrow="Organizar" title="Databases" subtitle="Coleções estruturadas com propriedades. Simples por padrão, útil quando uma lista não basta." actions={<Button variant="primary" icon={<Plus size={15} />} onClick={() => setOpenDb(true)}>Nova database</Button>} />

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <Card>
          <div className="section-header" style={{ padding: '14px 16px 0' }}><h2>Suas databases</h2><span>{(databases ?? []).length}</span></div>
          {(databases ?? []).length === 0 ? <EmptyState title="Nenhuma database" description="Crie uma database para rastrear coleções estruturadas." action={<Button size="sm" onClick={() => setOpenDb(true)}>Criar database</Button>} /> : (
            <div className="list">{(databases ?? []).map((d) => (
              <button key={d.id} className="list-row" style={{ width: '100%', background: selected?.id === d.id ? 'var(--accent-soft)' : 'transparent', border: 0, borderTop: '1px solid var(--border-1)', textAlign: 'left', cursor: 'pointer' }} onClick={() => setSelectedId(d.id)}>
                <div className="row-main"><div className="row-title">{d.name}</div><div className="row-sub">{d.properties.length} propriedade(s) · {d.description || 'Sem descrição'}</div></div>
              </button>
            ))}</div>
          )}
        </Card>

        <Card>
          {!selected ? <EmptyState title="Selecione uma database" description="Escolha uma database à esquerda ou crie uma nova." /> : (
            <>
              <div className="spread" style={{ padding: '14px 16px 8px' }}>
                <div><h2 style={{ fontSize: 15, fontWeight: 600 }}>{selected.name}</h2><p className="tiny">{selected.description}</p></div>
                <div className="row"><Button size="sm" variant="secondary" icon={<Plus size={14} />} onClick={openRecordCreate}>Registro</Button><Button size="sm" variant="ghost" onClick={() => removeDb(selected)}><Trash2 size={14} /></Button></div>
              </div>
              {(records ?? []).length === 0 ? <EmptyState title="Sem registros" description="Adicione o primeiro registro." /> : (
                <div className="table-wrap"><table className="data-table"><thead><tr>{cols.map((c) => <th key={c.id}>{c.name}</th>)}<th></th></tr></thead><tbody>
                  {(records ?? []).map((r) => (
                    <tr key={r.id} className="row-click" onClick={() => openRecordEdit(r)}>
                      {cols.map((c) => {
                        const value = r.values[c.id];
                        const display = c.type === 'checkbox' ? (value === 'true' ? 'Sim' : 'Não') : value;
                        return <td key={c.id}>{display || <span className="tiny">â€”</span>}</td>;
                      })}
                      <td><button className="icon-btn" aria-label="Excluir registro" onClick={(e) => { e.stopPropagation(); void removeRecord(r); }}><Trash2 size={14} /></button></td>
                    </tr>
                  ))}
                </tbody></table></div>
              )}
            </>
          )}
        </Card>
      </div>

      <Modal open={openDb} onClose={() => setOpenDb(false)} title="Nova database" footer={<><Button variant="ghost" onClick={() => setOpenDb(false)}>Cancelar</Button><Button variant="primary" onClick={createDb}>Criar</Button></>}>
        <Field label="Nome"><Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Ex.: Leituras" autoFocus /></Field>
        <Field label="Descrição"><Input value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} placeholder="Para que serve?" /></Field>
        <div className="grid-2">
          <Field label="Primeira propriedade"><Input value={draft.propName} onChange={(e) => setDraft({ ...draft, propName: e.target.value })} /></Field>
          <Field label="Tipo"><Select value={draft.propType} onChange={(e) => setDraft({ ...draft, propType: e.target.value as PropertyDef['type'] })}><option value="text">Texto</option><option value="number">Número</option><option value="date">Data</option><option value="checkbox">Checkbox</option><option value="select">Seleção</option></Select></Field>
        </div>
      </Modal>

      <Modal open={openRec} onClose={closeRecord} title={editingRecord ? 'Editar registro' : 'Novo registro'} footer={
        <>
          {editingRecord && <Button variant="danger" icon={<Trash2 size={14} />} onClick={() => void removeRecord(editingRecord)}>Excluir</Button>}
          <Button variant="ghost" onClick={closeRecord}>Cancelar</Button>
          <Button variant="primary" onClick={() => void saveRecord()}>{editingRecord ? 'Salvar' : 'Criar'}</Button>
        </>
      }>
        {cols.map((c) => (
          <Field key={c.id} label={c.name}>
            {c.type === 'checkbox' ? (
              <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={recordDraft[c.id] === 'true'} onChange={(e) => setRecordDraft({ ...recordDraft, [c.id]: e.target.checked ? 'true' : 'false' })} /> Marcado</label>
            ) : (
              <Input type={c.type === 'number' ? 'number' : c.type === 'date' ? 'date' : 'text'} value={recordDraft[c.id] ?? ''} onChange={(e) => setRecordDraft({ ...recordDraft, [c.id]: e.target.value })} />
            )}
          </Field>
        ))}
      </Modal>
    </div>
  );
}

