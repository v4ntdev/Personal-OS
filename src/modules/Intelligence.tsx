import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AlertTriangle, CheckCircle2, Info, RefreshCcw, Sparkles } from 'lucide-react';
import { db } from '../db';
import { generateWeeklyReport, organizationIndex } from '../lib/intelligence';
import { useUi } from '../store';
import { Badge, Button, Card, EmptyState, PageHeader, Progress } from '../ui';

const sevIcon = { info: Info, attention: AlertTriangle, warning: AlertTriangle };

export default function Intelligence() {
  const notify = useUi((s) => s.notify);
  const [busy, setBusy] = useState(false);
  const reports = useLiveQuery(() => db.reports.orderBy('generatedAt').reverse().limit(4).toArray(), [], []);
  const recs = useLiveQuery(() => db.recommendations.filter((r) => r.deletedAt === null).reverse().sortBy('createdAt'), [], []);
  const pages = useLiveQuery(() => db.pages.filter((p) => p.deletedAt === null).toArray(), [], []);
  const report = reports?.[0];

  const org = useMemo(() => {
    if (!report) return null;
    const total = (pages ?? []).length;
    const withArea = (pages ?? []).filter((p) => p.areaId).length;
    return organizationIndex(report.metrics, withArea, total);
  }, [report, pages]);

  async function regenerate() {
    setBusy(true);
    try {
      await generateWeeklyReport(true);
      notify('Relatório atualizado.', 'success');
    } catch {
      notify('Falha ao gerar relatório.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function setRecStatus(id: string, status: 'approved' | 'rejected') {
    await db.recommendations.update(id, { status, updatedAt: Date.now() });
  }

  return (
    <div>
      <PageHeader eyebrow="Sistema" title="Inteligência adaptativa" subtitle="Análise local, determinística e honesta. Evidência antes de sugestão; nada é enviado sem você pedir." actions={<Button variant="secondary" icon={<RefreshCcw size={15} />} onClick={regenerate} disabled={busy}>{busy ? 'Gerando…' : 'Atualizar relatório'}</Button>} />

      {!report ? (
        <Card><EmptyState icon="brain" title="Sem relatório ainda" description="Gere o primeiro relatório semanal. Ele usa apenas dados locais deste workspace." action={<Button variant="primary" onClick={regenerate}>Gerar relatório</Button>} /></Card>
      ) : (
        <>
          <Card className="report-hero">
            <div>
              <div className="eyebrow">Relatório semanal</div>
              <h2 style={{ fontSize: 22, fontWeight: 620, letterSpacing: '-0.02em', marginTop: 4 }}>Semana {report.periodId}</h2>
              <p className="page-subtitle" style={{ marginTop: 8, whiteSpace: 'pre-wrap' }}>{report.narrative}</p>
              <div className="row" style={{ marginTop: 12 }}>
                <Badge tone="violet">{report.status === 'local' ? 'local' : report.status}</Badge>
                <span className="tiny">gerado em {new Date(report.generatedAt).toLocaleString('pt-BR')}</span>
              </div>
            </div>
            {org && (
              <div style={{ minWidth: 220 }}>
                <div className="tiny">Índice de organização</div>
                <div className="report-score">{org.score}</div>
                <div className="tiny" style={{ marginBottom: 10 }}>de 100 · heurística local</div>
                {org.components.map((c) => (
                  <div key={c.key} style={{ marginBottom: 8 }}>
                    <div className="spread tiny"><span>{c.label}</span><span>{c.score}</span></div>
                    <Progress value={c.score} tone={c.score >= 70 ? 'green' : c.score >= 40 ? 'violet' : 'amber'} label={c.label} />
                  </div>
                ))}
              </div>
            )}
          </Card>

          <div className="grid-2">
            <Card>
              <div className="section-header" style={{ padding: '14px 16px 0' }}><h2>Pontos de atenção</h2><span>{report.findings.length}</span></div>
              {report.findings.length === 0 ? <EmptyState icon="check" title="Nenhum alerta" description="Nenhum limiar foi acionado neste período." /> : report.findings.map((f, i) => {
                const Icon = sevIcon[f.severity] ?? Info;
                return (
                  <div className="finding" key={`${f.ruleId}-${i}`}>
                    <div className={`finding-dot sev-${f.severity}`} />
                    <div style={{ flex: 1 }}>
                      <div className="row" style={{ gap: 8 }}><h3>{f.title}</h3><Badge tone={f.severity === 'warning' ? 'red' : f.severity === 'attention' ? 'amber' : 'blue'}>{f.severity}</Badge></div>
                      <p>{f.detail}</p>
                      <div className="evidence">{f.evidence.map((e, j) => <span key={j}>{e.metric}: {String(e.value)}</span>)}</div>
                    </div>
                    <Icon size={16} style={{ color: 'var(--text-3)' }} />
                  </div>
                );
              })}
            </Card>

            <Card>
              <div className="section-header" style={{ padding: '14px 16px 0' }}><h2>Recomendações</h2><span>{(recs ?? []).length}</span></div>
              {(recs ?? []).length === 0 ? <EmptyState icon="sparkles" title="Sem recomendações" description="Quando houver achados acionáveis, elas aparecem aqui." /> : (recs ?? []).slice(0, 8).map((r) => (
                <div className="finding" key={r.id}>
                  <div className="finding-dot sev-info" />
                  <div style={{ flex: 1 }}>
                    <div className="row" style={{ gap: 8 }}><h3>{r.title}</h3><Badge tone={r.status === 'approved' ? 'green' : r.status === 'rejected' ? 'neutral' : 'violet'}>{r.status}</Badge></div>
                    <p>{r.rationale}</p>
                    <p className="tiny">Evidência: {r.evidence}</p>
                    {r.status === 'pending' && (
                      <div className="row" style={{ marginTop: 8 }}>
                        <Button size="sm" variant="secondary" icon={<CheckCircle2 size={13} />} onClick={() => setRecStatus(r.id, 'approved')}>Aprovar</Button>
                        <Button size="sm" variant="ghost" onClick={() => setRecStatus(r.id, 'rejected')}>Dispensar</Button>
                      </div>
                    )}
                  </div>
                  <Sparkles size={16} style={{ color: 'var(--accent)' }} />
                </div>
              ))}
            </Card>
          </div>

          <div style={{ marginTop: 14 }}>
            <Card>
              <div className="section-header" style={{ padding: '14px 16px 0' }}><h2>Métricas do período</h2><span>{report.periodStart} a {report.periodEnd}</span></div>
              <div className="table-wrap"><table className="data-table"><tbody>
                {Object.entries(report.metrics).map(([k, v]) => (
                  <tr key={k}><td style={{ color: 'var(--text-2)' }}>{k}</td><td className="mono">{String(v)}</td></tr>
                ))}
              </tbody></table></div>
            </Card>
          </div>
        </>
      )}

      <div className="ai-note" style={{ marginTop: 14 }}>
        <strong>Privacidade:</strong> este relatório roda localmente no seu navegador. O assistente de IA só recebe um resumo quando você envia uma mensagem.
      </div>
    </div>
  );
}
