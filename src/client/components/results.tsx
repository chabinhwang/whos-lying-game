import { useState, type ReactNode } from 'react';
import type { ArchiveEntry, Lang, PublicCase, ResultView, StreakView, TimelineEntry, Verdict } from '../../shared/api';
import { formatDuration, shareMarks } from '../../shared/api';
import { DECOY_NAMES, PATTERN_NAMES, t, tx, VERDICT_HINTS, VERDICT_NAMES } from '../i18n';
import { CheckIcon, ClipIcon, CrossIcon, FlameIcon, PencilIcon, ShareIcon } from './icons';
import { Avatar } from './thread';

const VERDICT_TONE: Record<Verdict, string> = {
  perfect: 'text-pin',
  solved: 'text-yes',
  partial: 'text-pin',
  failed: 'text-no',
};
const VERDICT_EMOJI: Record<Verdict, string> = { perfect: '🌟', solved: '✅', partial: '🟨', failed: '❌' };

const Mark = ({ ok }: { ok: boolean }) => (
  <>
    {ok ? <CheckIcon className="size-4 shrink-0 text-yes" /> : <CrossIcon className="size-4 shrink-0 text-no" />}
    <span className="sr-only">{ok ? '✓' : '✗'}</span>
  </>
);

const decoyName = (reason: string) =>
  DECOY_NAMES[reason] ?? { en: reason, ko: reason, ja: reason, zh: reason };

const KindIcon = ({ kind, author }: { kind: TimelineEntry['kind']; author: string }) =>
  kind === 'source' ? (
    <ClipIcon className="size-4 text-pin" />
  ) : kind === 'edit' ? (
    <PencilIcon className="size-4 text-muted" />
  ) : (
    <Avatar name={author} size="sm" />
  );

const Card = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="rounded-2xl border border-line bg-surface p-4">
    <h2 className="mb-2 text-sm font-semibold text-ink">{title}</h2>
    {children}
  </section>
);

