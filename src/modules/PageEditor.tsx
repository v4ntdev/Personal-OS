import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowDown, ArrowLeft, ArrowUp, Check, GripVertical, Plus, Trash2 } from 'lucide-react';
import { cx, dateKey, formatDate } from '../core';
import { db, type Block, type BlockType } from '../db';
import { createEntity, softDelete, updateEntity } from '../repo';
import { restorePage, softDeletePage } from '../lib/relations';
import { useUi } from '../store';
import { Badge, Button, Card, EmptyState, IconButton } from '../ui';

type SaveState = 'saved' | 'saving' | 'error';

const typeLabel: Record<BlockType, string> = {
  paragraph: 'Texto', heading: 'Título', checklist: 'Checklist', callout: 'Destaque', quote: 'Citação', code: 'Código', divider: 'Divisor',
};

function BlockRow({
  block, index, total, autoFocus, onSave, onDelete, onMove, onEnter, onAddAfter, onState,
}: {
  block: Block;
  index: number;
  total: number;
  autoFocus: boolean;
  onSave: (id: string, data: Record<string, unknown>) => Promise<void>;
  onDelete: (id: string) => void;
  onMove: (id: string, dir: -1 | 1) => void;
  onEnter: (block: Block) => void;
  onAddAfter: (block: Block) => void;
  onState: (state: SaveState) => void;
}) {
  const [text, setText] = useState(block.data.text ?? '');
  const [checked, setChecked] = useState(Boolean(block.data.checked));
  const ref = useRef<HTMLTextAreaElement>(null);
  const mounted = useRef(false);
  const dirty = useRef(false);

  useEffect(() => {
    if (autoFocus) {
      ref.current?.focus();
      const len = ref.current?.value.length ?? 0;
      ref.current?.setSelectionRange(len, len);
    }
  }, [autoFocus]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = '0px';
    el.style.height = `${el.scrollHeight}px`;
  }, [text, block.type]);

  useEffect(() => {
    if (!mounted.current) { mounted.current = true; return; }
    if (!dirty.current) return;
    onState('saving');
    const timer = window.setTimeout(() => {
      dirty.current = false;
      void onSave(block.id, { text }).then(() => onState('saved')).catch(() => onState('error'));
    }, 650);
    return () => window.clearTimeout(timer);
  }, [text, block.id, onSave, onState]);

  const flush = () => {
    if (!dirty.current) return;
    dirty.current = false;
    onState('saving');
    void onSave(block.id, { text }).then(() => onState('saved')).catch(() => onState('error'));
  };

  const updateText = (value: string) => {
    setText(value);
    dirty.current = true;
  };

  if (block.type === 'divider') {
    return (
      <div className="block-row" data-block-id={block.id}>
        <div className="block-handle">
          <GripVertical size={13} />
        </div>
        <div className="block-body"><div className="divider-line" /></div>
        <div className="block-actions">
          <button aria-label="Mover para cima" onClick={() => onMove(block.id, -1)} disabled={index === 0}><ArrowUp size={12} /></button>
          <button aria-label="Mover para baixo" onClick={() => onMove(block.id, 1)} disabled={index === total - 1}><ArrowDown size={12} /></button>
          <button aria-label="Remover divisor" onClick={() => onDelete(block.id)}><Trash2 size={12} /></button>
        </div>
      </div>
    );
  }

  const inputClass = cx(
    'block-input',
    block.type === 'heading' && (block.data.level === 1 ? 'block-h1' : block.data.level === 3 ? 'block-h3' : 'block-h2'),
  );

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      flush();
      onEnter(block);
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      flush();
    }
    if (e.key === 'Backspace' && text.length === 0 && total > 1) {
      e.preventDefault();
      onDelete(block.id);
    }
  };

  return (
    <div className="block-row" data-block-id={block.id}>
      <div className="block-handle">
        <GripVertical size={13} />
        <button aria-label="Adicionar bloco abaixo" onClick={() => onAddAfter(block)}><Plus size={11} /></button>
      </div>
      <div className="block-body">
        {block.type === 'checklist' ? (
          <div className="checklist-row">
            <button
              className={cx('check', checked && 'on')}
              aria-label={checked ? 'Desmarcar item' : 'Marcar item'}
              onClick={() => {
                const next = !checked;
                setChecked(next);
                onState('saving');
                void onSave(block.id, { checked: next }).then(() => onState('saved')).catch(() => onState('error'));
              }}
            >
              {checked && <Check size={11} />}
            </button>
            <textarea
              ref={ref}
              className={inputClass}
              value={text}
              rows={1}
              placeholder="Item do checklist"
              onChange={(e) => updateText(e.target.value)}
              onBlur={flush}
              onKeyDown={onKeyDown}
              style={{ minHeight: 28 }}
            />
          </div>
        ) : block.type === 'callout' ? (
          <div className="block-callout">
            <span className="callout-mark" />
            <textarea
              ref={ref}
              className={inputClass}
              value={text}
              rows={2}
              placeholder="Destaque algo importante"
              onChange={(e) => updateText(e.target.value)}
              onBlur={flush}
              onKeyDown={onKeyDown}
            />
          </div>
        ) : (
          <textarea
            ref={ref}
            className={cx(inputClass, block.type === 'quote' && 'block-quote', block.type === 'code' && 'mono')}
            value={text}
            rows={block.type === 'code' ? 5 : block.type === 'paragraph' ? 1 : 1}
            placeholder={block.type === 'paragraph' ? "Escreva algo, ou '/' para comandos…" : typeLabel[block.type]}
            onChange={(e) => updateText(e.target.value)}
            onBlur={flush}
            onKeyDown={onKeyDown}
          />
        )}
      </div>
      <div className="block-actions">
        <button aria-label="Mover para cima" onClick={() => onMove(block.id, -1)} disabled={index === 0}><ArrowUp size={12} /></button>
        <button aria-label="Mover para baixo" onClick={() => onMove(block.id, 1)} disabled={index === total - 1}><ArrowDown size={12} /></button>
        <button aria-label="Remover bloco" onClick={() => onDelete(block.id)}><Trash2 size={12} /></button>
      </div>
    </div>
  );
}

