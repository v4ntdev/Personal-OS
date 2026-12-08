import { z } from 'zod';
import { addDays, dateKey, parseMoneyToMinor } from '../core';
import { db, type FinanceAccount, type StudySubject, type Task } from '../db';
import { clearAreaReferences, clearFinanceCategoryReferences, clearGoalReferences, clearProjectReferences, softDeletePage } from './relations';
import { createEntity, restoreEntity, softDelete, updateEntity } from '../repo';

const taskStatuses = ['inbox', 'todo', 'doing', 'blocked', 'done', 'cancelled'] as const;
const priorities = ['none', 'low', 'medium', 'high', 'urgent'] as const;
const projectStatuses = ['planned', 'active', 'paused', 'done', 'archived'] as const;
const goalStatuses = ['active', 'paused', 'achieved', 'missed', 'archived'] as const;

const dateInput = z.union([z.string().max(40), z.null()]).optional();
const numberInput = z.union([z.number(), z.string().max(40), z.null()]).optional();
const text = z.string().max(1000).nullable().optional();

const taskChanges = z.object({
  title: z.string().trim().min(1).max(240).optional(),
  description: z.string().max(4000).optional(),
  status: z.enum(taskStatuses).optional(),
  priority: z.enum(priorities).optional(),
  dueDateKey: dateInput,
  estimateMinutes: numberInput,
  project: text,
  area: text,
});

const subjectChanges = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  targetMinutesPerWeek: numberInput,
  color: text,
  area: text,
});

const projectChanges = z.object({
  name: z.string().trim().min(1).max(240).optional(),
  description: z.string().max(4000).optional(),
  status: z.enum(projectStatuses).optional(),
  priority: z.enum(priorities).optional(),
  dueDateKey: dateInput,
  manualProgress: numberInput,
  area: text,
});

const goalChanges = z.object({
  title: z.string().trim().min(1).max(240).optional(),
  description: z.string().max(4000).optional(),
  category: text,
  status: z.enum(goalStatuses).optional(),
  dueDateKey: dateInput,
  targetValue: numberInput,
  currentValue: numberInput,
  unit: text,
  area: text,
});

const areaChanges = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: text,
  icon: text,
  color: text,
});

const eventChanges = z.object({
  title: z.string().trim().min(1).max(240).optional(),
  description: z.string().max(4000).optional(),
  dateKey: dateInput,
  startTime: text,
  endTime: text,
  allDay: z.boolean().optional(),
  area: text,
});

const habitChanges = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  cadence: z.enum(['daily', 'weekly']).optional(),
  targetPerPeriod: numberInput,
  icon: text,
  area: text,
});

const financeChanges = z.object({
  description: z.string().trim().min(1).max(240).optional(),
  amount: numberInput,
  kind: z.enum(['income', 'expense']).optional(),
  dateKey: dateInput,
  account: text,
  category: text,
});

export const aiActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('task.create'),
    title: z.string().trim().min(1).max(240),
    description: z.string().max(4000).optional(),
    status: z.enum(taskStatuses).optional(),
    priority: z.enum(priorities).optional(),
    dueDateKey: dateInput,
    estimateMinutes: numberInput,
    project: text,
    area: text,
  }),
  z.object({ type: z.literal('task.update'), task: z.string().trim().min(1).max(240), changes: taskChanges }),
  z.object({ type: z.literal('task.delete'), task: z.string().trim().min(1).max(240) }),

  z.object({
    type: z.literal('study.subject.create'),
    name: z.string().trim().min(1).max(120),
    targetMinutesPerWeek: numberInput,
    color: text,
    area: text,
  }),
  z.object({ type: z.literal('study.subject.update'), subject: z.string().trim().min(1).max(120), changes: subjectChanges }),
  z.object({ type: z.literal('study.subject.delete'), subject: z.string().trim().min(1).max(120) }),
  z.object({
    type: z.literal('study.session.create'),
    subject: z.string().trim().min(1).max(120),
    minutes: numberInput,
    topic: text,
    date: dateInput,
    notes: text,
  }),
  z.object({
    type: z.literal('study.session.delete'),
    subject: z.string().trim().min(1).max(120),
    date: dateInput,
    topic: text,
  }),

  z.object({
    type: z.literal('finance.transaction.create'),
    description: z.string().trim().min(1).max(240),
    amount: numberInput,
    kind: z.enum(['income', 'expense']).optional(),
    dateKey: dateInput,
    account: text,
    category: text,
  }),
  z.object({
    type: z.literal('finance.transaction.update'),
    description: z.string().trim().min(1).max(240),
    dateKey: dateInput,
    changes: financeChanges,
  }),
  z.object({
    type: z.literal('finance.transaction.delete'),
    description: z.string().trim().min(1).max(240),
    dateKey: dateInput,
  }),
  z.object({
    type: z.literal('finance.account.create'),
    name: z.string().trim().min(1).max(120),
    openingBalance: numberInput,
    accountType: z.enum(['checking', 'savings', 'cash', 'credit', 'investment', 'other']).optional(),
  }),
  z.object({ type: z.literal('finance.account.delete'), account: z.string().trim().min(1).max(120) }),
  z.object({
    type: z.literal('finance.category.create'),
    name: z.string().trim().min(1).max(120),
    kind: z.enum(['income', 'expense']),
    color: text,
  }),
  z.object({
    type: z.literal('finance.category.delete'),
    category: z.string().trim().min(1).max(120),
    kind: z.enum(['income', 'expense']).optional(),
  }),

  z.object({
    type: z.literal('habit.create'),
    name: z.string().trim().min(1).max(120),
    cadence: z.enum(['daily', 'weekly']).optional(),
    targetPerPeriod: numberInput,
    icon: text,
    area: text,
  }),
  z.object({ type: z.literal('habit.update'), habit: z.string().trim().min(1).max(120), changes: habitChanges }),
  z.object({
    type: z.literal('habit.checkin'),
    habit: z.string().trim().min(1).max(120),
    dateKey: dateInput,
    value: numberInput,
  }),
  z.object({ type: z.literal('habit.delete'), habit: z.string().trim().min(1).max(120) }),

  z.object({
    type: z.literal('project.create'),
    name: z.string().trim().min(1).max(240),
    description: z.string().max(4000).optional(),
    status: z.enum(projectStatuses).optional(),
    priority: z.enum(priorities).optional(),
    dueDateKey: dateInput,
    manualProgress: numberInput,
    area: text,
  }),
  z.object({ type: z.literal('project.update'), project: z.string().trim().min(1).max(240), changes: projectChanges }),
  z.object({ type: z.literal('project.delete'), project: z.string().trim().min(1).max(240) }),

  z.object({
    type: z.literal('goal.create'),
    title: z.string().trim().min(1).max(240),
    description: z.string().max(4000).optional(),
    category: text,
    status: z.enum(goalStatuses).optional(),
    dueDateKey: dateInput,
    targetValue: numberInput,
    currentValue: numberInput,
    unit: text,
    area: text,
  }),
  z.object({ type: z.literal('goal.update'), goal: z.string().trim().min(1).max(240), changes: goalChanges }),
  z.object({ type: z.literal('goal.delete'), goal: z.string().trim().min(1).max(240) }),

  z.object({
    type: z.literal('area.create'),
    name: z.string().trim().min(1).max(120),
    description: text,
    icon: text,
    color: text,
  }),
  z.object({ type: z.literal('area.update'), area: z.string().trim().min(1).max(120), changes: areaChanges }),
  z.object({ type: z.literal('area.delete'), area: z.string().trim().min(1).max(120) }),

  z.object({
    type: z.literal('event.create'),
    title: z.string().trim().min(1).max(240),
    description: z.string().max(4000).optional(),
    dateKey: dateInput,
    startTime: text,
    endTime: text,
    allDay: z.boolean().optional(),
    area: text,
  }),
  z.object({ type: z.literal('event.update'), event: z.string().trim().min(1).max(240), dateKey: dateInput, changes: eventChanges }),
  z.object({ type: z.literal('event.delete'), event: z.string().trim().min(1).max(240), dateKey: dateInput }),

  z.object({
    type: z.literal('page.create'),
    title: z.string().trim().min(1).max(240),
    content: z.string().max(8000).optional(),
    area: text,
  }),
  z.object({
    type: z.literal('page.update'),
    page: z.string().trim().min(1).max(240),
    changes: z.object({
      title: z.string().trim().min(1).max(240).optional(),
      description: text,
      area: text,
    }),
  }),
  z.object({ type: z.literal('page.append'), page: z.string().trim().min(1).max(240), content: z.string().trim().min(1).max(8000) }),
  z.object({ type: z.literal('page.delete'), page: z.string().trim().min(1).max(240) }),
]);

