import type { EvidenceEntry, Lang, Pattern } from '../../shared/api';
import { PATTERNS } from '../../shared/api';
import { PATTERN_NAMES, t, tx } from '../i18n';
import { CheckIcon, ClipIcon, PencilIcon } from './icons';
import { Avatar, Time } from './thread';

export const EvidenceBoard = ({
  entries,
  lang,
  selected,
  onSelect,
}: {
  entries: EvidenceEntry[];
  lang: Lang;
  selected: string | null;
  onSelect: (id: string) => void;
}) => (
  <section aria-label={t(lang, 'evidenceBoard')} className="rounded-2xl border border-line bg-surface p-4">
    <h2 className="mb-2 text-sm font-semibold text-ink">{t(lang, 'evidenceBoard')}</h2>
    {entries.length === 0 ? (
      <p className="text-sm text-muted">{t(lang, 'evidenceEmpty')}</p>
    ) : (
      <ol className="space-y-2">
        {entries.map((e) => {
          const active = selected === e.id;
          return (
            <li key={e.id}>
              <button
                type="button"
                aria-pressed={active}
                onClick={() => onSelect(e.id)}
                className={`w-full cursor-pointer rounded-xl border-2 p-3 text-left transition-colors ${
                  active ? 'border-accent bg-accent/10' : 'border-line hover:border-accent/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-2 text-sm">
                    {e.from === 'profile' ? (
                      <Avatar name={e.author} size="sm" />
                    ) : e.from === 'source' ? (
                      <ClipIcon className="size-4 text-pin" />
                    ) : (
                      <PencilIcon className="size-4 text-muted" />
                    )}
                    <span className="font-semibold text-ink">{e.author}</span>
                    <Time time={e.time} />
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold ${
                      active ? 'bg-brand text-brand-ink' : 'bg-sunken text-muted'
                    }`}
                  >
                    {active && <CheckIcon className="size-3.5" />}
                    {active ? t(lang, 'pickedEvidence') : t(lang, 'pickEvidence')}
                  </span>
                </div>
                <p className="mt-1 text-[0.93rem] leading-snug text-ink">{tx(e.text, lang)}</p>
              </button>
            </li>
          );
        })}
      </ol>
    )}
  </section>
);

export const PatternPicker = ({
  lang,
  selected,
  onSelect,
}: {
  lang: Lang;
  selected: Pattern | null;
  onSelect: (p: Pattern) => void;
}) => (
  <section className="rounded-2xl border border-line bg-surface p-4">
    <h2 className="mb-2 text-sm font-semibold text-ink">{t(lang, 'pickPattern')}</h2>
    <div className="grid gap-2 sm:grid-cols-2" role="group" aria-label={t(lang, 'kindOfLie')}>
      {PATTERNS.map((p) => (
        <button
          key={p}
          type="button"
          aria-pressed={selected === p}
          onClick={() => onSelect(p)}
          className={`min-h-11 cursor-pointer rounded-full border-2 px-4 py-2 text-left text-sm font-semibold transition-colors ${
            selected === p ? 'border-accent bg-accent/10 text-ink' : 'border-line text-ink hover:border-accent/50'
          }`}
        >
          {tx(PATTERN_NAMES[p], lang)}
        </button>
      ))}
    </div>
  </section>
);
