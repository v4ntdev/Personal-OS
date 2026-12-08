import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, RotateCcw, Save, Trash2, Upload } from 'lucide-react';
import { downloadText, now } from '../core';
import { db } from '../db';
import { getSetting, setSetting } from '../repo';
import { ensureSeed, startTourDemo } from '../seed';
import { useUi } from '../store';
import { Button, Card, Field, Input, PageHeader, Select, Toggle } from '../ui';

const tabs = [
  { id: 'workspace', label: 'Workspace' },
  { id: 'ai', label: 'Assistente' },
  { id: 'data', label: 'Dados & backup' },
  { id: 'about', label: 'Sobre' },
] as const;
type Tab = typeof tabs[number]['id'];

export default function SettingsPage() {
  const notify = useUi((s) => s.notify);
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const tab: Tab = tabs.some((item) => item.id === requestedTab) ? requestedTab as Tab : 'workspace';
  const setTab = (next: Tab) => setSearchParams(next === 'workspace' ? {} : { tab: next }, { replace: true });
  const [workspaceName, setWorkspaceName] = useState('Meu Personal OS');
  const [observerEnabled, setObserverEnabled] = useState(true);
  const [reportsEnabled, setReportsEnabled] = useState(true);
  const [lastBackupAt, setLastBackupAt] = useState(0);
  const [theme, setTheme] = useState<'dark' | 'light' | 'midnight'>('dark');
  const [font, setFont] = useState<'default' | 'system' | 'serif' | 'mono'>('default');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    getSetting<string>('workspaceName', 'Meu Personal OS').then(setWorkspaceName).catch(() => undefined);
    getSetting<boolean>('observerEnabled', true).then(setObserverEnabled).catch(() => undefined);
    getSetting<boolean>('reportsEnabled', true).then(setReportsEnabled).catch(() => undefined);
    getSetting<number>('lastBackupAt', 0).then(setLastBackupAt).catch(() => undefined);
    getSetting<string>('theme', 'dark').then((v) => { if (v === 'light' || v === 'midnight' || v === 'dark') setTheme(v); }).catch(() => undefined);
    getSetting<string>('font', 'default').then((v) => { if (v === 'system' || v === 'serif' || v === 'mono' || v === 'default') setFont(v); }).catch(() => undefined);
  }, []);

  async function saveWorkspace() {
    await setSetting('workspaceName', workspaceName.trim() || 'Meu Personal OS');
    const ws = await db.workspaces.toCollection().first();
    if (ws) await db.workspaces.update(ws.id, { name: workspaceName.trim() || 'Meu Personal OS', updatedAt: now() } as any);
    notify('Workspace salvo.', 'success');
  }

  async function saveFlags() {
    await setSetting('observerEnabled', observerEnabled);
    await setSetting('reportsEnabled', reportsEnabled);
    notify('Preferências salvas.', 'success');
  }

  function applyAppearance(nextTheme = theme, nextFont = font) {
    const root = document.documentElement;
    if (nextTheme === 'dark') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', nextTheme);
    if (nextFont === 'default') root.removeAttribute('data-font'); else root.setAttribute('data-font', nextFont);
    window.dispatchEvent(new CustomEvent('pos:appearance', { detail: { theme: nextTheme, font: nextFont } }));
  }

  async function saveAppearance() {
    await setSetting('theme', theme);
    await setSetting('font', font);
    applyAppearance(theme, font);
    notify('Aparência salva.', 'success');
  }

  async function exportBackup() {
    const tables = ['workspaces','areas','pages','blocks','tasks','projects','goals','habits','habitEntries','events','financeAccounts','financeCategories','financeTransactions','budgets','studySubjects','studySessions','focusSessions','tags','entityTags','entityLinks','files','databases','dbRecords','templates','automations','settings','usageEvents','reports','recommendations','aiConversations','aiMessages','notifications','lifeEvents','changeLog'] as const;
    const privateSettings = new Set(['aiBrain', 'aiBrainVersion', 'aiProxyUrl', 'aiProvider']);
    const data: Record<string, unknown[]> = {};
    for (const t of tables) {
      const rows = await (db as any)[t].toArray();
      data[t] = t === 'settings'
        ? rows.filter((row: { key?: string }) => !privateSettings.has(String(row.key)))
        : rows;
    }
    const payload = { format: 'personal-os-backup-v1', exportedAt: new Date().toISOString(), data };
    downloadText(`personal-os-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(payload, null, 2));
    const ts = now();
    await setSetting('lastBackupAt', ts);
    setLastBackupAt(ts);
    notify('Backup exportado.', 'success');
  }

  async function importBackup(file: File) {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { format?: string; data?: Record<string, unknown[]> };
      if (!parsed.data || typeof parsed.data !== 'object') throw new Error('Arquivo de backup inválido.');
      const expected = ['workspaces','areas','pages','blocks','tasks','projects','goals','habits','habitEntries','events','financeAccounts','financeCategories','financeTransactions','budgets','studySubjects','studySessions','focusSessions','tags','entityTags','entityLinks','files','databases','dbRecords','templates','automations','settings','usageEvents','reports','recommendations','aiConversations','aiMessages','notifications','lifeEvents','changeLog'] as const;
      const present = expected.filter((name) => Array.isArray(parsed.data?.[name]));
      if (present.length === 0) throw new Error('Backup sem tabelas reconhecidas.');
      if (!window.confirm(`Importar backup vai substituir os dados locais atuais (${present.length} tabelas). Continuar?`)) return;
      const privateSettings = new Set(['aiBrain', 'aiBrainVersion', 'aiProxyUrl', 'aiProvider']);
      await db.transaction('rw', db.tables, async () => {
        for (const t of db.tables) await t.clear();
        for (const name of expected) {
          const table = (db as any)[name];
          let rows = parsed.data?.[name];
          if (name === 'settings' && Array.isArray(rows)) {
            rows = rows.filter((row) => !privateSettings.has(String((row as { key?: unknown }).key)));
          }
          if (table && Array.isArray(rows) && rows.length > 0) await table.bulkPut(rows);
        }
      });
      await ensureSeed();
      notify('Backup importado. Recarregando.', 'success');
      setTimeout(() => window.location.reload(), 600);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao importar backup.';
      notify(msg.toLowerCase().includes('quota') ? 'Armazenamento insuficiente para importar este backup.' : msg, 'error');
    }
  }

  async function resetAll() {
    if (!window.confirm('Isso apaga todos os dados locais deste navegador. Tem certeza?')) return;
    if (!window.confirm('Última confirmação: todos os dados serão removidos.')) return;
    await db.delete();
    window.location.reload();
  }

  return (
    <div>
      <PageHeader eyebrow="Sistema" title="Configurações" subtitle="Controle do workspace, privacidade, backup e integrações opcionais." dataTour="settings" />

      <div className="settings-grid">
        <div className="settings-nav">
          {tabs.map((t) => <button key={t.id} className={tab === t.id ? 'active' : ''} onClick={() => setTab(t.id)}>{t.label}</button>)}
        </div>

        <div className="stack">
          {tab === 'workspace' && (
            <>
            <Card className="settings-card">
              <h2>Workspace</h2>
              <Field label="Nome do workspace"><Input value={workspaceName} onChange={(e) => setWorkspaceName(e.target.value)} /></Field>
              <div className="setting-row">
                <div><h3>Observador de uso</h3><p>Registra eventos locais de uso (abrir módulo, gerar relatório) para melhorar recomendações. Nada sai do dispositivo.</p></div>
                <Toggle checked={observerEnabled} onChange={setObserverEnabled} label="Observador de uso" />
              </div>
              <div className="setting-row">
                <div><h3>Relatórios semanais</h3><p>Gera automaticamente um relatório local quando você abre o app em uma nova semana.</p></div>
                <Toggle checked={reportsEnabled} onChange={setReportsEnabled} label="Relatórios semanais" />
              </div>
              <div className="setting-row">
                <div><h3>Tour guiado</h3><p>Abre o tour com dados de exemplo isolados. Ao concluir ou pular, os exemplos são removidos e seus dados anteriores são restaurados.</p></div>
                <Button variant="secondary" onClick={async () => { await startTourDemo(); useUi.getState().openTour(); }}>Iniciar tour</Button>
              </div>
              <div className="row"><Button variant="primary" icon={<Save size={14} />} onClick={async () => { await saveWorkspace(); await saveFlags(); }}>Salvar</Button></div>
            </Card>

            <Card className="settings-card">
              <h2>Aparência</h2>
              <p className="tiny">Personalize o visual do workspace neste navegador.</p>
              <div className="form-row">
                <Field label="Tema">
                  <Select value={theme} onChange={(e) => { const v = e.target.value as typeof theme; setTheme(v); applyAppearance(v, font); }}>
                    <option value="dark">Escuro (grafite)</option>
                    <option value="light">Claro</option>
                    <option value="midnight">Meia-noite</option>
                  </Select>
                </Field>
                <Field label="Fonte">
                  <Select value={font} onChange={(e) => { const v = e.target.value as typeof font; setFont(v); applyAppearance(theme, v); }}>
                    <option value="default">Inter (padrão)</option>
                    <option value="system">Sistema</option>
                    <option value="serif">Serif</option>
                    <option value="mono">Mono</option>
                  </Select>
                </Field>
              </div>
              <div className="ai-note">A mudança é aplicada na hora. Clique em salvar para manter a preferência.</div>
              <div className="row">
                <Button variant="primary" icon={<Save size={14} />} onClick={saveAppearance}>Salvar aparência</Button>
                <Button variant="ghost" onClick={async () => {
                  const baseTheme = 'dark' as const;
                  const baseFont = 'default' as const;
                  setTheme(baseTheme);
                  setFont(baseFont);
                  applyAppearance(baseTheme, baseFont);
                  await setSetting('theme', baseTheme);
                  await setSetting('font', baseFont);
                  notify('Aparência restaurada para o padrão.', 'success');
                }}>Restaurar padrão</Button>
              </div>
            </Card>
            </>
          )}

          {tab === 'ai' && (
            <Card className="settings-card">
              <h2>Assistente</h2>
              <p className="tiny">O assistente é opcional e funciona sob demanda. Quando você envia uma mensagem, apenas o texto e um resumo do workspace são processados; nada é enviado antes disso e nenhuma credencial fica no app.</p>
              <div className="ai-note">As alterações pedidas à IA são validadas localmente antes de tocar nos seus dados. Exclusões sempre pedem confirmação. Você pode continuar usando todo o Personal OS sem a IA.</div>
              <div className="setting-row">
                <div><h3>Privacidade</h3><p>Conversas não são salvas em servidor. Seus dados continuam no IndexedDB deste navegador.</p></div>
              </div>
            </Card>
          )}

          {tab === 'data' && (
            <Card className="settings-card">
              <h2>Dados e backup</h2>
              <p className="tiny">Seus dados ficam no IndexedDB deste navegador. Exporte backups regularmente — storage do navegador pode ser limpo.</p>
              <div className="setting-row">
                <div><h3>Exportar backup</h3><p>Gera um arquivo JSON com todas as tabelas. {lastBackupAt ? `Último backup: ${new Date(lastBackupAt).toLocaleString('pt-BR')}.` : 'Nenhum backup exportado ainda.'}</p></div>
                <Button variant="secondary" icon={<Download size={14} />} onClick={exportBackup}>Exportar</Button>
              </div>
              <div className="setting-row">
                <div><h3>Importar backup</h3><p>Substitui os dados locais pelo arquivo selecionado. Use com cuidado.</p></div>
                <div>
                  <input ref={fileRef} type="file" accept="application/json" style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; if (f) void importBackup(f); e.target.value = ''; }} />
                  <Button variant="secondary" icon={<Upload size={14} />} onClick={() => fileRef.current?.click()}>Importar</Button>
                </div>
              </div>
              <div className="setting-row">
                <div><h3>Lixeira</h3><p>Itens excluídos podem ser restaurados na Lixeira antes da remoção permanente.</p></div>
                <Button variant="secondary" onClick={() => window.location.hash = '#/trash'}>Abrir lixeira</Button>
              </div>
              <div className="setting-row">
                <div><h3>Resetar dados locais</h3><p>Apaga o banco local deste navegador. Faça backup antes.</p></div>
                <Button variant="danger" icon={<Trash2 size={14} />} onClick={resetAll}>Resetar</Button>
              </div>
            </Card>
          )}

          {tab === 'about' && (
            <Card className="settings-card">
              <h2>Sobre</h2>
              <p className="muted">Personal OS é um workspace pessoal local-first. Ele roda no navegador, salva no IndexedDB e pode ser publicado como site estático.</p>
              <div className="setting-row"><div><h3>Versão</h3><p>1.0.0</p></div></div>
              <div className="setting-row"><div><h3>Armazenamento</h3><p>IndexedDB (Dexie). Sem servidor obrigatório. Sem conta.</p></div></div>
              <div className="setting-row"><div><h3>Funcionamento</h3><p>Este app funciona local-first. A IA é opcional e só processa o que você envia; o restante continua disponível sem conexão.</p></div></div>
              <div className="row"><Button variant="secondary" icon={<RotateCcw size={14} />} onClick={() => { localStorage.clear(); notify('Cache local do navegador limpo (IndexedDB preservado).', 'success'); }}>Limpar cache local</Button></div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