export const ResultsScreen = ({
  game,
  result,
  streak,
  lang,
  loggedIn,
  demo,
  onNextCase,
  onShare,
  onLogin,
  loadArchive,
  onOpenPost,
  onPractice,
  onExitPractice,
}: {
  game: PublicCase;
  result: ResultView;
  streak: StreakView | null;
  lang: Lang;
  loggedIn: boolean;
  demo: boolean;
  onNextCase: (() => void) | undefined;
  onShare: (() => void) | undefined;
  onLogin: (() => void) | undefined;
  loadArchive: () => Promise<ArchiveEntry[]>;
  onOpenPost: (url: string) => void;
  onPractice: () => void;
  onExitPractice: () => void;
}) => {
  const practice = result.practice;
  const [archive, setArchive] = useState<ArchiveEntry[] | null>(null);
  const author = (commentId: string) => game.comments.find((c) => c.id === commentId)?.author ?? commentId;
  const byId = new Map(result.timeline.map((e) => [e.id, e]));
  const easy = result.mode === 'easy';
  const pickedEvidence = result.pick.evidenceId ? byId.get(result.pick.evidenceId) : undefined;
  const answerEvidence = result.answer.evidenceIds.map((id) => byId.get(id)).filter((x): x is TimelineEntry => !!x);
  const stats = result.stats;
  const duration = formatDuration(result.durationSec);
  const verdictRows: Verdict[] = easy
    ? ['solved', 'failed']
    : result.difficulty === 'hard'
      ? ['perfect', 'solved', 'partial', 'failed']
      : ['solved', 'partial', 'failed'];
  const maxVerdict = Math.max(1, ...verdictRows.map((v) => stats.verdicts[v]));

  return (
    <div className="space-y-3 pb-8">
      <section className="rise rounded-2xl border border-line bg-surface p-5 text-center">
        <div className="text-xs font-semibold tracking-wide text-muted uppercase">
          {t(lang, 'resultTitle', { n: result.number })} · {t(lang, easy ? 'modeEasy' : 'modeDetective')}
          {practice && (
            <span className="ml-2 rounded-full bg-sunken px-2 py-0.5 text-accent normal-case">{t(lang, 'practiceBadge')}</span>
          )}
        </div>
        <div className="mt-1 text-4xl" aria-hidden>
          {VERDICT_EMOJI[result.verdict]}
        </div>
        <div className={`mt-1 text-3xl font-extrabold ${VERDICT_TONE[result.verdict]}`}>
          {tx(VERDICT_NAMES[result.verdict], lang)}
        </div>
        <p className="mx-auto mt-1 max-w-sm text-sm text-ink/80">
          {easy && result.verdict === 'solved' ? t(lang, 'easySolvedHint') : tx(VERDICT_HINTS[result.verdict], lang)}
        </p>
        <div className="mt-3 text-xl tracking-wide" aria-hidden>
          {shareMarks(result)}
        </div>
        <div className="mt-1 text-sm text-muted tabular-nums">
          {t(lang, 'looksUsed', { n: result.looks })}
          {duration && ` · ${t(lang, 'time', { t: duration })}`}
        </div>
        {result.gutVote && (
          <div className="mt-1 text-sm text-muted">
            {result.gutVote === result.answer.commentId ? t(lang, 'gutFell') : t(lang, 'gutAvoided')}
          </div>
        )}
        {streak && !practice && (
          <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-sunken px-3 py-1 text-sm font-semibold text-accent">
            <FlameIcon className="size-4" />
            {t(lang, 'streakDays', { n: streak.current })}
            <span className="font-normal text-ink/70">· {t(lang, 'perfectCount', { n: streak.perfect })}</span>
          </div>
        )}
        {onNextCase && (
          <button
            type="button"
            onClick={onNextCase}
            className="mt-4 min-h-12 w-full cursor-pointer rounded-full bg-brand px-4 font-bold text-brand-ink transition-colors hover:bg-brand-hover"
          >
            {t(lang, 'nextDemoCase')}
          </button>
        )}
        {practice ? (
          <>
            <p className="mt-3 text-xs text-muted">{t(lang, 'practiceBanner')}</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onPractice}
                className="min-h-11 cursor-pointer rounded-full bg-brand px-3 font-bold text-brand-ink transition-colors hover:bg-brand-hover"
              >
                {t(lang, 'practiceAgain')}
              </button>
              <button
                type="button"
                onClick={onExitPractice}
                className="min-h-11 cursor-pointer rounded-full bg-sunken px-3 font-semibold text-ink hover:bg-line"
              >
                {t(lang, 'backToResult')}
              </button>
            </div>
          </>
        ) : (
          <>
            {onShare && (
              <>
                <button
                  type="button"
                  onClick={onShare}
                  className={`mt-4 flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-full font-bold transition-colors ${
                    onNextCase ? 'bg-sunken text-ink hover:bg-line' : 'bg-brand text-brand-ink hover:bg-brand-hover'
                  }`}
                >
                  <ShareIcon className="size-5" />
                  {t(lang, 'share')}
                </button>
                <p className="mt-2 text-xs text-muted">{t(lang, 'shareNote')}</p>
              </>
            )}
            <button
              type="button"
              onClick={onPractice}
              className="mt-3 min-h-11 w-full cursor-pointer rounded-full bg-sunken font-semibold text-ink hover:bg-line"
            >
              {t(lang, 'practice')}
            </button>
            <p className="mt-1.5 text-xs text-muted">{t(lang, 'practiceNote')}</p>
          </>
        )}
      </section>

      {!loggedIn && !practice && onLogin && (
        <section className="rounded-2xl border border-accent/40 bg-surface p-4">
          <p className="text-sm text-ink">{t(lang, 'notSaved')}</p>
          <button
            type="button"
            onClick={onLogin}
            className="mt-3 min-h-11 w-full cursor-pointer rounded-full border-2 border-accent font-bold text-accent hover:bg-accent/10"
          >
            {t(lang, 'login')}
          </button>
        </section>
      )}

      <Card title={`${t(lang, 'yourPick')} · ${t(lang, 'theAnswer')}`}>
        <dl className="space-y-3 text-sm">
          <div>
            <dt className="text-xs font-bold tracking-wide text-muted uppercase">{t(lang, 'liar')}</dt>
            <dd className="mt-1 flex items-center gap-2 text-ink">
              <Mark ok={result.commentCorrect} />
              <span>{author(result.pick.commentId)}</span>
              {!result.commentCorrect && <span className="text-muted">→ {author(result.answer.commentId)}</span>}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-bold tracking-wide text-muted uppercase">{t(lang, 'proof')}</dt>
            {result.evidenceCorrect !== null && (
              <dd className="mt-1 flex items-start gap-2 text-ink">
                <Mark ok={result.evidenceCorrect} />
                <span>
                  {pickedEvidence ? `${pickedEvidence.author} ${pickedEvidence.time}: ${tx(pickedEvidence.text, lang)}` : result.pick.evidenceId}
                </span>
              </dd>
            )}
            {result.evidenceCorrect !== true &&
              answerEvidence.map((e) => (
                <dd key={e.id} className={`mt-1 rounded-lg bg-yes-bg px-2.5 py-1.5 text-ink ${easy ? '' : 'ml-6'}`}>
                  {e.author} {e.time}: {tx(e.text, lang)}
                </dd>
              ))}
          </div>
          {result.patternCorrect !== null && (
            <div>
              <dt className="text-xs font-bold tracking-wide text-muted uppercase">{t(lang, 'kindOfLie')}</dt>
              <dd className="mt-1 flex items-center gap-2 text-ink">
                <Mark ok={result.patternCorrect} />
                <span>{result.pick.pattern ? tx(PATTERN_NAMES[result.pick.pattern], lang) : '—'}</span>
                {!result.patternCorrect && <span className="text-muted">→ {tx(PATTERN_NAMES[result.answer.pattern], lang)}</span>}
              </dd>
            </div>
          )}
        </dl>
      </Card>

      <Card title={t(lang, 'why')}>
        <p className="text-[0.95rem] leading-relaxed text-ink">{tx(result.explanation, lang)}</p>
        {result.decoys.length > 0 && (
          <div className="mt-3 space-y-2">
            <h3 className="text-xs font-bold tracking-wide text-muted uppercase">{t(lang, 'traps')}</h3>
            {result.decoys.map((d) => (
              <p key={d.commentId} className="rounded-xl bg-sunken px-3 py-2 text-sm text-ink">
                <span className="mr-1.5 font-semibold text-pin">
                  {author(d.commentId)} · {tx(decoyName(d.reason), lang)}
                </span>
                {tx(d.note, lang)}
              </p>
            ))}
          </div>
        )}
      </Card>

      <Card title={t(lang, 'timeline')}>
        <ol className="relative space-y-2 border-l-2 border-line pl-4">
          {result.timeline.map((e) => {
            const isLie = e.id === result.answer.commentId;
            const isProof = result.answer.evidenceIds.includes(e.id);
            return (
              <li key={e.id} className="relative">
                <span className="absolute top-2 -left-[1.4rem] size-2.5 rounded-full border-2 border-surface bg-muted" />
                <div
                  className={`rounded-xl px-3 py-2 ${
                    isLie ? 'bg-no-bg' : isProof ? 'bg-yes-bg' : 'bg-sunken/60'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                    <span className="font-mono font-semibold text-ink tabular-nums">{e.time}</span>
                    <KindIcon kind={e.kind} author={e.author} />
                    <span className="font-semibold text-ink">{e.author}</span>
                    {isLie && <span className="font-bold text-no">· {t(lang, 'liar')}</span>}
                    {isProof && <span className="font-bold text-yes">· {t(lang, 'proof')}</span>}
                  </div>
                  <p className="mt-0.5 text-sm leading-snug text-ink">{tx(e.text, lang)}</p>
                </div>
              </li>
            );
          })}
        </ol>
      </Card>

      <Card title={t(lang, 'crowd')}>
        <p className="text-sm text-ink">
          {stats.gutTotal === 0
            ? t(lang, 'gutNone')
            : t(lang, 'gutCrowd', { m: stats.gutOnLiar, n: stats.gutTotal })}
        </p>
        {stats.participants === 0 || (stats.participants === 1 && result.counted) ? (
          <p className="mt-2 text-sm text-muted">
            {stats.participants === 1 ? t(lang, 'firstDetective') : t(lang, 'noPlayers')}
          </p>
        ) : (
          <div className="mt-3 space-y-1.5">
            {verdictRows.map((v) => {
              const n = stats.verdicts[v];
              const mine = result.counted && v === result.verdict;
              return (
                <div key={v} className="flex items-center gap-2 text-xs tabular-nums">
                  <span className={`w-24 shrink-0 truncate ${mine ? 'font-bold text-ink' : 'text-muted'}`}>
                    {VERDICT_EMOJI[v]} {tx(VERDICT_NAMES[v], lang)}
                  </span>
                  <div className="h-4 flex-1 overflow-hidden rounded bg-sunken">
                    <div
                      className={`h-full rounded ${mine ? 'bg-accent' : 'bg-muted/40'}`}
                      style={{ width: `${Math.max(n ? 4 : 0, (n / maxVerdict) * 100)}%` }}
                    />
                  </div>
                  <span className={`w-7 shrink-0 text-right ${mine ? 'font-bold text-ink' : 'text-muted'}`}>{n}</span>
                </div>
              );
            })}
            <p className="pt-1 text-xs text-muted">
              {t(lang, 'players', { n: stats.participants })} ·{' '}
              {t(lang, 'avgLooks', { n: (stats.looksTotal / Math.max(1, stats.participants)).toFixed(1) })}
            </p>
          </div>
        )}
      </Card>

      <section className="rounded-2xl border border-dashed border-line p-4 text-sm text-ink">{t(lang, 'spoiler')}</section>

      <Card title={t(lang, 'archive')}>
        {archive === null ? (
          <button
            type="button"
            onClick={() => void loadArchive().then(setArchive).catch(() => setArchive([]))}
            className="min-h-11 w-full cursor-pointer rounded-full bg-sunken font-semibold text-ink hover:bg-line"
          >
            {t(lang, 'showArchive')}
          </button>
        ) : archive.length === 0 ? (
          <p className="text-sm text-muted">{t(lang, 'archiveEmpty')}</p>
        ) : (
          <ul className="divide-y divide-line">
            {archive.map((a) => (
              <li key={a.postId} className="flex items-center justify-between gap-2 py-2">
                <div className="min-w-0">
                  <div className="text-xs text-muted tabular-nums">
                    {t(lang, 'caseN', { n: a.number })} · {a.day}
                  </div>
                  <div className="truncate text-sm text-ink">{tx(a.title, lang)}</div>
                </div>
                {a.url && (
                  <button
                    type="button"
                    onClick={() => onOpenPost(a.url!)}
                    className="min-h-11 shrink-0 cursor-pointer rounded-full px-4 text-sm font-semibold text-accent hover:bg-sunken"
                  >
                    {t(lang, 'open')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {!demo && (
        <section className="rounded-2xl border border-mod-line bg-mod-bg p-4 text-center">
          <div className="text-xs font-bold tracking-wide text-mod uppercase">{t(lang, 'comingUp')}</div>
          <p className="mt-1 text-lg font-bold text-ink">{tx(result.teaser, lang)}</p>
        </section>
      )}
    </div>
  );
};
