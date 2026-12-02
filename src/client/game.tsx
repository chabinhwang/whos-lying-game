import './index.css';

import { StrictMode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { context, navigateTo, showLoginPrompt, showShareSheet, showToast } from '@devvit/web/client';
import type {
  ArchiveEntry,
  GutData,
  InitData,
  ItemContent,
  Lang,
  LookData,
  Mode,
  OfflineProgress,
  Pattern,
  PracticeSubmitData,
  Progress,
  ResultView,
  ShareData,
  SourceRef,
  StreakView,
  SubmitData,
} from '../shared/api';
import { BOARD_NAME, evidenceFromItems, formatDuration, GAME_NAME, itemId, shareMarks } from '../shared/api';
import { ApiClientError, getJson, postJson } from './lib/api';
import { clearLocal, emptyLocal, loadLocal, saveLocal, type LocalProgress } from './lib/storage';
import { DIFFICULTY_NAMES, ERROR_TEXT, t, tx, useLang, WEEKDAYS } from './i18n';

const MODE_NAME = { easy: 'modeEasy', detective: 'modeDetective' } as const;
import { LangPicker } from './components/langPicker';
import { CommentCard, PostCard, type Phase } from './components/thread';
import { ItemSheet } from './components/sheet';
import { EvidenceBoard, PatternPicker } from './components/board';
import { ResultsScreen } from './components/results';
import { PinIcon } from './components/icons';
import { ModePicker } from './components/modePicker';
import { useMode } from './lib/mode';

/** A replay after the first result. Kept only in memory; the server judges it but stores nothing. */
type Practice = { progress: Progress; result: ResultView | null };
type Ready = {
  status: 'ready';
  data: InitData;
  progress: Progress;
  result: ResultView | null;
  streak: StreakView | null;
  practice: Practice | null;
};
type State = { status: 'loading' } | { status: 'error'; code: string; retry: boolean } | Ready;
type Loaded = { state: State; saved: boolean };

const postKey = (demoCaseId?: string) =>
  `${context.postId ?? 'unknown'}${demoCaseId ? `:demo:${demoCaseId}` : ''}`;
const casePath = (path: string, demoCaseId?: string) =>
  demoCaseId ? `${path}?demoCase=${encodeURIComponent(demoCaseId)}` : path;
/** Wall-clock time for the play timer (kept out of render). */
const stamp = () => Date.now();

const errorText = (error: unknown, lang: Lang): string => {
  if (error instanceof ApiClientError) {
    const known = ERROR_TEXT[error.code];
    return known ? tx(known, lang) : error.message;
  }
  return t(lang, 'genericError');
};

const toOffline = (p: Progress): OfflineProgress => ({ gutVote: p.gutVote, opened: p.opened, startedAt: p.startedAt });
const emptyProgress = (): Progress => ({ gutVote: null, opened: [], items: {}, startedAt: null });

/** The run on screen: the practice replay when one is going, else the real one. */
const viewOf = (r: Ready): Practice => r.practice ?? { progress: r.progress, result: r.result };
/** Puts new progress into whichever run is on screen. */
const withProgress = (r: Ready, progress: Progress): Ready =>
  r.practice ? { ...r, practice: { ...r.practice, progress } } : { ...r, progress };

/**
 * Loads the case. A signed-out player's browser-kept progress is restored;
 * after logging in it is replayed to the server (gut vote, looks, then the
 * submission if there was one) so it is stored and counted.
 */
const fetchState = async (demoCaseId?: string): Promise<Loaded> => {
  const key = postKey(demoCaseId);
  const ready = (data: InitData, progress: Progress, result: ResultView | null, streak: StreakView | null, saved = false): Loaded => ({
    state: { status: 'ready', data, progress, result, streak, practice: null },
    saved,
  });
  try {
    const data = await getJson<InitData>(casePath('init', demoCaseId));
    const local = loadLocal(key);
    if (data.result) {
      clearLocal(key);
      return ready(data, data.progress, data.result, data.streak);
    }
    if (!local) return ready(data, data.progress, null, data.streak);

    if (!data.user.loggedIn) {
      const progress: Progress = { gutVote: local.gutVote, opened: local.opened, items: local.items, startedAt: local.startedAt };
      const result = local.pick
        ? (await postJson<SubmitData>(casePath('submit', demoCaseId), { ...local.pick, offline: toOffline(progress) })).result
        : null;
      return ready(data, progress, result, null);
    }

    const serverEmpty = data.progress.opened.length === 0 && data.progress.gutVote === null;
    if (!serverEmpty) {
      clearLocal(key);
      return ready(data, data.progress, null, data.streak);
    }
    if (local.gutVote) await postJson<GutData>(casePath('gut', demoCaseId), { commentId: local.gutVote });
    const items: Record<string, ItemContent> = {};
    let opened: string[] = [];
    for (const id of local.opened) {
      const r = await postJson<LookData>(casePath('look', demoCaseId), { itemId: id });
      items[id] = r.item;
      opened = r.opened;
    }
    const progress: Progress = { gutVote: local.gutVote, opened, items, startedAt: local.startedAt };
    clearLocal(key);
    if (local.pick) {
      const submitted = await postJson<SubmitData>(casePath('submit', demoCaseId), { ...local.pick, offline: toOffline(progress) });
      return ready(data, progress, submitted.result, submitted.streak, true);
    }
    return ready(data, progress, null, data.streak);
  } catch (error) {
    const code = error instanceof ApiClientError ? error.code : 'NETWORK';
    return { state: { status: 'error', code, retry: code !== 'NO_CASE' && code !== 'NO_POST' }, saved: false };
  }
};

export const App = () => {
  const [demoCaseId, setDemoCaseId] = useState<string>();
  const [lang, setLang] = useLang();
  const [mode, setMode] = useMode();
  const nextCase = (caseId: string) => {
    setDemoCaseId(caseId);
    window.scrollTo({ top: 0 });
  };
  return (
    <GameRound
      key={demoCaseId ?? 'post'}
      demoCaseId={demoCaseId}
      onNextCase={nextCase}
      lang={lang}
      setLang={setLang}
      mode={mode}
      setMode={setMode}
    />
  );
};

const GameRound = ({
  demoCaseId,
  onNextCase,
  lang,
  setLang,
  mode,
  setMode,
}: {
  demoCaseId: string | undefined;
  onNextCase: (id: string) => void;
  lang: Lang;
  setLang: (lang: Lang) => void;
  mode: Mode;
  setMode: (mode: Mode) => void;
}) => {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [sheet, setSheet] = useState<string | null>(null);
  const [sheetBusy, setSheetBusy] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);
  const [suspect, setSuspect] = useState<string | null>(null);
  const [evidence, setEvidence] = useState<string | null>(null);
  const [pattern, setPattern] = useState<Pattern | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const langRef = useRef(lang);
  useEffect(() => {
    langRef.current = lang;
  }, [lang]);

  const apply = useCallback((loaded: Loaded) => {
    setState(loaded.state);
    if (loaded.saved) showToast({ text: t(langRef.current, 'saved'), appearance: 'success' });
  }, []);

  useEffect(() => {
    let alive = true;
    void fetchState(demoCaseId).then((loaded) => {
      if (alive) apply(loaded);
    });
    return () => {
      alive = false;
    };
  }, [apply, demoCaseId]);

  const retry = () => {
    setState({ status: 'loading' });
    void fetchState(demoCaseId).then(apply);
  };

  const ready = state.status === 'ready' ? state : null;
  const view = ready ? viewOf(ready) : null;
  const practicing = Boolean(ready?.practice);
  const loggedIn = ready?.data.user.loggedIn ?? false;

  /** Keeps a signed-out player's progress in the browser. */
  const persist = (progress: Progress, pick: LocalProgress['pick'] = null) => {
    if (loggedIn || practicing) return;
    saveLocal(postKey(demoCaseId), { ...emptyLocal(), ...progress, pick });
  };

  const phase: Phase = !view ? 'gut' : view.result ? 'result' : view.progress.gutVote ? 'investigate' : 'gut';
  const openedSet = useMemo(() => new Set(view?.progress.opened ?? []), [view?.progress.opened]);
  const evidenceEntries = useMemo(() => {
    if (!view) return [];
    const items = view.progress.opened.flatMap((id) => {
      const item = view.progress.items[id];
      return item ? [item] : [];
    });
    return evidenceFromItems(items);
  }, [view]);
  const looksUsed = view?.progress.opened.length ?? 0;
  const detective = mode === 'detective';
  /** Every source the player can see a chip for, by item id. */
  const sourceRefs = useMemo(() => {
    const refs = new Map<string, SourceRef>();
    if (!ready) return refs;
    const add = (ref: SourceRef | null) => {
      if (ref) refs.set(itemId('source', ref.id), ref);
    };
    add(ready.data.game.post.source);
    for (const c of ready.data.game.comments) add(c.source);
    for (const item of Object.values(viewOf(ready).progress.items)) {
      if (item.type === 'profile') for (const e of item.entries) add(e.source);
    }
    return refs;
  }, [ready]);

  // A new step (investigate, results) starts at the top of the page.
  useEffect(() => {
    if (phase !== 'gut') window.scrollTo({ top: 0 });
  }, [phase]);

  const handleGut = async (commentId: string) => {
    if (!ready) return;
    if (ready.practice) {
      const p = ready.practice.progress;
      setState(withProgress(ready, { ...p, gutVote: commentId, startedAt: p.startedAt ?? stamp() }));
      return;
    }
    try {
      const r = await postJson<GutData>(casePath('gut', demoCaseId), { commentId });
      const progress: Progress = { ...ready.progress, gutVote: r.gutVote, startedAt: ready.progress.startedAt ?? stamp() };
      const comments = ready.data.game.comments.map((c) =>
        c.id === r.gutVote ? { ...c, votes: loggedIn ? r.votes : c.votes + 1 } : c
      );
      setState({ ...ready, data: { ...ready.data, game: { ...ready.data.game, comments } }, progress });
      persist(progress);
    } catch (error) {
      showToast(errorText(error, lang));
    }
  };

  const closeSheet = useCallback(() => setSheet(null), []);

  /** Opens an item on the server. There is no limit; each new item adds to the look count. */
  const openItem = async (id: string) => {
    if (!ready) return;
    setSheetBusy(true);
    setSheetError(null);
    const current = viewOf(ready).progress;
    try {
      const r = ready.practice
        ? await postJson<LookData>(casePath('practice/look', demoCaseId), { itemId: id, offline: toOffline(current) })
        : await postJson<LookData>(casePath('look', demoCaseId), { itemId: id, ...(loggedIn ? {} : { offline: toOffline(current) }) });
      const progress: Progress = {
        ...current,
        opened: r.opened,
        items: { ...current.items, [id]: r.item },
        startedAt: current.startedAt ?? stamp(),
      };
      setState(withProgress(ready, progress));
      persist(progress);
    } catch (error) {
      setSheetError(errorText(error, lang));
    } finally {
      setSheetBusy(false);
    }
  };

  /** Shows an item; a new one opens right away once investigating. */
  const openSheet = (id: string) => {
    setSheetError(null);
    setSheet(id);
    if (ready && phase === 'investigate' && !viewOf(ready).progress.items[id]) void openItem(id);
  };

  const handleSubmit = async () => {
    if (!ready || !suspect) return;
    const hard = ready.data.game.difficulty === 'hard';
    if (detective && (!evidence || (hard && !pattern))) return;
    setSubmitting(true);
    setSubmitError(null);
    const pick = {
      mode,
      commentId: suspect,
      evidenceId: detective ? evidence : null,
      pattern: detective && hard ? pattern : null,
    };
    try {
      if (ready.practice) {
        const { result } = await postJson<PracticeSubmitData>(casePath('practice/submit', demoCaseId), {
          ...pick,
          offline: toOffline(ready.practice.progress),
        });
        setState({ ...ready, practice: { ...ready.practice, result } });
        return;
      }
      const { result, streak } = await postJson<SubmitData>(casePath('submit', demoCaseId), {
        ...pick,
        ...(loggedIn ? {} : { offline: toOffline(ready.progress) }),
      });
      setState({ ...ready, result, streak });
      persist(ready.progress, pick);
    } catch (error) {
      setSubmitError(errorText(error, lang));
    } finally {
      setSubmitting(false);
    }
  };

  const resetPicks = () => {
    setSuspect(null);
    setEvidence(null);
    setPattern(null);
    setSubmitError(null);
  };

  const startPractice = () => {
    if (!ready) return;
    resetPicks();
    setState({ ...ready, practice: { progress: emptyProgress(), result: null } });
    window.scrollTo({ top: 0 });
  };

  const exitPractice = () => {
    if (!ready) return;
    resetPicks();
    setState({ ...ready, practice: null });
    window.scrollTo({ top: 0 });
  };

  const shareText = (r: ResultView) => {
    const duration = formatDuration(r.durationSec);
    return [
      `${GAME_NAME} #${r.number} · ${WEEKDAYS[lang][r.weekday]} · ${t(lang, MODE_NAME[r.mode])}`,
      shareMarks(r),
      `${t(lang, 'looksUsed', { n: r.looks })}${duration ? ` · ${duration}` : ''}`,
    ].join('\n');
  };

  const handleShare = async () => {
    if (!ready?.result) return;
    const text = shareText(ready.result);
    const data: ShareData = { verdict: ready.result.verdict, looks: ready.result.looks, mode: ready.result.mode };
    try {
      await showShareSheet({ title: `${GAME_NAME} #${ready.result.number}`, text, data: JSON.stringify(data) });
    } catch {
      try {
        await navigator.clipboard.writeText(text);
        showToast(t(lang, 'copied'));
      } catch {
        showToast(t(lang, 'shareFail'));
      }
    }
  };

  const game = ready?.data.game;
  const demo = ready?.data.demo;
  const nextDemoCaseId = demo?.nextCaseId;
  const hard = game?.difficulty === 'hard';
  const missing = !suspect
    ? t(lang, 'needSuspect')
    : detective && !evidence
      ? t(lang, 'needEvidence')
      : detective && hard && !pattern
        ? t(lang, 'needPattern')
        : null;
  const suspectAuthor = suspect ? game?.comments.find((c) => c.id === suspect)?.author : null;
  const evidenceEntry = evidence ? evidenceEntries.find((e) => e.id === evidence) : null;
  const errorMessage =
    state.status === 'error'
      ? state.code === 'NO_CASE' || state.code === 'NO_POST'
        ? t(lang, 'noCase')
        : state.code === 'NETWORK' && ERROR_TEXT.NETWORK
          ? tx(ERROR_TEXT.NETWORK, lang)
          : t(lang, 'genericError')
      : '';

  return (
    <div className="min-h-full bg-paper">
      <header className="sticky top-0 z-20 border-b border-line bg-paper/95 backdrop-blur">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-2 px-4 py-2">
          <div className="min-w-0">
            <div className="truncate text-base leading-tight font-bold text-ink">
              {game ? t(lang, 'caseN', { n: game.number }) : GAME_NAME}
            </div>
            <div className="truncate text-xs text-muted">
              {game ? `${demo ? t(lang, 'demoLabel') : WEEKDAYS[lang][game.weekday]} · ${tx(DIFFICULTY_NAMES[game.difficulty], lang)} · ${BOARD_NAME}` : BOARD_NAME}
            </div>
          </div>
          <LangPicker lang={lang} onChange={setLang} />
        </div>
        {ready && phase === 'investigate' && (
          <div className="mx-auto max-w-xl px-4 pb-2 text-xs font-semibold text-muted tabular-nums" aria-live="polite">
            👁 {t(lang, 'looksUsed', { n: looksUsed })}
          </div>
        )}
      </header>

      <main className="mx-auto max-w-xl px-4 pt-3">
        {state.status === 'loading' && (
          <div className="space-y-3" aria-busy="true" aria-label={t(lang, 'loading')}>
            {[110, 150, 100, 100, 100].map((h, i) => (
              <div key={i} className="animate-pulse rounded-2xl bg-sunken" style={{ height: h }} />
            ))}
          </div>
        )}
        {state.status === 'error' && (
          <div className="mt-10 rounded-2xl border border-line bg-surface p-6 text-center">
            <p className="text-ink">{errorMessage}</p>
            {state.retry && (
              <button
                type="button"
                onClick={retry}
                className="mt-4 min-h-11 cursor-pointer rounded-full bg-brand text-brand-ink hover:bg-brand-hover px-5 font-bold"
              >
                {t(lang, 'retry')}
              </button>
            )}
          </div>
        )}

        {ready && game && view?.result && (
          <ResultsScreen
            game={game}
            result={view.result}
            streak={demoCaseId ? null : ready.streak}
            lang={lang}
            loggedIn={loggedIn}
            demo={Boolean(demo)}
            onNextCase={nextDemoCaseId ? () => onNextCase(nextDemoCaseId) : undefined}
            onShare={demoCaseId ? undefined : () => void handleShare()}
            onLogin={demoCaseId ? undefined : () => showLoginPrompt()}
            loadArchive={() => getJson<ArchiveEntry[]>('archive')}
            onOpenPost={(url) => navigateTo(url)}
            onPractice={startPractice}
            onExitPractice={exitPractice}
          />
        )}

        {ready && game && view && !view.result && (
          <div className={`space-y-3 ${phase === 'investigate' ? 'pb-32' : 'pb-8'}`}>
            {practicing && (
              <div className="flex items-center justify-between gap-2 rounded-2xl bg-sunken px-3 py-2 text-sm">
                <span className="min-w-0 text-ink">
                  <span className="mr-1.5 font-bold text-accent">{t(lang, 'practiceBadge')}</span>
                  {t(lang, 'practiceBanner')}
                </span>
                <button
                  type="button"
                  onClick={exitPractice}
                  className="min-h-9 shrink-0 cursor-pointer rounded-full px-3 text-xs font-semibold text-accent hover:bg-line"
                >
                  {t(lang, 'backToResult')}
                </button>
              </div>
            )}
            <ol className="flex gap-1 text-xs font-semibold">
              {(['stepGut', 'stepInvestigate', 'stepSubmit'] as const).map((k, i) => {
                const current = (phase === 'gut' && i === 0) || (phase === 'investigate' && i > 0);
                return (
                  <li
                    key={k}
                    aria-current={current ? 'step' : undefined}
                    className={`flex-1 rounded-full px-2 py-1.5 text-center ${
                      current ? 'bg-accent/12 text-accent ring-1 ring-accent/40' : 'bg-sunken text-muted'
                    }`}
                  >
                    {t(lang, k)}
                  </li>
                );
              })}
            </ol>
            <ModePicker mode={mode} lang={lang} onChange={setMode} />
            <section className="rise rounded-2xl border border-mod-line bg-mod-bg p-4">
              <div className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-mod uppercase">
                <PinIcon className="size-3.5" />
                {t(lang, 'question')}
              </div>
              <p className="mt-1 text-lg leading-snug font-bold text-ink">
                {detective ? tx(game.question, lang) : t(lang, 'easyQuestion')}
              </p>
              <p className="mt-2 text-sm leading-snug text-ink/80">
                {phase === 'gut' ? t(lang, practicing ? 'practiceGutHelp' : 'gutHelp') : t(lang, 'investigateHelp')}
              </p>
            </section>
            <PostCard game={game} lang={lang} opened={openedSet} onOpen={openSheet} />
            <h2 className="px-1 pt-1 text-sm font-semibold text-muted">
              {t(lang, 'comments', { n: game.comments.length })}
            </h2>
            {game.comments.map((c) => (
              <CommentCard
                key={c.id}
                comment={c}
                lang={lang}
                phase={phase}
                canOpenProfile={game.profiles.includes(c.author)}
                opened={openedSet}
                onOpen={openSheet}
                gutVote={view.progress.gutVote}
                onGut={() => void handleGut(c.id)}
                suspect={suspect === c.id}
                onSuspect={() => setSuspect((s) => (s === c.id ? null : c.id))}
              />
            ))}
            {phase === 'investigate' && detective && (
              <>
                <EvidenceBoard
                  entries={evidenceEntries}
                  lang={lang}
                  selected={evidence}
                  onSelect={(id) => setEvidence((e) => (e === id ? null : id))}
                />
                {hard && <PatternPicker lang={lang} selected={pattern} onSelect={setPattern} />}
              </>
            )}
          </div>
        )}
      </main>

      {ready && game && phase === 'investigate' && (
        <div className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
          <div className="mx-auto flex max-w-xl items-center gap-3">
            <div className="min-w-0 flex-1 text-sm">
              <div className="truncate text-ink">
                🎯 {suspectAuthor ?? '—'}
                {detective && ` · 📌 ${evidenceEntry ? `${evidenceEntry.author} ${evidenceEntry.time}` : '—'}`}
              </div>
              <div className={`truncate text-xs ${submitError ? 'text-no' : 'text-muted'}`} role={submitError ? 'alert' : undefined}>
                {submitError ?? missing ?? ''}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={missing !== null || submitting}
              className="min-h-11 shrink-0 cursor-pointer rounded-full bg-brand text-brand-ink hover:bg-brand-hover px-5 font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-brand"
            >
              {submitting ? t(lang, 'checking') : t(lang, 'accuse')}
            </button>
          </div>
        </div>
      )}

      {ready && sheet && (
        <ItemSheet
          id={sheet}
          content={view?.progress.items[sheet]}
          lang={lang}
          phase={phase}
          busy={sheetBusy}
          error={sheetError}
          opened={openedSet}
          source={sourceRefs.get(sheet)}
          onConfirm={() => void openItem(sheet)}
          onOpen={openSheet}
          onClose={closeSheet}
        />
      )}
    </div>
  );
};

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
}
