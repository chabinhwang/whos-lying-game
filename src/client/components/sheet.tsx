import { useEffect, useRef } from 'react';
import type { ItemContent, Lang, SourceRef } from '../../shared/api';
import { itemId, parseItemId } from '../../shared/api';
import { SOURCE_KIND_NAMES, t, tx } from '../i18n';
import { CrossIcon, EyeIcon, PencilIcon } from './icons';
import { Avatar, SourceChip, Time } from './thread';
import type { Phase } from './thread';

const titleFor = (id: string, content: ItemContent | undefined, source: SourceRef | undefined, lang: Lang): string => {
  const parsed = parseItemId(id);
  if (!parsed) return '';
  if (parsed.type === 'profile') return `${parsed.key} · ${t(lang, 'profile')}`;
  if (parsed.type === 'edits') return t(lang, 'editHistory');
  const ref = content?.type === 'source' ? content : source;
  return ref ? `${tx(SOURCE_KIND_NAMES[ref.kind], lang)} · ${tx(ref.title, lang)}` : '📎';
};

const ItemBody = ({
  content,
  lang,
  opened,
  onOpen,
}: {
  content: ItemContent;
  lang: Lang;
  opened: Set<string>;
  onOpen: (id: string) => void;
}) => {
  if (content.type === 'profile') {
    return (
      <div>
        <div className="flex items-center gap-3">
          <Avatar name={content.author} />
          <div>
            <div className="font-semibold text-ink">{content.author}</div>
            <p className="text-sm text-muted">{tx(content.bio, lang)}</p>
          </div>
        </div>
        <h3 className="mt-4 mb-2 text-xs font-bold tracking-wide text-muted uppercase">{t(lang, 'recentActivity')}</h3>
        <ol className="space-y-2">
          {content.entries.map((e) => (
            <li
              key={e.id}
              className={`rounded-xl border p-3 ${e.fromCase === null ? 'border-line bg-surface' : 'border-dashed border-line bg-sunken/60'}`}
            >
              <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                <span className="font-medium">{tx(e.where, lang)}</span>
                <Time time={e.time} small />
                {e.fromCase !== null && <span className="rounded bg-sunken px-1.5 py-0.5">{t(lang, 'fromCase', { n: e.fromCase })}</span>}
              </div>
              <p className="mt-1 text-[0.95rem] leading-snug text-ink">{tx(e.body, lang)}</p>
              {e.source && (
                <div className="mt-2">
                  <SourceChip
                    source={e.source}
                    lang={lang}
                    opened={opened.has(itemId('source', e.source.id))}
                    onOpen={() => onOpen(itemId('source', e.source!.id))}
                  />
                </div>
              )}
            </li>
          ))}
        </ol>
      </div>
    );
  }
  if (content.type === 'source') {
    return (
      <div>
        <div className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
          <span className="font-semibold text-ink">{content.author}</span>
          <Time time={content.time} />
        </div>
        <h3 className="mt-2 text-lg font-bold text-ink">{tx(content.title, lang)}</h3>
        <blockquote className="mt-2 rounded-r-xl border-l-4 border-muted/50 bg-sunken/60 py-2.5 pr-3 pl-3.5 text-[0.97rem] leading-relaxed text-ink">
          {tx(content.body, lang)}
        </blockquote>
      </div>
    );
  }
  return (
    <ol className="space-y-2">
      {content.versions.map((v) => (
        <li key={v.id} className="rounded-xl border border-dashed border-line bg-sunken/60 p-3">
          <div className="text-xs font-semibold text-muted">{t(lang, 'original', { time: v.time })}</div>
          <p className="mt-1 text-[0.95rem] text-ink">{tx(v.body, lang)}</p>
        </li>
      ))}
      <li className="rounded-xl border border-line bg-surface p-3">
        <div className="flex items-center gap-1 text-xs font-semibold text-muted">
          <PencilIcon className="size-3.5" />
          {t(lang, 'current', { time: content.editedAt })}
        </div>
        <p className="mt-1 text-[0.95rem] text-ink">{tx(content.current, lang)}</p>
      </li>
    </ol>
  );
};

/** Bottom sheet for one profile, source or edit history. A new item opens as soon as the sheet does. */
export const ItemSheet = ({
  id,
  content,
  lang,
  phase,
  busy,
  error,
  opened,
  source,
  onConfirm,
  onOpen,
  onClose,
}: {
  id: string;
  /** What the chip that opened this showed, so the header can name an unopened source. */
  source: SourceRef | undefined;
  content: ItemContent | undefined;
  lang: Lang;
  phase: Phase;
  busy: boolean;
  error: string | null;
  opened: Set<string>;
  onConfirm: () => void;
  onOpen: (id: string) => void;
  onClose: () => void;
}) => {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [id, onClose]);

  const title = titleFor(id, content, source, lang);
  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/45" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="rise flex max-h-[85vh] w-full max-w-xl flex-col rounded-t-3xl bg-paper shadow-2xl"
      >
        <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2 font-semibold text-ink">
            {content && <EyeIcon className="size-4 shrink-0 text-accent" />}
            <span className="truncate">{title}</span>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label={t(lang, 'close')}
            className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-muted hover:bg-sunken"
          >
            <CrossIcon className="size-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {content ? (
            <ItemBody content={content} lang={lang} opened={opened} onOpen={onOpen} />
          ) : phase === 'gut' ? (
            <p className="py-4 text-ink">{t(lang, 'voteFirst')}</p>
          ) : error && !busy ? (
            <div className="py-2">
              <p role="alert" className="text-sm text-no">{error}</p>
              <button
                type="button"
                onClick={onConfirm}
                className="mt-3 min-h-12 w-full cursor-pointer rounded-full bg-brand text-brand-ink hover:bg-brand-hover font-bold transition-colors"
              >
                {t(lang, 'retry')}
              </button>
            </div>
          ) : (
            <p className="py-4 text-muted" aria-busy="true">{t(lang, 'opening')}</p>
          )}
        </div>
      </div>
    </div>
  );
};