export type AiAction = z.infer<typeof aiActionSchema>;

export type ActionResult = {
  type: string;
  ok: boolean;
  message: string;
};

export type ParsedAiResponse = {
  reply: string;
  actions: AiAction[];
  invalidActions: number;
};

export const AI_ACTION_PROTOCOL = `PROTOCOLO DE AÇÕES DO PERSONAL OS

Responda SEMPRE com um único objeto JSON válido, sem markdown e sem texto fora do JSON:
{"reply":"resposta em português","actions":[]}

- "reply": resposta curta e útil ao usuário. Pode usar quebras de linha dentro da string.
- "actions": lista de alterações a executar. Use [] quando o pedido for apenas uma pergunta/análise.
- Só crie ações quando o usuário pedir explicitamente para criar, alterar, concluir, registrar, marcar, excluir ou organizar algo.
- A aplicação valida e executa as ações em ordem. Exclusões pedem confirmação ao usuário.
- Nunca invente IDs. Use nomes exatamente como aparecem no contexto. Se houver ambiguidade, não execute: faça uma pergunta no "reply" e devolva "actions":[].
- Datas no formato YYYY-MM-DD. Valores monetários em reais (ex.: 35.90 ou "35,90").
- Para alterações, use o campo "changes" com apenas os campos que mudam.

AÇÕES DISPONÍVEIS

Tarefas:
{"type":"task.create","title":"...","description":"...","status":"inbox|todo|doing|blocked|done|cancelled","priority":"none|low|medium|high|urgent","dueDateKey":"YYYY-MM-DD","estimateMinutes":30,"project":"nome","area":"nome"}
{"type":"task.update","task":"título atual","changes":{"title":"...","description":"...","status":"...","priority":"...","dueDateKey":"YYYY-MM-DD","estimateMinutes":30,"project":"nome ou null","area":"nome ou null"}}
{"type":"task.delete","task":"título atual"}

Estudos:
{"type":"study.subject.create","name":"...","targetMinutesPerWeek":180,"color":"violet","area":"nome"}
{"type":"study.subject.update","subject":"nome atual","changes":{"name":"...","targetMinutesPerWeek":200,"area":"nome ou null"}}
{"type":"study.subject.delete","subject":"nome atual"}
{"type":"study.session.create","subject":"nome","minutes":45,"topic":"...","date":"YYYY-MM-DD","notes":"..."}
{"type":"study.session.delete","subject":"nome","date":"YYYY-MM-DD","topic":"..."}

Finanças:
{"type":"finance.transaction.create","description":"...","amount":35.90,"kind":"expense|income","dateKey":"YYYY-MM-DD","account":"nome","category":"nome"}
{"type":"finance.transaction.update","description":"descrição atual","dateKey":"YYYY-MM-DD opcional","changes":{"description":"...","amount":35.90,"kind":"expense|income","dateKey":"YYYY-MM-DD","account":"nome","category":"nome"}}
{"type":"finance.transaction.delete","description":"descrição atual","dateKey":"YYYY-MM-DD opcional"}
{"type":"finance.account.create","name":"...","openingBalance":0,"accountType":"checking|savings|cash|credit|investment|other"}
{"type":"finance.account.delete","account":"nome atual"}

Hábitos:
{"type":"habit.create","name":"...","cadence":"daily|weekly","targetPerPeriod":7,"icon":"flame","area":"nome"}
{"type":"habit.update","habit":"nome atual","changes":{"name":"...","cadence":"daily|weekly","targetPerPeriod":7,"area":"nome ou null"}}
{"type":"habit.checkin","habit":"nome","dateKey":"YYYY-MM-DD","value":1}
{"type":"habit.delete","habit":"nome atual"}

Projetos, metas, áreas:
{"type":"project.create","name":"...","description":"...","status":"planned|active|paused|done|archived","priority":"...","dueDateKey":"YYYY-MM-DD","manualProgress":0,"area":"nome"}
{"type":"project.update","project":"nome atual","changes":{"name":"...","status":"...","priority":"...","dueDateKey":"YYYY-MM-DD","manualProgress":0,"area":"nome ou null"}}
{"type":"project.delete","project":"nome atual"}
{"type":"goal.create","title":"...","description":"...","category":"...","status":"active|paused|achieved|missed|archived","dueDateKey":"YYYY-MM-DD","targetValue":100,"currentValue":0,"unit":"%","area":"nome"}
{"type":"goal.update","goal":"título atual","changes":{"title":"...","targetValue":100,"currentValue":10,"unit":"%","status":"...","dueDateKey":"YYYY-MM-DD","area":"nome ou null"}}
{"type":"goal.delete","goal":"título atual"}
{"type":"area.create","name":"...","description":"...","icon":"layers","color":"violet|blue|teal|green|amber|rose"}
{"type":"area.update","area":"nome atual","changes":{"name":"...","description":"...","icon":"layers","color":"..."}}
{"type":"area.delete","area":"nome atual"}

Calendário e páginas:
{"type":"event.create","title":"...","description":"...","dateKey":"YYYY-MM-DD","startTime":"09:00","endTime":"10:00","allDay":false,"area":"nome"}
{"type":"event.update","event":"título atual","dateKey":"data atual opcional","changes":{"title":"...","dateKey":"YYYY-MM-DD","startTime":"09:00","endTime":"10:00","allDay":false,"area":"nome ou null"}}
{"type":"event.delete","event":"título atual","dateKey":"data opcional"}
{"type":"page.create","title":"...","content":"texto inicial","area":"nome"}
{"type":"page.update","page":"título atual","changes":{"title":"...","description":"...","area":"nome ou null"}}
{"type":"page.append","page":"título atual","content":"texto a adicionar como bloco"}
{"type":"page.delete","page":"título atual"}`;

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function cleanText(value: string | null | undefined): string | null {
  const text = value?.trim();
  return text ? text : null;
}

function toNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;

  let raw = value.trim().replace(/\s/g, '').replace(/R\$/gi, '');
  if (!raw) return null;
  const negative = raw.startsWith('-');
  if (negative) raw = raw.slice(1);
  if (!/^\d[\d.,]*$/.test(raw)) return null;

  // Accept both 1.234,56 and 1,234.56 style inputs without turning invalid
  // text into zero (the old parser did that silently).
  if (raw.includes(',')) raw = raw.replace(/\./g, '').replace(',', '.');
  else if ((raw.match(/\./g)?.length ?? 0) > 1) raw = raw.replace(/\./g, '');

  const parsed = Number(`${negative ? '-' : ''}${raw}`);
  return Number.isFinite(parsed) ? parsed : null;
}

function toDateKey(value: unknown, fallback: string | null = null): string | null {
  if (typeof value !== 'string' || !value.trim()) return fallback;
  const raw = value.trim();
  const lower = normalize(raw);
  if (lower === 'hoje' || lower === 'today') return dateKey();
  if (lower === 'amanha' || lower === 'amanhã' || lower === 'tomorrow') return addDays(dateKey(), 1);
  if (lower === 'ontem' || lower === 'yesterday') return addDays(dateKey(), -1);
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const br = raw.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
  const ymd = iso ? [Number(iso[1]), Number(iso[2]), Number(iso[3])] : br ? [Number(br[3]), Number(br[2]), Number(br[1])] : null;
  if (ymd) {
    const y = ymd[0]!;
    const mo = ymd[1]!;
    const d = ymd[2]!;
    const dt = new Date(y, mo - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) {
      throw new Error(`Data inválida: ${raw}.`);
    }
    return `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return fallback;
  return dateKey(parsed);
}

function toMinor(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.round(value * 100);
  if (typeof value === 'string') return parseMoneyToMinor(value);
  return null;
}

function findByName<T>(rows: T[], query: string, getName: (row: T) => string, label: string): T | null {
  const needle = normalize(query);
  if (!needle) return null;
  const normalized = rows.map((row) => ({ row, name: normalize(getName(row)) }));
  const exact = normalized.filter((item) => item.name === needle);
  if (exact.length === 1) return exact[0]!.row;
  if (exact.length > 1) throw new Error(`Mais de um ${label} corresponde a "${query}". Seja mais específico.`);
  const partial = normalized.filter((item) => item.name.includes(needle));
  if (partial.length === 1) return partial[0]!.row;
  if (partial.length > 1) throw new Error(`Mais de um ${label} corresponde a "${query}". Seja mais específico.`);
  return null;
}

async function requireArea(query: string | null | undefined): Promise<{ id: string; name: string } | null> {
  const name = cleanText(query);
  if (!name) return null;
  const rows = await db.areas.filter((area) => area.deletedAt === null).toArray();
  const match = findByName(rows, name, (area) => area.name, 'área');
  if (!match) throw new Error(`Área "${name}" não encontrada.`);
  return { id: match.id, name: match.name };
}

async function requireProject(query: string | null | undefined): Promise<{ id: string; name: string } | null> {
  const name = cleanText(query);
  if (!name) return null;
  const rows = await db.projects.filter((project) => project.deletedAt === null).toArray();
  const match = findByName(rows, name, (project) => project.name, 'projeto');
  if (!match) throw new Error(`Projeto "${name}" não encontrado.`);
  return { id: match.id, name: match.name };
}

async function requireSubject(query: string | null | undefined): Promise<StudySubject> {
  const name = cleanText(query);
  if (!name) throw new Error('Informe a matéria.');
  const rows = await db.studySubjects.filter((subject) => subject.deletedAt === null).toArray();
  const match = findByName(rows, name, (subject) => subject.name, 'matéria');
  if (!match) throw new Error(`Matéria "${name}" não encontrada.`);
  return match;
}

async function requireHabit(query: string | null | undefined): Promise<{ id: string; name: string }> {
  const name = cleanText(query);
  if (!name) throw new Error('Informe o hábito.');
  const rows = await db.habits.filter((habit) => habit.deletedAt === null).toArray();
  const match = findByName(rows, name, (habit) => habit.name, 'hábito');
  if (!match) throw new Error(`Hábito "${name}" não encontrado.`);
  return { id: match.id, name: match.name };
}

async function requireTask(query: string | null | undefined): Promise<Task> {
  const name = cleanText(query);
  if (!name) throw new Error('Informe a tarefa.');
  const rows = await db.tasks.filter((task) => task.deletedAt === null).toArray();
  const match = findByName(rows, name, (task) => task.title, 'tarefa');
  if (!match) throw new Error(`Tarefa "${name}" não encontrada.`);
  return match;
}

async function requirePage(query: string | null | undefined) {
  const title = cleanText(query);
  if (!title) throw new Error('Informe a página.');
  const rows = await db.pages.filter((page) => page.deletedAt === null).toArray();
  const match = findByName(rows, title, (page) => page.title, 'página');
  if (!match) throw new Error(`Página "${title}" não encontrada.`);
  return match;
}

async function requireAccount(query: string | null | undefined, options?: { createIfMissing?: boolean }): Promise<FinanceAccount> {
  const createIfMissing = options?.createIfMissing ?? true;
  const name = cleanText(query);
  const rows = await db.financeAccounts.filter((account) => account.deletedAt === null && account.archivedAt === null).toArray();
  if (name) {
    const match = findByName(rows, name, (account) => account.name, 'conta');
    if (match) return match;
    if (!createIfMissing) throw new Error(`Conta "${name}" não encontrada.`);
    return createEntity(db.financeAccounts, {
      name,
      type: 'checking',
      currency: 'BRL',
      openingBalanceMinor: 0,
      archivedAt: null,
    }, 'financeAccount');
  }
  if (rows.length === 1) return rows[0]!;
  if (rows.length === 0) {
    if (!createIfMissing) throw new Error('Nenhuma conta financeira encontrada.');
    return createEntity(db.financeAccounts, {
      name: 'Carteira',
      type: 'cash',
      currency: 'BRL',
      openingBalanceMinor: 0,
      archivedAt: null,
    }, 'financeAccount');
  }
  throw new Error('Há mais de uma conta. Informe o nome da conta.');
}

async function requireCategory(query: string | null | undefined, kind: 'income' | 'expense'): Promise<{ id: string; name: string } | null> {
  const name = cleanText(query);
  if (!name) return null;
  const rows = await db.financeCategories.filter((category) => category.deletedAt === null && category.kind === kind).toArray();
  const match = findByName(rows, name, (category) => category.name, 'categoria');
  if (match) return { id: match.id, name: match.name };
  const created = await createEntity(db.financeCategories, { name, kind, color: null }, 'financeCategory');
  return { id: created.id, name: created.name };
}

async function resolveTransaction(description: string, dateValue?: unknown) {
  const date = toDateKey(dateValue);
  const rows = await db.financeTransactions
    .filter((transaction) => transaction.deletedAt === null && (!date || transaction.dateKey === date))
    .toArray();
  const match = findByName(rows, description, (transaction) => transaction.description, 'lançamento');
  if (!match) throw new Error(`Lançamento "${description}" não encontrado.`);
  return match;
}

function confirmDestructive(message: string): boolean {
  if (typeof window === 'undefined') return false;
  return window.confirm(message);
}

type ApplyOptions = { confirm?: (message: string) => boolean };

export async function applyAiActions(actions: AiAction[], options: ApplyOptions = {}): Promise<ActionResult[]> {
  const ask = options.confirm ?? confirmDestructive;
  const results: ActionResult[] = [];
  for (const action of actions) {
    try {
      const message = await applyAction(action, ask);
      results.push({ type: action.type, ok: true, message });
    } catch (error) {
      results.push({
        type: action.type,
        ok: false,
        message: error instanceof Error ? error.message : 'Não foi possível executar a ação.',
      });
    }
  }
  return results;
}

async function applyAction(action: AiAction, ask: (message: string) => boolean): Promise<string> {
  switch (action.type) {
    case 'task.create': {
      const project = await requireProject(action.project);
      const area = await requireArea(action.area);
      const dueDateKey = toDateKey(action.dueDateKey);
      const estimate = toNumber(action.estimateMinutes);
      const status = action.status ?? 'todo';
      const task = await createEntity(db.tasks, {
        title: action.title,
        description: action.description?.trim() ?? '',
        status,
        priority: action.priority ?? 'none',
        dueDateKey,
        startDateKey: null,
        completedAt: status === 'done' ? Date.now() : null,
        projectId: project?.id ?? null,
        areaId: area?.id ?? null,
        goalId: null,
        parentTaskId: null,
        orderIndex: String(Date.now()),
        estimateMinutes: estimate === null ? null : Math.max(0, Math.round(estimate)),
      }, 'task');
      return `Tarefa criada: ${task.title}${dueDateKey ? ` (prazo ${dueDateKey})` : ''}.`;
    }

    case 'task.update': {
      const task = await requireTask(action.task);
      const changes = action.changes;
      const patch: Partial<Pick<Task, 'title' | 'description' | 'status' | 'priority' | 'dueDateKey' | 'completedAt' | 'projectId' | 'areaId' | 'estimateMinutes'>> = {};
      if (changes.title !== undefined) patch.title = changes.title;
      if (changes.description !== undefined) patch.description = changes.description;
      if (changes.status !== undefined) {
        patch.status = changes.status;
        patch.completedAt = changes.status === 'done' ? (task.completedAt ?? Date.now()) : null;
      }
      if (changes.priority !== undefined) patch.priority = changes.priority;
      if ('dueDateKey' in changes) patch.dueDateKey = toDateKey(changes.dueDateKey);
      if ('estimateMinutes' in changes) {
        const value = toNumber(changes.estimateMinutes);
        patch.estimateMinutes = value === null ? null : Math.max(0, Math.round(value));
      }
      if ('project' in changes) {
        const project = await requireProject(changes.project);
        patch.projectId = project?.id ?? null;
      }
      if ('area' in changes) {
        const area = await requireArea(changes.area);
        patch.areaId = area?.id ?? null;
      }
      const updated = await updateEntity(db.tasks, task.id, patch, 'task');
      return `Tarefa atualizada: ${updated?.title ?? task.title}.`;
    }

    case 'task.delete': {
      const task = await requireTask(action.task);
      if (!ask(`Excluir a tarefa "${task.title}"?`)) return 'Exclusão da tarefa cancelada.';
      await softDelete(db.tasks, task.id, 'task');
      return `Tarefa excluída: ${task.title}.`;
    }

    case 'study.subject.create': {
      const existing = await db.studySubjects.filter((subject) => subject.deletedAt === null).toArray();
      if (findByName(existing, action.name, (subject) => subject.name, 'matéria')) {
        throw new Error(`Já existe uma matéria chamada "${action.name}".`);
      }
      const area = await requireArea(action.area);
      const target = toNumber(action.targetMinutesPerWeek);
      const subject = await createEntity(db.studySubjects, {
        name: action.name,
        color: cleanText(action.color) ?? 'violet',
        areaId: area?.id ?? null,
        targetMinutesPerWeek: target === null ? null : Math.max(0, Math.round(target)),
        archivedAt: null,
      }, 'studySubject');
      return `Matéria criada: ${subject.name}.`;
    }

    case 'study.subject.update': {
      const subject = await requireSubject(action.subject);
      const changes = action.changes;
      const patch: Partial<Pick<StudySubject, 'name' | 'color' | 'areaId' | 'targetMinutesPerWeek'>> = {};
      if (changes.name !== undefined) patch.name = changes.name;
      if ('color' in changes) patch.color = cleanText(changes.color);
      if ('targetMinutesPerWeek' in changes) {
        const target = toNumber(changes.targetMinutesPerWeek);
        patch.targetMinutesPerWeek = target === null ? null : Math.max(0, Math.round(target));
      }
      if ('area' in changes) {
        const area = await requireArea(changes.area);
        patch.areaId = area?.id ?? null;
      }
      const updated = await updateEntity(db.studySubjects, subject.id, patch, 'studySubject');
      return `Matéria atualizada: ${updated?.name ?? subject.name}.`;
    }

    case 'study.subject.delete': {
      const subject = await requireSubject(action.subject);
      if (!ask(`Excluir a matéria "${subject.name}" e as sessões vinculadas?`)) return 'Exclusão da matéria cancelada.';
      const linked = await db.studySessions
        .where('subjectId')
        .equals(subject.id)
        .filter((session) => session.deletedAt === null)
        .toArray();
      for (const session of linked) await softDelete(db.studySessions, session.id, 'studySession');
      await softDelete(db.studySubjects, subject.id, 'studySubject');
      return `Matéria excluída: ${subject.name}.`;
    }

    case 'study.session.create': {
      const subject = await requireSubject(action.subject);
      const minutes = toNumber(action.minutes);
      if (minutes === null || minutes <= 0) throw new Error('Informe uma duração válida em minutos.');
      const date = toDateKey(action.date, dateKey())!;
      const session = await createEntity(db.studySessions, {
        subjectId: subject.id,
        startAt: new Date(`${date}T12:00:00`).getTime(),
        minutes: Math.round(minutes),
        topic: cleanText(action.topic),
        notes: cleanText(action.notes),
      }, 'studySession');
      return `Sessão de ${session.minutes} min registrada em ${subject.name}.`;
    }

    case 'study.session.delete': {
      const subject = await requireSubject(action.subject);
      const date = toDateKey(action.date);
      const topic = cleanText(action.topic);
      const rows = await db.studySessions
        .where('subjectId')
        .equals(subject.id)
        .filter((session) => session.deletedAt === null
          && (!date || dateKey(new Date(session.startAt)) === date)
          && (!topic || normalize(session.topic ?? '').includes(normalize(topic))))
        .toArray();
      if (rows.length === 0) throw new Error('Sessão não encontrada.');
      if (rows.length > 1 && !date) throw new Error('Há várias sessões dessa matéria. Informe a data para excluir uma específica.');
      const session = rows.sort((a, b) => b.startAt - a.startAt)[0]!;
      if (!ask(`Excluir a sessão de ${session.minutes} min de ${subject.name}?`)) return 'Exclusão da sessão cancelada.';
      await softDelete(db.studySessions, session.id, 'studySession');
      return `Sessão excluída: ${subject.name}, ${session.minutes} min.`;
    }

    case 'finance.transaction.create': {
      const amountMinor = toMinor(action.amount);
      if (amountMinor === null || amountMinor <= 0) throw new Error('Informe um valor maior que zero.');
      const kind = action.kind ?? 'expense';
      const account = await requireAccount(action.account);
      const category = await requireCategory(action.category, kind);
      const date = toDateKey(action.dateKey, dateKey())!;
      const transaction = await createEntity(db.financeTransactions, {
        accountId: account.id,
        categoryId: category?.id ?? null,
        kind,
        amountMinor,
        currency: 'BRL',
        dateKey: date,
        description: action.description,
        tags: [],
      }, 'financeTransaction');
      return `Lançamento registrado: ${transaction.description} (${kind === 'income' ? 'entrada' : 'saída'}).`;
    }

    case 'finance.transaction.update': {
      const transaction = await resolveTransaction(action.description, action.dateKey);
      const changes = action.changes;
      const patch: {
        description?: string; amountMinor?: number; kind?: 'income' | 'expense' | 'transfer';
        dateKey?: string; accountId?: string; categoryId?: string | null;
      } = {};
      if (changes.description !== undefined) patch.description = changes.description;
      if ('amount' in changes) {
        const amountMinor = toMinor(changes.amount);
        if (amountMinor === null || amountMinor <= 0) throw new Error('Informe um valor maior que zero.');
        patch.amountMinor = amountMinor;
      }
      if (changes.kind !== undefined) patch.kind = changes.kind;
      if ('dateKey' in changes) patch.dateKey = toDateKey(changes.dateKey, transaction.dateKey) ?? transaction.dateKey;
      if ('account' in changes) patch.accountId = (await requireAccount(changes.account)).id;
      if ('category' in changes) {
        const kind: 'income' | 'expense' = (patch.kind ?? transaction.kind) === 'income' ? 'income' : 'expense';
        patch.categoryId = (await requireCategory(changes.category, kind))?.id ?? null;
      }
      const updated = await updateEntity(db.financeTransactions, transaction.id, patch, 'financeTransaction');
      return `Lançamento atualizado: ${updated?.description ?? transaction.description}.`;
    }

    case 'finance.transaction.delete': {
      const transaction = await resolveTransaction(action.description, action.dateKey);
      if (!ask(`Excluir o lançamento "${transaction.description}"?`)) return 'Exclusão do lançamento cancelada.';
      await softDelete(db.financeTransactions, transaction.id, 'financeTransaction');
      return `Lançamento excluído: ${transaction.description}.`;
    }

    case 'finance.account.create': {
      const existingAccounts = await db.financeAccounts.filter((account) => account.deletedAt === null).toArray();
      if (existingAccounts.some((account) => normalize(account.name) === normalize(action.name))) {
        throw new Error(`Já existe uma conta chamada "${action.name}".`);
      }
      const opening = toMinor(action.openingBalance) ?? 0;
      const account = await createEntity(db.financeAccounts, {
        name: action.name,
        type: action.accountType ?? 'checking',
        currency: 'BRL',
        openingBalanceMinor: opening,
        archivedAt: null,
      }, 'financeAccount');
      return `Conta criada: ${account.name}.`;
    }

    case 'finance.account.delete': {
      const account = await requireAccount(action.account, { createIfMissing: false });
      const linked = await db.financeTransactions.filter((tx) => tx.deletedAt === null && tx.accountId === account.id).count();
      if (linked > 0) {
        throw new Error(`Não é possível excluir a conta "${account.name}" porque existem ${linked} lançamento(s) vinculados. Reatribua ou exclua os lançamentos antes.`);
      }
      if (!ask(`Excluir a conta "${account.name}"?`)) return 'Exclusão da conta cancelada.';
      await softDelete(db.financeAccounts, account.id, 'financeAccount');
      return `Conta excluída: ${account.name}.`;
    }

    case 'finance.category.create': {
      const name = action.name.trim();
      const existing = await db.financeCategories.filter((c) => c.deletedAt === null && c.kind === action.kind).toArray();
      if (findByName(existing, name, (c) => c.name, 'categoria')) {
        throw new Error(`Já existe uma categoria chamada "${name}" (${action.kind === 'income' ? 'entrada' : 'saída'}).`);
      }
      const category = await createEntity(db.financeCategories, {
        name,
        kind: action.kind,
        color: cleanText(action.color),
      }, 'financeCategory');
      return `Categoria criada: ${category.name}.`;
    }

    case 'finance.category.delete': {
      const name = cleanText(action.category);
      if (!name) throw new Error('Informe a categoria.');
      const rows = await db.financeCategories.filter((c) => c.deletedAt === null && (!action.kind || c.kind === action.kind)).toArray();
      const match = findByName(rows, name, (c) => c.name, 'categoria');
      if (!match) throw new Error(`Categoria "${name}" não encontrada.`);
      const linked = await db.financeTransactions.filter((tx) => tx.deletedAt === null && tx.categoryId === match.id).count();
      const msg = linked
        ? `Excluir a categoria "${match.name}"? ${linked} lançamento(s) ficarão sem categoria.`
        : `Excluir a categoria "${match.name}"?`;
      if (!ask(msg)) return 'Exclusão da categoria cancelada.';
      await clearFinanceCategoryReferences(match.id);
      await softDelete(db.financeCategories, match.id, 'financeCategory');
      return `Categoria excluída: ${match.name}.`;
    }

    case 'habit.create': {
      const existingHabits = await db.habits.filter((habit) => habit.deletedAt === null).toArray();
      if (existingHabits.some((habit) => normalize(habit.name) === normalize(action.name))) {
        throw new Error(`Já existe um hábito chamado "${action.name}".`);
      }
      const area = await requireArea(action.area);
      const target = toNumber(action.targetPerPeriod) ?? 7;
      const habit = await createEntity(db.habits, {
        name: action.name,
        icon: cleanText(action.icon) ?? 'flame',
        color: 'violet',
        areaId: area?.id ?? null,
        cadence: action.cadence ?? 'daily',
        targetPerPeriod: Math.max(1, Math.round(target)),
        startDateKey: dateKey(),
        archivedAt: null,
      }, 'habit');
      return `Hábito criado: ${habit.name}.`;
    }

    case 'habit.update': {
      const habit = await requireHabit(action.habit);
      const changes = action.changes;
      const patch: { name?: string; cadence?: 'daily' | 'weekly'; targetPerPeriod?: number; icon?: string | null; areaId?: string | null } = {};
      if (changes.name !== undefined) patch.name = changes.name;
      if (changes.cadence !== undefined) patch.cadence = changes.cadence;
      if ('targetPerPeriod' in changes) {
        const target = toNumber(changes.targetPerPeriod);
        if (target !== null) patch.targetPerPeriod = Math.max(1, Math.round(target));
      }
      if ('icon' in changes) patch.icon = cleanText(changes.icon);
      if ('area' in changes) {
        const area = await requireArea(changes.area);
        patch.areaId = area?.id ?? null;
      }
      const updated = await updateEntity(db.habits, habit.id, patch, 'habit');
      return `Hábito atualizado: ${updated?.name ?? habit.name}.`;
    }

    case 'habit.checkin': {
      const habit = await requireHabit(action.habit);
      const date = toDateKey(action.dateKey, dateKey())!;
      const value = Math.max(1, Math.round(toNumber(action.value) ?? 1));
      const existing = await db.habitEntries.where('[habitId+dateKey]').equals([habit.id, date]).first();
      if (existing) {
        if (existing.deletedAt !== null) await restoreEntity(db.habitEntries, existing.id, 'habitEntry');
        await updateEntity(db.habitEntries, existing.id, { value }, 'habitEntry');
        return `Check-in atualizado: ${habit.name} em ${date}.`;
      }
      await createEntity(db.habitEntries, { habitId: habit.id, dateKey: date, value, note: null }, 'habitEntry');
      return `Check-in registrado: ${habit.name} em ${date}.`;
    }

    case 'habit.delete': {
      const habit = await requireHabit(action.habit);
      if (!ask(`Excluir o hábito "${habit.name}" e seus registros?`)) return 'Exclusão do hábito cancelada.';
      await db.habitEntries.where('habitId').equals(habit.id).delete();
      await softDelete(db.habits, habit.id, 'habit');
      return `Hábito excluído: ${habit.name}.`;
    }

    case 'project.create': {
      const existingProjects = await db.projects.filter((project) => project.deletedAt === null).toArray();
      if (existingProjects.some((project) => normalize(project.name) === normalize(action.name))) {
        throw new Error(`Já existe um projeto chamado "${action.name}".`);
      }
      const area = await requireArea(action.area);
      const progress = toNumber(action.manualProgress);
      const project = await createEntity(db.projects, {
        name: action.name,
        description: action.description?.trim() ?? '',
        status: action.status ?? 'active',
        priority: action.priority ?? 'medium',
        areaId: area?.id ?? null,
        goalId: null,
        startDateKey: null,
        dueDateKey: toDateKey(action.dueDateKey),
        progressMode: progress === null ? 'tasks' : 'manual',
        manualProgress: progress === null ? null : Math.max(0, Math.min(100, Math.round(progress))),
        orderIndex: String(Date.now()),
      }, 'project');
      return `Projeto criado: ${project.name}.`;
    }

    case 'project.update': {
      const project = await requireProject(action.project);
      if (!project) throw new Error('Projeto não encontrado.');
      const row = await db.projects.get(project.id);
      if (!row) throw new Error('Projeto não encontrado.');
      const changes = action.changes;
      const patch: { name?: string; description?: string; status?: typeof projectStatuses[number]; priority?: typeof priorities[number]; dueDateKey?: string | null; manualProgress?: number | null; progressMode?: 'tasks' | 'manual'; areaId?: string | null } = {};
      if (changes.name !== undefined) patch.name = changes.name;
      if (changes.description !== undefined) patch.description = changes.description;
      if (changes.status !== undefined) patch.status = changes.status;
      if (changes.priority !== undefined) patch.priority = changes.priority;
      if ('dueDateKey' in changes) patch.dueDateKey = toDateKey(changes.dueDateKey);
      if ('manualProgress' in changes) {
        const progress = toNumber(changes.manualProgress);
        patch.manualProgress = progress === null ? null : Math.max(0, Math.min(100, Math.round(progress)));
        patch.progressMode = progress === null ? 'tasks' : 'manual';
      }
      if ('area' in changes) {
        const area = await requireArea(changes.area);
        patch.areaId = area?.id ?? null;
      }
      const updated = await updateEntity(db.projects, row.id, patch, 'project');
      return `Projeto atualizado: ${updated?.name ?? row.name}.`;
    }

    case 'project.delete': {
      const project = await requireProject(action.project);
      if (!project) throw new Error('Projeto não encontrado.');
      if (!ask(`Excluir o projeto "${project.name}"? As tarefas continuam existindo, mas ficam sem projeto.`)) return 'Exclusão do projeto cancelada.';
      await clearProjectReferences(project.id);
      await softDelete(db.projects, project.id, 'project');
      return `Projeto excluído: ${project.name}.`;
    }

    case 'goal.create': {
      const area = await requireArea(action.area);
      const goal = await createEntity(db.goals, {
        title: action.title,
        description: action.description?.trim() ?? '',
        category: cleanText(action.category),
        status: action.status ?? 'active',
        areaId: area?.id ?? null,
        dueDateKey: toDateKey(action.dueDateKey),
        progressMode: 'manual',
        targetValue: toNumber(action.targetValue),
        currentValue: toNumber(action.currentValue),
        unit: cleanText(action.unit),
        orderIndex: String(Date.now()),
      }, 'goal');
      return `Meta criada: ${goal.title}.`;
    }

    case 'goal.update': {
      const rows = await db.goals.filter((goal) => goal.deletedAt === null).toArray();
      const match = findByName(rows, action.goal, (goal) => goal.title, 'meta');
      if (!match) throw new Error(`Meta "${action.goal}" não encontrada.`);
      const changes = action.changes;
      const patch: { title?: string; description?: string; category?: string | null; status?: typeof goalStatuses[number]; dueDateKey?: string | null; targetValue?: number | null; currentValue?: number | null; unit?: string | null; areaId?: string | null } = {};
      if (changes.title !== undefined) patch.title = changes.title;
      if (changes.description !== undefined) patch.description = changes.description;
      if ('category' in changes) patch.category = cleanText(changes.category);
      if (changes.status !== undefined) patch.status = changes.status;
      if ('dueDateKey' in changes) patch.dueDateKey = toDateKey(changes.dueDateKey);
      if ('targetValue' in changes) patch.targetValue = toNumber(changes.targetValue);
      if ('currentValue' in changes) patch.currentValue = toNumber(changes.currentValue);
      if ('unit' in changes) patch.unit = cleanText(changes.unit);
      if ('area' in changes) {
        const area = await requireArea(changes.area);
        patch.areaId = area?.id ?? null;
      }
      const updated = await updateEntity(db.goals, match.id, patch, 'goal');
      return `Meta atualizada: ${updated?.title ?? match.title}.`;
    }

    case 'goal.delete': {
      const rows = await db.goals.filter((goal) => goal.deletedAt === null).toArray();
      const match = findByName(rows, action.goal, (goal) => goal.title, 'meta');
      if (!match) throw new Error(`Meta "${action.goal}" não encontrada.`);
      if (!ask(`Excluir a meta "${match.title}"? Tarefas e projetos vinculados continuam existindo, mas ficam sem meta.`)) return 'Exclusão da meta cancelada.';
      await clearGoalReferences(match.id);
      await softDelete(db.goals, match.id, 'goal');
      return `Meta excluída: ${match.title}.`;
    }

    case 'area.create': {
      const existingAreas = await db.areas.filter((area) => area.deletedAt === null).toArray();
      if (existingAreas.some((area) => normalize(area.name) === normalize(action.name))) {
        throw new Error(`Já existe uma área chamada "${action.name}".`);
      }
      const area = await createEntity(db.areas, {
        name: action.name,
        icon: cleanText(action.icon) ?? 'layers',
        color: cleanText(action.color) ?? 'violet',
        description: cleanText(action.description),
        orderIndex: String(Date.now()),
        archivedAt: null,
      }, 'area');
      return `Área criada: ${area.name}.`;
    }

    case 'area.update': {
      const rows = await db.areas.filter((area) => area.deletedAt === null).toArray();
      const match = findByName(rows, action.area, (area) => area.name, 'área');
      if (!match) throw new Error(`Área "${action.area}" não encontrada.`);
      const changes = action.changes;
      const patch: { name?: string; description?: string | null; icon?: string | null; color?: string | null } = {};
      if (changes.name !== undefined) patch.name = changes.name;
      if ('description' in changes) patch.description = cleanText(changes.description);
      if ('icon' in changes) patch.icon = cleanText(changes.icon);
      if ('color' in changes) patch.color = cleanText(changes.color);
      const updated = await updateEntity(db.areas, match.id, patch, 'area');
      return `Área atualizada: ${updated?.name ?? match.name}.`;
    }

    case 'area.delete': {
      const rows = await db.areas.filter((area) => area.deletedAt === null).toArray();
      const match = findByName(rows, action.area, (area) => area.name, 'área');
      if (!match) throw new Error(`Área "${action.area}" não encontrada.`);
      if (!ask(`Excluir a área "${match.name}"? Os registros vinculados serão preservados, mas ficarão sem área.`)) return 'Exclusão da área cancelada.';
      await clearAreaReferences(match.id);
      await softDelete(db.areas, match.id, 'area');
      return `Área excluída: ${match.name}.`;
    }

    case 'event.create': {
      const area = await requireArea(action.area);
      const allDay = action.allDay ?? false;
      const startTime = allDay ? null : cleanText(action.startTime);
      const endTime = allDay ? null : cleanText(action.endTime);
      if (startTime && endTime && endTime < startTime) throw new Error('O horário final do evento não pode ser anterior ao início.');
      const event = await createEntity(db.events, {
        title: action.title,
        description: action.description?.trim() ?? '',
        dateKey: toDateKey(action.dateKey, dateKey())!,
        startTime,
        endTime,
        allDay,
        areaId: area?.id ?? null,
        location: null,
      }, 'event');
      return `Evento criado: ${event.title}.`;
    }

    case 'event.update': {
      const date = toDateKey(action.dateKey);
      const rows = await db.events.filter((event) => event.deletedAt === null && (!date || event.dateKey === date)).toArray();
      const match = findByName(rows, action.event, (event) => event.title, 'evento');
      if (!match) throw new Error(`Evento "${action.event}" não encontrado.`);
      const changes = action.changes;
      const patch: { title?: string; description?: string; dateKey?: string; startTime?: string | null; endTime?: string | null; allDay?: boolean; areaId?: string | null } = {};
      if (changes.title !== undefined) patch.title = changes.title;
      if (changes.description !== undefined) patch.description = changes.description;
      if ('dateKey' in changes) patch.dateKey = toDateKey(changes.dateKey, match.dateKey) ?? match.dateKey;
      if ('startTime' in changes) patch.startTime = cleanText(changes.startTime);
      if ('endTime' in changes) patch.endTime = cleanText(changes.endTime);
      if (changes.allDay !== undefined) patch.allDay = changes.allDay;
      if ('area' in changes) {
        const area = await requireArea(changes.area);
        patch.areaId = area?.id ?? null;
      }
      const updated = await updateEntity(db.events, match.id, patch, 'event');
      return `Evento atualizado: ${updated?.title ?? match.title}.`;
    }

    case 'event.delete': {
      const date = toDateKey(action.dateKey);
      const rows = await db.events.filter((event) => event.deletedAt === null && (!date || event.dateKey === date)).toArray();
      const match = findByName(rows, action.event, (event) => event.title, 'evento');
      if (!match) throw new Error(`Evento "${action.event}" não encontrado.`);
      if (!ask(`Excluir o evento "${match.title}"?`)) return 'Exclusão do evento cancelada.';
      await softDelete(db.events, match.id, 'event');
      return `Evento excluído: ${match.title}.`;
    }

    case 'page.create': {
      const area = await requireArea(action.area);
      const page = await createEntity(db.pages, {
        areaId: area?.id ?? null,
        parentPageId: null,
        kind: 'doc',
        title: action.title,
        icon: 'file-text',
        description: null,
        orderIndex: String(Date.now()),
        isFavorite: false,
        isPinned: false,
        archivedAt: null,
        blockCount: action.content?.trim() ? 1 : 0,
      }, 'page');
      if (action.content?.trim()) {
        await createEntity(db.blocks, {
          pageId: page.id,
          parentBlockId: null,
          type: 'paragraph',
          orderIndex: '001000',
          data: { text: action.content.trim() },
          collapsed: false,
        }, 'block');
      }
      return `Página criada: ${page.title}.`;
    }

    case 'page.update': {
      const page = await requirePage(action.page);
      const changes = action.changes;
      const patch: { title?: string; description?: string | null; areaId?: string | null } = {};
      if (changes.title !== undefined) patch.title = changes.title;
      if ('description' in changes) patch.description = cleanText(changes.description);
      if ('area' in changes) {
        const area = await requireArea(changes.area);
        patch.areaId = area?.id ?? null;
      }
      const updated = await updateEntity(db.pages, page.id, patch, 'page');
      return `Página atualizada: ${updated?.title ?? page.title}.`;
    }

    case 'page.append': {
      const page = await requirePage(action.page);
      const existing = await db.blocks.where('pageId').equals(page.id).filter((b) => b.deletedAt === null).toArray();
      const max = existing.reduce((m, b) => Math.max(m, Number.parseInt(b.orderIndex, 10) || 0), 0);
      const orderIndex = String(max + 1000).padStart(6, '0');
      await createEntity(db.blocks, {
        pageId: page.id,
        parentBlockId: null,
        type: 'paragraph',
        orderIndex,
        data: { text: action.content.trim() },
        collapsed: false,
      }, 'block');
      await updateEntity(db.pages, page.id, { blockCount: existing.length + 1 } as any, 'page');
      return `Conteúdo adicionado à página: ${page.title}.`;
    }

    case 'page.delete': {
      const page = await requirePage(action.page);
      if (!ask(`Excluir a página "${page.title}" e seus blocos?`)) return 'Exclusão da página cancelada.';
      await softDeletePage(page.id);
      return `Página excluída: ${page.title}.`;
    }
  }
}

export function parseAiResponse(raw: string): ParsedAiResponse {
  const text = raw.trim();
  if (!text) return { reply: '', actions: [], invalidActions: 0 };

  let parsed: unknown = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        parsed = JSON.parse(text.slice(start, end + 1));
      } catch {
        parsed = null;
      }
    }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { reply: text, actions: [], invalidActions: 0 };
  }

  const record = parsed as Record<string, unknown>;
  const hasProtocolShape = typeof record.reply === 'string' || typeof record.message === 'string' || Array.isArray(record.actions);
  if (!hasProtocolShape) return { reply: text, actions: [], invalidActions: 0 };

  const reply = typeof record.reply === 'string'
    ? record.reply.trim()
    : typeof record.message === 'string' ? record.message.trim() : '';

  const rawActions = Array.isArray(record.actions) ? record.actions : [];
  const actions: AiAction[] = [];
  let invalidActions = 0;
  for (const candidate of rawActions.slice(0, 20)) {
    const result = aiActionSchema.safeParse(candidate);
    if (result.success) actions.push(result.data);
    else invalidActions += 1;
  }

  return { reply: reply || text, actions, invalidActions };
}
export function describeAiAction(action: AiAction): string {
  switch (action.type) {
    case 'task.create': return `Criar tarefa "${action.title}"`;
    case 'task.update': return `Atualizar tarefa "${action.task}"`;
    case 'task.delete': return `Excluir tarefa "${action.task}"`;
    case 'study.subject.create': return `Criar matéria "${action.name}"`;
    case 'study.subject.update': return `Atualizar matéria "${action.subject}"`;
    case 'study.subject.delete': return `Excluir matéria "${action.subject}"`;
    case 'study.session.create': return `Registrar sessão de estudo (${action.minutes} min) em "${action.subject}"`;
    case 'study.session.delete': return `Excluir sessão de estudo em "${action.subject}"`;
    case 'finance.transaction.create': return `Registrar ${action.kind === 'income' ? 'receita' : 'despesa'} "${action.description}"`;
    case 'finance.transaction.update': return `Atualizar lançamento "${action.description}"`;
    case 'finance.transaction.delete': return `Excluir lançamento "${action.description}"`;
    case 'finance.account.create': return `Criar conta "${action.name}"`;
    case 'finance.account.delete': return `Excluir conta "${action.account}"`;
    case 'finance.category.create': return `Criar categoria "${action.name}" (${action.kind === 'income' ? 'entrada' : 'saída'})`;
    case 'finance.category.delete': return `Excluir categoria "${action.category}"`;
    case 'habit.create': return `Criar hábito "${action.name}"`;
    case 'habit.update': return `Atualizar hábito "${action.habit}"`;
    case 'habit.checkin': return `Marcar check-in em "${action.habit}"`;
    case 'habit.delete': return `Excluir hábito "${action.habit}"`;
    case 'project.create': return `Criar projeto "${action.name}"`;
    case 'project.update': return `Atualizar projeto "${action.project}"`;
    case 'project.delete': return `Excluir projeto "${action.project}"`;
    case 'goal.create': return `Criar meta "${action.title}"`;
    case 'goal.update': return `Atualizar meta "${action.goal}"`;
    case 'goal.delete': return `Excluir meta "${action.goal}"`;
    case 'area.create': return `Criar área "${action.name}"`;
    case 'area.update': return `Atualizar área "${action.area}"`;
    case 'area.delete': return `Excluir área "${action.area}"`;
    case 'event.create': return `Criar evento "${action.title}"`;
    case 'event.update': return `Atualizar evento "${action.event}"`;
    case 'event.delete': return `Excluir evento "${action.event}"`;
    case 'page.create': return `Criar página "${action.title}"`;
    case 'page.update': return `Atualizar página "${action.page}"`;
    case 'page.append': return `Adicionar conteúdo em "${action.page}"`;
    case 'page.delete': return `Excluir página "${action.page}"`;
    default: return 'Ação proposta';
  }
}
