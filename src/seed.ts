import { addDays, dateKey, isoWeek, newBase, now } from './core';
import { db, type Block, type Habit } from './db';

/** Settings that should persist across tour/demo resets. */
const PERSIST_SETTINGS = ['theme', 'observerEnabled', 'reportsEnabled', 'lastBackupAt', 'workspaceName'];

/** Chaves antigas que expunham backend/Brain e não devem sobreviver em backups. */
const PRIVATE_SETTING_KEYS = ['aiBrain', 'aiBrainVersion', 'aiProxyUrl', 'aiProvider'];

async function clearWorkspaceData(): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    for (const t of db.tables) await t.clear();
  });
}

function baseSettings(overrides: Record<string, unknown> = {}) {
  const defaults: Record<string, unknown> = {
    theme: 'dark',
    observerEnabled: true,
    lastBackupAt: 0,
    reportsEnabled: true,
    onboardingCompleted: true,
    tourCompleted: false,
    tourDemoActive: false,
  };
  return Object.entries({ ...defaults, ...overrides }).map(([key, value]) => ({ key, value }));
}

async function seedClean(preserve: Record<string, unknown> = {}): Promise<void> {
  const workspace = { ...newBase(), name: (preserve.workspaceName as string) || 'Meu Personal OS', icon: 'orbit', onboardingCompletedAt: null };
  // Estado inicial realmente vazio: somente workspace e preferências técnicas, sem áreas ou registros de exemplo.
  const settings = baseSettings({ ...preserve, tourDemoActive: false, tourCompleted: !!preserve.tourCompleted });
  await db.transaction('rw', db.tables, async () => {
    await db.workspaces.add(workspace);
    await db.settings.bulkPut(settings);
  });
}

