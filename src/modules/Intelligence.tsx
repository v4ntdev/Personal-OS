import { useLiveQuery } from 'dexie-react-hooks';
import { AlertTriangle, CheckCircle2, Info, RefreshCcw } from 'lucide-react';
import { formatDate, formatMinor, formatMinutes } from '../core';
import { db, type Recommendation, type WeeklyReport } from '../db';
import { generateWeeklyReport } from '../lib/intelligence';
import { useUi } from '../store';
import { Button, Card, EmptyState, PageHeader, StatCard } from '../ui';

const sevIcon = { info: Info, attention: AlertTriangle, warning: AlertTriangle };
const sevTone = { info: 'badge-blue', attention: 'badge-amber', warning: 'badge-red' } as const;

export default function Intelligence() {
  const notify = useUi((s) => s.notify);
  const reports = useLiveQuery(() => db.reports.orderBy('generatedAt').reverse().limit(8).toArray(), [], [] as WeeklyReport[]);
  const recs = useLiveQuery(() => db.recommendations.orderBy('createdAt').reverse().limit(20).toArray(), [], [] as Recommendation[]);

  async function generate() {
    try {
      await generateWeeklyReport();
      notify('Relatório gerado.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Falha ao gerar relatório.', 'error');
    }
  }

  async function setRecStatus(id: string, status: Recommendation['status']) {
    await db.recommendations.update(id, { status, updatedAt: Date.now(), rev: ((await db.recommendations.get(id))?.rev ?? 0) + 1 });
    notify(status === 'approved' ? 'Recomendação aprovada.' : 'Recomendação dispensada.', 'success');
  }

  const report = reports?.[0];

  return (
    <div>
      <PageHeader eyebrow="Sistema" title="Insights" subtitle="Relatórios locais baseados nos seus dados. Evidência antes de sugestão." actions={<Button variant="secondary" icon={<RefreshCcw size={14} />} onClick={generate}>Gerar relatório</Button>} dataTour="intelligence" />

      {!report ? (
        <Card><EmptyState icon="brain" title="Sem relatório ainda" description="Gere o primeiro relatório semanal. Ele usa apenas dados locais deste navegador." action={<Button variant="primary" onClick={generate}>Gerar agora</Button>} /></Card>
      ) : (
        <>
          <Card className="report-hero">
            <div>
              <div className="eyebrow">Relatório {report.periodId}</div>
              <h2 style={{ fontSize: 22, fontWeight: 620, letterSpacing: '-0.02em', marginTop: 4 }}>Resumo da semana</h2>
              <p className="muted" style={{ marginTop: 8, maxWidth: 640, lineHeight: 1.65 }}>{report.narrative}</p>
              <p className="tiny" style={{ marginTop: 10 }}>Período: {formatDate(report.periodStart)} - {formatDate(report.periodEnd)} · gerado {formatDate(new Date(report.generatedAt).toISOString().slice(0, 10))}</p>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className="tiny">Amostra</div>
              <div className="report-score">{report.metrics.sampleSize}</div>
              <div className="tiny">eventos analisados</div>
            </div>
          </Card>

          <div className="stat-grid" style={{ marginTop: 14 }}>
            <StatCard label="Concluídas" value={String(report.metrics.tasksCompleted)} hint={`${report.metrics.tasksOverdue} vencidas`} icon="check" tone="green" />
            <StatCard label="Projetos ativos" value={String(report.metrics.projectsActive)} hint={`${report.metrics.projectsStale} parados`} icon="target" tone="violet" />
            <StatCard label="Estudo" value={formatMinutes(report.metrics.studyMinutes)} hint="minutos no período" icon="graduation-cap" tone="blue" />
            <StatCard label="Despesas" value={formatMinor(report.metrics.financeExpenseMinor)} hint="saídas registradas" icon="wallet" tone="amber" />
          </div>

          <div className="grid-2" style={{ marginTop: 14 }}>
            <Card>
              <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--border-1)' }}><h2 style={{ fontSize: 14.5, fontWeight: 600 }}>Achados</h2></div>
              {report.findings.length === 0 ? <EmptyState icon="check" title="Nenhum alerta" description="Nenhum limiar foi acionado neste período." /> : report.findings.map((f) => {
                const Icon = sevIcon[f.severity];
                return (
                  <div key={f.ruleId} className="finding">
                    <div className={`finding-dot sev-${f.severity}`} />
                    <div style={{ flex: 1 }}>
                      <div className="row"><h3>{f.title}</h3><span className={`badge ${sevTone[f.severity]}`}>{f.severity}</span></div>
                      <p>{f.detail}</p>
                      <div className="evidence">{f.evidence.map((e, i) => <span key={i}>{e.metric}: {String(e.value)}</span>)}</div>
                    </div>
                    <Icon size={16} style={{ color: 'var(--text-3)' }} />
                  </div>
                );
              })}
            </Card>

            <Card>
              <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--border-1)' }}><h2 style={{ fontSize: 14.5, fontWeight: 600 }}>Recomendações</h2></div>
              {(recs ?? []).length === 0 ? <EmptyState icon="check" title="Sem recomendações" description="Quando houver achados acionáveis, elas aparecem aqui." /> : (recs ?? []).map((r) => (
                <div key={r.id} className="finding">
                  <div style={{ flex: 1 }}>
                    <div className="row"><h3>{r.title}</h3><span className={`badge ${r.status === 'approved' ? 'badge-green' : r.status === 'rejected' ? 'badge-neutral' : 'badge-violet'}`}>{r.status}</span></div>
                    <p>{r.rationale}</p>
                    <p className="tiny">Evidência: {r.evidence}</p>
                    {r.status === 'pending' && (
                      <div className="row" style={{ marginTop: 8 }}>
                        <Button size="sm" variant="secondary" icon={<CheckCircle2 size={13} />} onClick={() => setRecStatus(r.id, 'approved')}>Aprovar</Button>
                        <Button size="sm" variant="ghost" onClick={() => setRecStatus(r.id, 'rejected')}>Dispensar</Button>
                      </div>
                    )}
                  </div>
                  <CheckCircle2 size={16} style={{ color: 'var(--text-3)' }} />
                </div>
              ))}
            </Card>
          </div>
        </>
      )}

      <div className="ai-note" style={{ marginTop: 14 }}>
        <strong>Privacidade:</strong> este relatório roda localmente no seu navegador. O assistente só recebe um resumo quando você envia uma mensagem.
      </div>
    </div>
  );
}
