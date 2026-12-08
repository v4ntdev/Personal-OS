import { db } from '../db';
import { updateEntity } from '../repo';

/**
 * Keeps linked records consistent when an organizer entity is deleted.
 *
 * Records are never deleted here: they only lose the reference to the removed
 * area/goal so they remain available (including inside the trash) without
 * pointing at something that no longer exists in the UI.
 */
export async function clearAreaReferences(areaId: string): Promise<number> {
  let count = 0;

  const tasks = await db.tasks.filter((row) => row.areaId === areaId).toArray();
  for (const row of tasks) {
    await updateEntity(db.tasks, row.id, { areaId: null }, 'task');
    count += 1;
  }

  const projects = await db.projects.filter((row) => row.areaId === areaId).toArray();
  for (const row of projects) {
    await updateEntity(db.projects, row.id, { areaId: null }, 'project');
    count += 1;
  }

  const goals = await db.goals.filter((row) => row.areaId === areaId).toArray();
  for (const row of goals) {
    await updateEntity(db.goals, row.id, { areaId: null }, 'goal');
    count += 1;
  }

  const pages = await db.pages.filter((row) => row.areaId === areaId).toArray();
  for (const row of pages) {
    await updateEntity(db.pages, row.id, { areaId: null }, 'page');
    count += 1;
  }

  const habits = await db.habits.filter((row) => row.areaId === areaId).toArray();
  for (const row of habits) {
    await updateEntity(db.habits, row.id, { areaId: null }, 'habit');
    count += 1;
  }

  const subjects = await db.studySubjects.filter((row) => row.areaId === areaId).toArray();
  for (const row of subjects) {
    await updateEntity(db.studySubjects, row.id, { areaId: null }, 'studySubject');
    count += 1;
  }

  const events = await db.events.filter((row) => row.areaId === areaId).toArray();
  for (const row of events) {
    await updateEntity(db.events, row.id, { areaId: null }, 'event');
    count += 1;
  }

  return count;
}

export async function clearGoalReferences(goalId: string): Promise<number> {
  let count = 0;

  const tasks = await db.tasks.filter((row) => row.goalId === goalId).toArray();
  for (const row of tasks) {
    await updateEntity(db.tasks, row.id, { goalId: null }, 'task');
    count += 1;
  }

  const projects = await db.projects.filter((row) => row.goalId === goalId).toArray();
  for (const row of projects) {
    await updateEntity(db.projects, row.id, { goalId: null }, 'project');
    count += 1;
  }

  return count;
}

export async function clearProjectReferences(projectId: string): Promise<number> {
  const tasks = await db.tasks.filter((row) => row.projectId === projectId).toArray();
  for (const task of tasks) {
    await updateEntity(db.tasks, task.id, { projectId: null }, 'task');
  }
  return tasks.length;
}

export async function clearFinanceCategoryReferences(categoryId: string): Promise<number> {
  let count = 0;
  const txs = await db.financeTransactions.filter((row) => row.categoryId === categoryId).toArray();
  for (const row of txs) {
    await updateEntity(db.financeTransactions, row.id, { categoryId: null }, 'financeTransaction');
    count += 1;
  }
  const budgets = await db.budgets.filter((row) => row.categoryId === categoryId).toArray();
  for (const row of budgets) {
    await db.budgets.delete(row.id);
    count += 1;
  }
  return count;
}


export async function softDeletePage(pageId: string): Promise<void> {
  const blocks = await db.blocks.where('pageId').equals(pageId).toArray();
  const t = Date.now();
  await db.transaction('rw', [db.pages, db.blocks, db.changeLog], async () => {
    const page = await db.pages.get(pageId);
    if (page) {
      await db.pages.put({ ...page, deletedAt: t, updatedAt: t, rev: page.rev + 1 });
      await db.changeLog.add({ id: `cl-${t}-${Math.random().toString(36).slice(2,8)}`, entityType: 'page', entityId: pageId, op: 'delete', rev: page.rev + 1, at: t, deviceId: page.deviceId, fieldMask: ['deletedAt'] });
    }
    for (const b of blocks) {
      if (b.deletedAt !== null) continue;
      await db.blocks.put({ ...b, deletedAt: t, updatedAt: t, rev: b.rev + 1 });
      await db.changeLog.add({ id: `cl-${t}-${Math.random().toString(36).slice(2,8)}-${b.id.slice(0,4)}`, entityType: 'block', entityId: b.id, op: 'delete', rev: b.rev + 1, at: t, deviceId: b.deviceId, fieldMask: ['deletedAt'] });
    }
  });
}

export async function restorePage(pageId: string): Promise<void> {
  const blocks = await db.blocks.where('pageId').equals(pageId).toArray();
  const t = Date.now();
  await db.transaction('rw', [db.pages, db.blocks, db.changeLog], async () => {
    const page = await db.pages.get(pageId);
    if (page) {
      await db.pages.put({ ...page, deletedAt: null, updatedAt: t, rev: page.rev + 1 });
      await db.changeLog.add({ id: `cl-${t}-${Math.random().toString(36).slice(2,8)}`, entityType: 'page', entityId: pageId, op: 'restore', rev: page.rev + 1, at: t, deviceId: page.deviceId, fieldMask: ['deletedAt'] });
    }
    for (const b of blocks) {
      if (b.deletedAt === null) continue;
      await db.blocks.put({ ...b, deletedAt: null, updatedAt: t, rev: b.rev + 1 });
      await db.changeLog.add({ id: `cl-${t}-${Math.random().toString(36).slice(2,8)}-${b.id.slice(0,4)}`, entityType: 'block', entityId: b.id, op: 'restore', rev: b.rev + 1, at: t, deviceId: b.deviceId, fieldMask: ['deletedAt'] });
    }
  });
}

export async function hardDeletePage(pageId: string): Promise<void> {
  const blocks = await db.blocks.where('pageId').equals(pageId).toArray();
  await db.transaction('rw', [db.pages, db.blocks], async () => {
    await db.blocks.bulkDelete(blocks.map((b) => b.id));
    await db.pages.delete(pageId);
  });
}