async function seedDemo(preserve: Record<string, unknown> = {}): Promise<void> {
  const workspace = { ...newBase(), name: (preserve.workspaceName as string) || 'Meu Personal OS', icon: 'orbit', onboardingCompletedAt: now() };
  const areas = [
    { ...newBase(), name: 'Pessoal', icon: 'home', color: 'violet', description: 'Vida, rotina e projetos pessoais', orderIndex: '001000', archivedAt: null },
    { ...newBase(), name: 'Trabalho', icon: 'briefcase', color: 'blue', description: 'Entregas, carreira e foco', orderIndex: '002000', archivedAt: null },
    { ...newBase(), name: 'Estudos', icon: 'book-open', color: 'teal', description: 'Aprendizado contínuo', orderIndex: '003000', archivedAt: null },
    { ...newBase(), name: 'Finanças', icon: 'wallet', color: 'amber', description: 'Dinheiro e planejamento', orderIndex: '004000', archivedAt: null },
  ];
  const personal = areas[0]!; const work = areas[1]!; const studies = areas[2]!; const finance = areas[3]!;
  const today = dateKey();
  const pages = [
    { ...newBase(), areaId: personal.id, parentPageId: null, kind: 'doc' as const, title: 'Plano da semana', icon: 'sparkles', description: 'Exemplo de página', orderIndex: '001000', isFavorite: true, isPinned: true, archivedAt: null, blockCount: 3 },
    { ...newBase(), areaId: work.id, parentPageId: null, kind: 'note' as const, title: 'Ideias de projeto', icon: 'lightbulb', description: 'Capturas rápidas', orderIndex: '002000', isFavorite: false, isPinned: false, archivedAt: null, blockCount: 2 },
  ];
  const blocks: Block[] = [
    { ...newBase(), pageId: pages[0]!.id, parentBlockId: null, type: 'heading', orderIndex: '001000', data: { text: 'Plano da semana', level: 1 }, collapsed: false },
    { ...newBase(), pageId: pages[0]!.id, parentBlockId: null, type: 'checklist', orderIndex: '002000', data: { text: 'Revisar prioridades', checked: true }, collapsed: false },
    { ...newBase(), pageId: pages[0]!.id, parentBlockId: null, type: 'paragraph', orderIndex: '003000', data: { text: 'Este é um exemplo para o tour. Ao final, estes dados serão apagados.' }, collapsed: false },
    { ...newBase(), pageId: pages[1]!.id, parentBlockId: null, type: 'heading', orderIndex: '001000', data: { text: 'Ideias', level: 2 }, collapsed: false },
    { ...newBase(), pageId: pages[1]!.id, parentBlockId: null, type: 'paragraph', orderIndex: '002000', data: { text: 'Capturar, refinar e transformar em projeto.' }, collapsed: false },
  ];
  const projects = [
    { ...newBase(), name: 'Lançar portfólio', description: 'Exemplo de projeto', status: 'active' as const, priority: 'high' as const, areaId: work.id, goalId: null, startDateKey: addDays(today, -10), dueDateKey: addDays(today, 20), progressMode: 'tasks' as const, manualProgress: null, orderIndex: '001000' },
    { ...newBase(), name: 'Organizar rotina', description: 'Exemplo pessoal', status: 'active' as const, priority: 'medium' as const, areaId: personal.id, goalId: null, startDateKey: addDays(today, -5), dueDateKey: addDays(today, 30), progressMode: 'manual' as const, manualProgress: 45, orderIndex: '002000' },
  ];
  const goals = [
    { ...newBase(), title: 'Publicar 3 estudos de caso', description: 'Exemplo de meta', category: 'Carreira', status: 'active' as const, areaId: work.id, dueDateKey: addDays(today, 45), progressMode: 'manual' as const, targetValue: 3, currentValue: 1, unit: 'itens', orderIndex: '001000' },
    { ...newBase(), title: 'Ler 12 livros', description: 'Exemplo', category: 'Aprendizado', status: 'active' as const, areaId: studies.id, dueDateKey: addDays(today, 120), progressMode: 'manual' as const, targetValue: 12, currentValue: 4, unit: 'livros', orderIndex: '002000' },
  ];
  const tasks = [
    { ...newBase(), title: 'Revisar prioridades da semana', description: 'Exemplo', status: 'todo' as const, priority: 'high' as const, dueDateKey: today, startDateKey: null, completedAt: null, projectId: projects[1]!.id, areaId: personal.id, goalId: goals[1]!.id, parentTaskId: null, orderIndex: '001000', estimateMinutes: 25 },
    { ...newBase(), title: 'Escrever estudo de caso', description: '', status: 'doing' as const, priority: 'high' as const, dueDateKey: addDays(today, 2), startDateKey: null, completedAt: null, projectId: projects[0]!.id, areaId: work.id, goalId: goals[0]!.id, parentTaskId: null, orderIndex: '002000', estimateMinutes: 90 },
    { ...newBase(), title: 'Pagar conta de internet', description: '', status: 'todo' as const, priority: 'medium' as const, dueDateKey: addDays(today, -1), startDateKey: null, completedAt: null, projectId: null, areaId: finance.id, goalId: null, parentTaskId: null, orderIndex: '003000', estimateMinutes: 10 },
    { ...newBase(), title: 'Ler 20 páginas', description: '', status: 'done' as const, priority: 'low' as const, dueDateKey: today, startDateKey: null, completedAt: now() - 3600000, projectId: null, areaId: studies.id, goalId: goals[1]!.id, parentTaskId: null, orderIndex: '004000', estimateMinutes: 20 },
  ];
  const habits: Habit[] = [
    { ...newBase(), name: 'Beber água', icon: 'droplets', color: 'blue', areaId: personal?.id ?? null, cadence: 'daily', targetPerPeriod: 7, startDateKey: addDays(today, -14), archivedAt: null },
    { ...newBase(), name: 'Ler 20 minutos', icon: 'book-open', color: 'violet', areaId: studies?.id ?? null, cadence: 'daily', targetPerPeriod: 7, startDateKey: addDays(today, -14), archivedAt: null },
  ];
  const habitEntries = habits.flatMap((h, hi) => Array.from({ length: 5 }, (_, i) => i).filter((i) => (i + hi) % 2 === 0).map((i) => ({ ...newBase(), habitId: h.id, dateKey: addDays(today, -i), value: 1, note: null })));
  const events = [
    { ...newBase(), title: 'Planejamento semanal', description: 'Exemplo', dateKey: today, startTime: '09:00', endTime: '09:30', allDay: false, areaId: personal?.id ?? null, location: null },
    { ...newBase(), title: 'Reunião de projeto', description: '', dateKey: addDays(today, 2), startTime: '14:00', endTime: '15:00', allDay: false, areaId: work?.id ?? null, location: 'Online' },
  ];
  const financeAccounts = [
    { ...newBase(), name: 'Conta principal', type: 'checking' as const, currency: 'BRL', openingBalanceMinor: 250000, archivedAt: null },
    { ...newBase(), name: 'Carteira', type: 'cash' as const, currency: 'BRL', openingBalanceMinor: 15000, archivedAt: null },
  ];
  const financeCategories = [
    { ...newBase(), name: 'Salário', kind: 'income' as const, color: 'green' },
    { ...newBase(), name: 'Moradia', kind: 'expense' as const, color: 'violet' },
    { ...newBase(), name: 'Alimentação', kind: 'expense' as const, color: 'amber' },
    { ...newBase(), name: 'Transporte', kind: 'expense' as const, color: 'blue' },
  ];
  const month = today.slice(0, 7);
  const financeTransactions = [
    { ...newBase(), accountId: financeAccounts[0]!.id, categoryId: financeCategories[0]!.id, kind: 'income' as const, amountMinor: 500000, currency: 'BRL', dateKey: `${month}-05`, description: 'Salário', tags: [] },
    { ...newBase(), accountId: financeAccounts[0]!.id, categoryId: financeCategories[1]!.id, kind: 'expense' as const, amountMinor: 150000, currency: 'BRL', dateKey: `${month}-07`, description: 'Aluguel', tags: [] },
    { ...newBase(), accountId: financeAccounts[0]!.id, categoryId: financeCategories[2]!.id, kind: 'expense' as const, amountMinor: 32000, currency: 'BRL', dateKey: `${month}-10`, description: 'Mercado', tags: [] },
    { ...newBase(), accountId: financeAccounts[1]!.id, categoryId: financeCategories[3]!.id, kind: 'expense' as const, amountMinor: 2500, currency: 'BRL', dateKey: today, description: 'Ônibus', tags: [] },
  ];
  const studySubjects = [
    { ...newBase(), name: 'TypeScript', color: 'blue', areaId: studies?.id ?? null, targetMinutesPerWeek: 180, archivedAt: null },
    { ...newBase(), name: 'Inglês', color: 'teal', areaId: studies?.id ?? null, targetMinutesPerWeek: 120, archivedAt: null },
  ];
  const studySessions = [
    { ...newBase(), subjectId: studySubjects[0]!.id, startAt: now() - 86400000, minutes: 45, topic: 'Generics', notes: null },
    { ...newBase(), subjectId: studySubjects[1]!.id, startAt: now() - 2 * 86400000, minutes: 30, topic: 'Listening', notes: null },
  ];
  const week = isoWeek();
  const settings = baseSettings({ ...preserve, tourDemoActive: true, tourCompleted: false, weeklyReference: week.id });

  await db.transaction('rw', db.tables, async () => {
    await db.workspaces.add(workspace);
    await db.areas.bulkAdd(areas);
    await db.pages.bulkAdd(pages);
    await db.blocks.bulkAdd(blocks);
    await db.projects.bulkAdd(projects);
    await db.goals.bulkAdd(goals);
    await db.tasks.bulkAdd(tasks);
    await db.habits.bulkAdd(habits);
    await db.habitEntries.bulkAdd(habitEntries);
    await db.events.bulkAdd(events);
    await db.financeAccounts.bulkAdd(financeAccounts);
    await db.financeCategories.bulkAdd(financeCategories);
    await db.financeTransactions.bulkAdd(financeTransactions);
    await db.studySubjects.bulkAdd(studySubjects);
    await db.studySessions.bulkAdd(studySessions);
    await db.settings.bulkPut(settings);
  });
}

