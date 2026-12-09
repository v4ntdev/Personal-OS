import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus, Trash2 } from 'lucide-react';
import { cx, dateKey, formatDate, formatMinor, parseMoneyToMinor } from '../core';
import { db, type FinanceAccount, type FinanceTransaction } from '../db';
import { createEntity, restoreEntity, softDelete, updateEntity } from '../repo';
import { useUi } from '../store';
import { Badge, Button, Card, EmptyState, Field, Input, Modal, PageHeader, Progress, SearchBox, Select, Tabs } from '../ui';

type Draft = { description: string; kind: 'income' | 'expense'; amount: string; dateKey: string; accountId: string; categoryId: string };
const empty = (accountId = ''): Draft => ({ description: '', kind: 'expense', amount: '', dateKey: dateKey(), accountId, categoryId: '' });

export default function Finance() {
  const notify = useUi((s) => s.notify);
  const [tab, setTab] = useState<'overview' | 'transactions'>('overview');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<FinanceTransaction | null>(null);
  const [draft, setDraft] = useState<Draft>(empty());
  const [accOpen, setAccOpen] = useState(false);
  const [accName, setAccName] = useState('');
  const [accBalance, setAccBalance] = useState('0');

  const accounts = useLiveQuery(() => db.financeAccounts.filter((a) => a.deletedAt === null && a.archivedAt === null).toArray(), [], [] as FinanceAccount[]);
  const categories = useLiveQuery(() => db.financeCategories.filter((c) => c.deletedAt === null).toArray(), [], []);
  const txs = useLiveQuery(async () => {
    const rows = await db.financeTransactions.filter((t) => t.deletedAt === null).toArray();
    return rows.sort((a, b) => b.dateKey.localeCompare(a.dateKey) || b.createdAt - a.createdAt);
  }, [], [] as FinanceTransaction[]);

  const totals = useMemo(() => {
    const txIncome = (txs ?? []).filter((t) => t.kind === 'income').reduce((s, t) => s + t.amountMinor, 0);
    const expense = (txs ?? []).filter((t) => t.kind === 'expense').reduce((s, t) => s + t.amountMinor, 0);
    const opening = (accounts ?? []).reduce((s, a) => s + a.openingBalanceMinor, 0);
    const income = txIncome + opening;
    return { income, expense, balance: income - expense };
  }, [txs, accounts]);

  const byCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of txs ?? []) {
      if (t.kind !== 'expense') continue;
      const key = t.categoryId ?? 'none';
      map.set(key, (map.get(key) ?? 0) + t.amountMinor);
    }
    return [...map.entries()].map(([id, amountMinor]) => ({ id, amountMinor, name: (categories ?? []).find((c) => c.id === id)?.name ?? 'Sem categoria' }))
      .sort((a, b) => b.amountMinor - a.amountMinor);
  }, [txs, categories]);
  const maxCat = Math.max(1, ...byCategory.map((c) => c.amountMinor));

  const filtered = (txs ?? []).filter((t) => !query.trim() || t.description.toLowerCase().includes(query.toLowerCase()));

  function openCreate() {
    setEditing(null);
    setDraft(empty((accounts ?? [])[0]?.id ?? ''));
    setOpen(true);
  }
  function openEdit(t: FinanceTransaction) {
    setEditing(t);
    setDraft({ description: t.description, kind: (t.kind === 'income' ? 'income' : 'expense') as 'income'|'expense', amount: (t.amountMinor/100).toFixed(2).replace('.',','), dateKey: t.dateKey, accountId: t.accountId, categoryId: t.categoryId ?? '' });
    setOpen(true);
  }

  async function save() {
    const amountMinor = parseMoneyToMinor(draft.amount);
    if (!draft.description.trim() || amountMinor === null || amountMinor <= 0 || !draft.accountId || !draft.dateKey) { notify('Preencha descrição, um valor válido, uma data e uma conta.', 'error'); return; }
    const payload = { accountId: draft.accountId, categoryId: draft.categoryId || null, kind: draft.kind, amountMinor, currency: 'BRL', dateKey: draft.dateKey, description: draft.description.trim(), tags: [] as string[] };
    if (editing) { await updateEntity(db.financeTransactions, editing.id, payload, 'financeTransaction'); notify('Lançamento atualizado.', 'success'); }
    else { await createEntity(db.financeTransactions, payload, 'financeTransaction'); notify('Lançamento registrado.', 'success'); }
    setOpen(false);
  }
  async function removeTx(t: FinanceTransaction) {
    if (!window.confirm(`Excluir lançamento "${t.description}"? Ele irá para a Lixeira.`)) return;
    await softDelete(db.financeTransactions, t.id, 'financeTransaction');
    setOpen(false);
    notify('Lançamento movido para a Lixeira.', 'success', { actionLabel: 'Desfazer', onAction: () => { void restoreEntity(db.financeTransactions, t.id, 'financeTransaction'); } });
  }



  async function removeAccount(a: FinanceAccount) {
    const linked = (txs ?? []).filter((t) => t.accountId === a.id).length;
    if (linked > 0) {
      notify(`Não é possível excluir "${a.name}" porque existem ${linked} lançamento(s) vinculados. Reatribua ou exclua os lançamentos antes.`, 'error');
      return;
    }
    if (!window.confirm(`Excluir conta "${a.name}"? Ela irá para a Lixeira.`)) return;
    await softDelete(db.financeAccounts, a.id, 'financeAccount');
    notify('Conta movida para a Lixeira.', 'success', { actionLabel: 'Desfazer', onAction: () => { void restoreEntity(db.financeAccounts, a.id, 'financeAccount'); } });
  }
  async function saveAccount() {
    const name = accName.trim();
    if (!name) { notify('Informe o nome da conta.', 'error'); return; }
    const opening = parseMoneyToMinor(accBalance);
    if (opening === null) { notify('Informe um saldo inicial válido.', 'error'); return; }
    await createEntity(db.financeAccounts, { name, type: 'checking', currency: 'BRL', openingBalanceMinor: opening, archivedAt: null }, 'financeAccount');
    setAccName(''); setAccBalance('0'); setAccOpen(false);
    notify('Conta criada.', 'success');
  }

  return (
    <div>
      <PageHeader
        eyebrow="Vida"
        title="Finanças"
        subtitle="Visibilidade clara de entradas, saídas e categorias. Valores em reais, salvos localmente."
        actions={<><Button variant="secondary" onClick={() => setAccOpen(true)}>Nova conta</Button><Button variant="primary" icon={<Plus size={15} />} onClick={openCreate}>Lançamento</Button></>}
        dataTour="finance"
      />

      <div className="finance-summary" style={{ marginBottom: 14 }}>
        <Card className="stat-card stat-green"><div className="stat-top"><span className="stat-label">Saldo estimado</span></div><strong className="stat-value">{formatMinor(totals.balance)}</strong><span className="stat-hint">abertura + entradas - saídas</span></Card>
        <Card className="stat-card stat-blue"><div className="stat-top"><span className="stat-label">Entradas</span></div><strong className="stat-value">{formatMinor(totals.income)}</strong><span className="stat-hint">inclui saldos iniciais</span></Card>
        <Card className="stat-card stat-amber"><div className="stat-top"><span className="stat-label">Saídas</span></div><strong className="stat-value">{formatMinor(totals.expense)}</strong><span className="stat-hint">total registrado</span></Card>
      </div>

      <Tabs value={tab} onChange={setTab} tabs={[{ id: 'overview', label: 'Visão geral' }, { id: 'transactions', label: 'Lançamentos', count: (txs ?? []).length }]} />

      {tab === 'overview' ? (
        <div className="grid-2">
          <Card className="card-pad">
            <div className="section-header"><h2>Por categoria</h2><span>despesas</span></div>
            {byCategory.length === 0 ? <p className="tiny">Sem despesas registradas.</p> : byCategory.map((c) => (
              <div className="category-bar" key={c.id}>
                <div className="spread"><span>{c.name}</span><span className="mono">{formatMinor(c.amountMinor)}</span></div>
                <Progress value={(c.amountMinor / maxCat) * 100} tone="amber" label={c.name} />
              </div>
            ))}
          </Card>
          <Card>
            <div className="section-header" style={{ padding: '14px 16px 0' }}><h2>Contas</h2><span>{(accounts ?? []).length}</span></div>
            {(accounts ?? []).length === 0 ? <EmptyState title="Nenhuma conta" description="Crie uma conta para começar a registrar lançamentos." action={<Button size="sm" onClick={() => setAccOpen(true)}>Criar conta</Button>} /> : (
              <div className="list">{(accounts ?? []).map((a) => {
                const bal = a.openingBalanceMinor + (txs ?? []).filter((t) => t.accountId === a.id).reduce((s, t) => s + (t.kind === 'income' ? t.amountMinor : -t.amountMinor), 0);
                return <div className="list-row" key={a.id}><div className="row-main"><div className="row-title">{a.name}</div><div className="row-sub">{a.type}</div></div><strong className={cx('mono', bal >= 0 ? 'money-pos' : 'money-neg')}>{formatMinor(bal)}</strong><button className="icon-btn" aria-label={`Excluir conta ${a.name}`} title="Excluir conta" onClick={() => void removeAccount(a)}><Trash2 size={14} /></button></div>;
              })}</div>
            )}
          </Card>
        </div>
      ) : (
        <Card>
          <div style={{ padding: '12px 16px' }}><SearchBox value={query} onChange={setQuery} placeholder="Buscar lançamentos…" /></div>
          {filtered.length === 0 ? <EmptyState title="Sem lançamentos" description="Registre uma entrada ou saída para acompanhar seu dinheiro." action={<Button size="sm" onClick={openCreate}>Novo lançamento</Button>} /> : (
            <div className="table-wrap"><table className="data-table"><thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Conta</th><th style={{ textAlign: 'right' }}>Valor</th><th></th></tr></thead><tbody>
              {filtered.map((t) => {
                const cat = (categories ?? []).find((c) => c.id === t.categoryId);
                const acc = (accounts ?? []).find((a) => a.id === t.accountId);
                return (
                  <tr key={t.id} className="row-click" onClick={() => openEdit(t)}>
                    <td className="tiny">{formatDate(t.dateKey)}</td>
                    <td><div className="cell-main">{t.description}</div></td>
                    <td><Badge tone={t.kind === 'income' ? 'green' : 'neutral'}>{cat?.name ?? t.kind}</Badge></td>
                    <td className="tiny">{acc?.name ?? '—'}</td>
                    <td style={{ textAlign: 'right' }} className={cx('mono', t.kind === 'income' ? 'money-pos' : 'money-neg')}>{t.kind === 'income' ? '+' : '-'}{formatMinor(t.amountMinor)}</td>
                    <td><button className="icon-btn" aria-label="Excluir lançamento" onClick={(e) => { e.stopPropagation(); removeTx(t); }}><Trash2 size={14} /></button></td>
                  </tr>
                );
              })}
            </tbody></table></div>
          )}
        </Card>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Editar lançamento' : 'Novo lançamento'} footer={<div className="spread"><div>{editing && <Button variant="danger" icon={<Trash2 size={14} />} onClick={() => removeTx(editing)}>Excluir</Button>}</div><div className="row"><Button variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button><Button variant="primary" onClick={save}>{editing ? 'Salvar' : 'Registrar'}</Button></div></div>}>
        <Field label="Descrição"><Input value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} placeholder="Ex.: Mercado" autoFocus /></Field>
        <div className="grid-2">
          <Field label="Tipo"><Select value={draft.kind} onChange={(e) => setDraft({ ...draft, kind: e.target.value as 'income' | 'expense', categoryId: '' })}><option value="expense">Saída</option><option value="income">Entrada</option></Select></Field>
          <Field label="Valor (R$)"><Input inputMode="decimal" value={draft.amount} onChange={(e) => setDraft({ ...draft, amount: e.target.value })} placeholder="0,00" /></Field>
          <Field label="Data"><Input type="date" value={draft.dateKey} onChange={(e) => setDraft({ ...draft, dateKey: e.target.value })} /></Field>
          <Field label="Conta"><Select value={draft.accountId} onChange={(e) => setDraft({ ...draft, accountId: e.target.value })}><option value="">Selecione</option>{(accounts ?? []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>
          <Field label="Categoria"><Select value={draft.categoryId} onChange={(e) => setDraft({ ...draft, categoryId: e.target.value })}><option value="">Sem categoria</option>{(categories ?? []).filter((c) => c.kind === draft.kind).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
        </div>
      </Modal>

      <Modal open={accOpen} onClose={() => setAccOpen(false)} title="Nova conta" footer={<><Button variant="ghost" onClick={() => setAccOpen(false)}>Cancelar</Button><Button variant="primary" onClick={saveAccount}>Criar conta</Button></>}>
        <Field label="Nome"><Input value={accName} onChange={(e) => setAccName(e.target.value)} placeholder="Conta principal" autoFocus /></Field>
        <Field label="Saldo inicial (R$)"><Input inputMode="decimal" value={accBalance} onChange={(e) => setAccBalance(e.target.value)} /></Field>
      </Modal>
    </div>
  );
}
