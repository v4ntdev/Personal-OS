import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { CalendarDays, Database, FileText, FlaskConical, ListTodo, Target } from 'lucide-react';
import { db } from '../db';
import { Card, EmptyState, PageHeader, SearchBox } from '../ui';

type Hit = { id: string; kind: string; title: string; detail: string; to: string; icon: typeof FileText; score: number };

function scoreMatch(haystack: string, q: string): number {
  const h = haystack.toLowerCase();
  const n = q.toLowerCase();
  if (h === n) return 100;
  if (h.startsWith(n)) return 80;
  if (h.includes(` ${n}`)) return 60;
  if (h.includes(n)) return 40;
  return 0;
}

export default function Knowledge() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const pages = useLiveQuery(() => db.pages.filter((p) => p.deletedAt === null).toArray(), [], []);
  const blocks = useLiveQuery(() => db.blocks.filter((b) => b.deletedAt === null).toArray(), [], []);
  const tasks = useLiveQuery(() => db.tasks.filter((t) => t.deletedAt === null).toArray(), [], []);
  const projects = useLiveQuery(() => db.projects.filter((p) => p.deletedAt === null).toArray(), [], []);
  const goals = useLiveQuery(() => db.goals.filter((g) => g.deletedAt === null).toArray(), [], []);
  const events = useLiveQuery(() => db.events.filter((e) => e.deletedAt === null).toArray(), [], []);
  const subjects = useLiveQuery(() => db.studySubjects.filter((s) => s.deletedAt === null).toArray(), [], []);
  const databases = useLiveQuery(() => db.databases.filter((d) => d.deletedAt === null).toArray(), [], []);
  const dbRecords = useLiveQuery(() => db.dbRecords.filter((r) => r.deletedAt === null).toArray(), [], []);

  const hits = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [] as Hit[];
    const out: Hit[] = [];

    for (const p of pages ?? []) {
      const s = Math.max(scoreMatch(p.title, q), scoreMatch(p.description ?? '', q));
      if (s > 0) out.push({ id: p.id, kind: 'Página', title: p.title || 'Sem título', detail: p.description || 'Documento', to: `/pages/${p.id}`, icon: FileText, score: s });
    }
    for (const b of blocks ?? []) {
      const text = [b.data.text, b.data.language].filter(Boolean).join(' ');
      const s = scoreMatch(text, q);
      if (s > 0) {
        const page = (pages ?? []).find((p) => p.id === b.pageId);
        if (page) out.push({ id: `block-${b.id}`, kind: 'Bloco', title: page.title || 'Página', detail: text.slice(0, 90), to: `/pages/${page.id}`, icon: FileText, score: s - 5 });
      }
    }
    for (const t of tasks ?? []) {
      const s = Math.max(scoreMatch(t.title, q), scoreMatch(t.description, q));
      if (s > 0) out.push({ id: t.id, kind: 'Tarefa', title: t.title, detail: t.status, to: '/tasks', icon: ListTodo, score: s });
    }
    for (const p of projects ?? []) {
      const s = Math.max(scoreMatch(p.name, q), scoreMatch(p.description, q));
      if (s > 0) out.push({ id: p.id, kind: 'Projeto', title: p.name, detail: p.status, to: '/projects', icon: Target, score: s });
    }
    for (const g of goals ?? []) {
      const s = Math.max(scoreMatch(g.title, q), scoreMatch(g.description, q));
      if (s > 0) out.push({ id: g.id, kind: 'Meta', title: g.title, detail: g.status, to: '/goals', icon: Target, score: s });
    }
    for (const e of events ?? []) {
      const s = Math.max(scoreMatch(e.title, q), scoreMatch(e.description, q));
      if (s > 0) out.push({ id: e.id, kind: 'Evento', title: e.title, detail: e.dateKey, to: '/calendar', icon: CalendarDays, score: s });
    }
    for (const s of subjects ?? []) {
      const sc = scoreMatch(s.name, q);
      if (sc > 0) out.push({ id: s.id, kind: 'Matéria', title: s.name, detail: 'Estudos', to: '/studies', icon: FlaskConical, score: sc });
    }
    for (const d of databases ?? []) {
      const s = Math.max(scoreMatch(d.name, q), scoreMatch(d.description, q));
      if (s > 0) out.push({ id: d.id, kind: 'Database', title: d.name, detail: 'Database', to: `/databases/${d.id}`, icon: Database, score: s });
    }
    for (const r of dbRecords ?? []) {
      const values = Object.values(r.values).join(' ');
      const s = scoreMatch(values, q);
      if (s > 0) {
        const database = (databases ?? []).find((d) => d.id === r.databaseId);
        if (database) out.push({ id: r.id, kind: 'Registro', title: Object.values(r.values)[0] || 'Registro', detail: database.name, to: `/databases/${database.id}`, icon: Database, score: s - 5 });
      }
    }

    return out.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title)).slice(0, 40);
  }, [query, pages, blocks, tasks, projects, goals, events, subjects, databases, dbRecords]);

  return (
    <div>
      <PageHeader eyebrow="Pessoal" title="Conhecimento" subtitle="Busca local por páginas, blocos, tarefas, projetos, metas, eventos, estudos e databases." />
      <div className="toolbar"><SearchBox value={query} onChange={setQuery} placeholder="Buscar em todo o workspace..." /></div>
      {query.trim() ? (
        hits.length ? (
          <div className="list">
            {hits.map((hit) => (
              <button key={`${hit.kind}-${hit.id}`} className="search-hit" onClick={() => navigate(hit.to)}>
                <span className="search-hit-icon"><hit.icon size={16} /></span>
                <div className="search-hit-body"><strong>{hit.title}</strong><span className="muted small">{hit.kind} · {hit.detail}</span></div>
              </button>
            ))}
          </div>
        ) : <Card><EmptyState title="Nada encontrado" description="Tente outro termo. A busca inclui títulos, descrições e conteúdo de blocos/registros." /></Card>
      ) : <Card><EmptyState title="Pesquise seu workspace" description="Digite acima para encontrar conteúdo em todo o Personal OS." /></Card>}
    </div>
  );
}