async function purgePrivateSettings(): Promise<void> {
  await db.settings.bulkDelete(PRIVATE_SETTING_KEYS);
}

export async function ensureSeed(): Promise<void> {
  const count = await db.workspaces.count();
  if (count > 0) {
    await purgePrivateSettings();
    return;
  }
  await seedClean();
}

export async function resetToCleanPreserveSettings(): Promise<void> {
  const preserve: Record<string, unknown> = {};
  for (const k of PERSIST_SETTINGS) {
    const row = await db.settings.get(k);
    if (row) preserve[k] = row.value;
  }
  await clearWorkspaceData();
  await seedClean({ ...preserve, tourCompleted: true });
  await purgePrivateSettings();
}

const TOUR_BACKUP_KEY = 'tourBackup';
const TOUR_TABLES = db.tables.map((table) => table.name).filter((name) => name !== 'settings');

export async function startTourDemo(): Promise<void> {
  const existing = await db.settings.get(TOUR_BACKUP_KEY);
  if (existing) return;

  const snapshot: Record<string, unknown[]> = {};
  for (const name of TOUR_TABLES) {
    snapshot[name] = await (db as unknown as Record<string, { toArray: () => Promise<unknown[]> }>)[name]!.toArray();
  }
  const savedSettings = await db.settings.toArray();
  snapshot.settings = savedSettings.filter((row) => row.key !== TOUR_BACKUP_KEY);

  const preserve: Record<string, unknown> = {};
  for (const key of PERSIST_SETTINGS) {
    const row = savedSettings.find((item) => item.key === key);
    if (row) preserve[key] = row.value;
  }

  await clearWorkspaceData();
  await seedDemo(preserve);
  await db.settings.put({ key: TOUR_BACKUP_KEY, value: snapshot });
}

export async function finishTourDemo(): Promise<void> {
  const backupRow = await db.settings.get(TOUR_BACKUP_KEY);
  const snapshot = backupRow?.value as Record<string, unknown[]> | undefined;

  if (snapshot) {
    await db.transaction('rw', db.tables, async () => {
      for (const table of db.tables) await table.clear();
      for (const [name, rows] of Object.entries(snapshot)) {
        const table = (db as unknown as Record<string, { bulkPut: (items: unknown[]) => Promise<unknown> }>)[name];
        if (table && Array.isArray(rows) && rows.length) await table.bulkPut(rows);
      }
    });
    await db.settings.delete(TOUR_BACKUP_KEY);
    await purgePrivateSettings();
    await db.settings.put({ key: 'tourDemoActive', value: false });
    await db.settings.put({ key: 'tourCompleted', value: true });
    return;
  }

  await resetToCleanPreserveSettings();
}