export default function PageEditor() {
  const { pageId } = useParams();
  const navigate = useNavigate();
  const notify = useUi((s) => s.notify);
  const page = useLiveQuery(() => (pageId ? db.pages.get(pageId) : undefined), [pageId]);
  const blocks = useLiveQuery(
    () => (pageId
      ? db.blocks.where('pageId').equals(pageId).filter((block) => block.deletedAt === null).sortBy('orderIndex')
      : []),
    [pageId],
    [] as Block[],
  );
  const area = useLiveQuery(() => (page?.areaId ? db.areas.get(page.areaId) : undefined), [page?.areaId]);
  const [title, setTitle] = useState('');
  const [state, setState] = useState<SaveState>('saved');
  const [focusId, setFocusId] = useState<string | null>(null);

  useEffect(() => { if (page) setTitle(page.title); }, [page?.id, page?.title]);

  useEffect(() => {
    if (!page || title === page.title) return;
    setState('saving');
    const timer = window.setTimeout(() => {
      void updateEntity(db.pages, page.id, { title }, 'page').then(() => setState('saved')).catch(() => setState('error'));
    }, 550);
    return () => window.clearTimeout(timer);
  }, [title, page?.id, page?.title]);

  if (!page) {
    return (
      <Card>
        <EmptyState title="Página não encontrada" description="Ela pode ter sido removida ou o link está incorreto." action={<Button onClick={() => navigate('/pages')}>Voltar para páginas</Button>} />
      </Card>
    );
  }

  const saveBlock = async (id: string, data: Record<string, unknown>) => {
    const current = await db.blocks.get(id);
    if (!current) return;
    await updateEntity(db.blocks, id, { data: { ...current.data, ...data } as Block['data'] }, 'block');
    const blockCount = await db.blocks.where('pageId').equals(page.id).filter((block) => block.deletedAt === null).count();
    await updateEntity(db.pages, page.id, { blockCount }, 'page');
  };

  async function addBlock(type: BlockType, after?: Block) {
    if (!page) return;
    let order: string;
    if (after) {
      const list = blocks ?? [];
      const idx = list.findIndex((b) => b.id === after.id);
      const next = list[idx + 1];
      if (!next) {
        order = String(Number(after.orderIndex) + 1000).padStart(6, '0');
      } else {
        const a = Number(after.orderIndex);
        const b = Number(next.orderIndex);
        order = a + 1 < b ? String(Math.floor((a + b) / 2)).padStart(6, '0') : `${after.orderIndex}1`;
      }
    } else {
      const last = (blocks ?? [])[(blocks ?? []).length - 1];
      order = last ? String(Number(last.orderIndex) + 1000).padStart(6, '0') : '001000';
    }
    const block = await createEntity(db.blocks, {
      pageId: page.id, parentBlockId: null, type, orderIndex: order,
      data: type === 'heading' ? { text: '', level: 2 } : type === 'callout' ? { text: '', tone: 'info' } : { text: '' },
      collapsed: false,
    }, 'block');
    const blockCount = await db.blocks.where('pageId').equals(page.id).filter((row) => row.deletedAt === null).count();
    await updateEntity(db.pages, page.id, { blockCount }, 'page');
    setFocusId(block.id);
  }

  async function deleteBlock(id: string) {
    if (!page) return;
    await softDelete(db.blocks, id, 'block');
    const blockCount = await db.blocks.where('pageId').equals(page.id).filter((row) => row.deletedAt === null).count();
    await updateEntity(db.pages, page.id, { blockCount }, 'page');
    notify('Bloco removido.', 'success');
  }

  async function moveBlock(id: string, dir: -1 | 1) {
    const list = blocks ?? [];
    const index = list.findIndex((b) => b.id === id);
    const target = list[index + dir];
    const current = list[index];
    if (!current || !target) return;
    await db.transaction('rw', db.blocks, async () => {
      await db.blocks.update(current.id, { orderIndex: target.orderIndex });
      await db.blocks.update(target.id, { orderIndex: current.orderIndex });
    });
  }

  async function removePage() {
    if (!page) return;
    if (!window.confirm('Excluir esta página? Ela vai para a lixeira e pode ser restaurada depois.')) return;
    await softDeletePage(page.id);
    notify('Página movida para a lixeira.', 'success', { actionLabel: 'Desfazer', onAction: () => { void restorePage(page.id).then(() => navigate(`/pages/${page.id}`)); } });
    navigate('/pages');
  }

  const savingLabel = state === 'saving' ? 'Salvando...' : state === 'error' ? 'Falha ao salvar' : 'Salvo';

  return (
    <div>
      <div className="editor-top">
        <button className="btn btn-ghost btn-sm" onClick={() => navigate('/pages')}><ArrowLeft size={14} />Páginas</button>
        <span>/</span>
        <span>{area?.name ?? 'Sem área'}</span>
        <div className="save-state"><span className={cx('save-dot', state)} />{savingLabel}</div>
      </div>

      <Card className="editor-card">
        <input
          className="editor-title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Sem título"
          aria-label="Título da página"
        />
        <div className="editor-meta">
          <Badge tone="neutral">{page.kind === 'note' ? 'Nota' : page.kind === 'dashboard' ? 'Dashboard' : 'Documento'}</Badge>
          <span className="tiny">editada em {formatDate(dateKey(new Date(page.updatedAt)), { day: '2-digit', month: 'long' })}</span>
          <span className="tiny">{(blocks ?? []).length} bloco(s)</span>
          <button className="btn btn-ghost btn-sm" style={{ marginLeft: 'auto' }} onClick={removePage}><Trash2 size={13} />Excluir</button>
        </div>

        <div className="block-list">
          {(blocks ?? []).map((block, index) => (
            <BlockRow
              key={block.id}
              block={block}
              index={index}
              total={(blocks ?? []).length}
              autoFocus={focusId === block.id}
              onSave={saveBlock}
              onDelete={deleteBlock}
              onMove={moveBlock}
              onEnter={(b) => addBlock('paragraph', b)}
              onAddAfter={(b) => addBlock('paragraph', b)}
              onState={setState}
            />
          ))}
          {(blocks ?? []).length === 0 && <div className="empty-block">Página vazia. Adicione o primeiro bloco abaixo.</div>}
        </div>

        <div className="add-block" aria-label="Adicionar bloco">
          <span className="tiny" style={{ marginRight: 4 }}>Adicionar:</span>
          {(['paragraph', 'heading', 'checklist', 'callout', 'quote', 'code'] as BlockType[]).map((type) => (
            <button key={type} onClick={() => addBlock(type)}><Plus size={11} /> {typeLabel[type]}</button>
          ))}
          <button onClick={() => addBlock('divider')}><Plus size={11} /> Divisor</button>
        </div>
      </Card>

      <div className="tiny" style={{ marginTop: 12, display: 'flex', gap: 8, alignItems: 'center' }}>
        <IconButton label="Voltar" onClick={() => navigate('/pages')}><ArrowLeft size={14} /></IconButton>
        Enter cria um novo bloco · Shift+Enter quebra linha · Ctrl/Cmd+S salva · Backspace em bloco vazio remove.
      </div>
    </div>
  );
}
