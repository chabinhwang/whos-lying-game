import './index.css';

import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { context, getShareData, requestExpandedMode } from '@devvit/web/client';
import type { Difficulty, LText, SplashData } from '../shared/api';
import { DIFFICULTIES, GAME_NAME, isLang, parseShareData } from '../shared/api';
import { getJson } from './lib/api';
import { DIFFICULTY_NAMES, t, tx, useLang, VERDICT_NAMES, WEEKDAYS } from './i18n';
import { LangPicker } from './components/langPicker';
import { ClipIcon, FlameIcon, PencilIcon, UpIcon } from './components/icons';

/** Number, title and difficulty come from postData so the first paint needs no request. */
const readPostData = (): { number: number | null; title: LText | null; difficulty: Difficulty | null } => {
  const data = context.postData;
  const number = data && typeof data.number === 'number' ? data.number : null;
  const rawTitle = data?.title;
  let title: LText | null = null;
  if (typeof rawTitle === 'object' && rawTitle !== null && !Array.isArray(rawTitle)) {
    const entries = Object.entries(rawTitle);
    if (entries.every(([k, v]) => isLang(k) && typeof v === 'string') && entries.length === 4) {
      title = { en: String(rawTitle.en), ko: String(rawTitle.ko), ja: String(rawTitle.ja), zh: String(rawTitle.zh) };
    }
  }
  const difficulty = DIFFICULTIES.find((d) => d === data?.difficulty) ?? null;
  return { number, title, difficulty };
};

/** A wordless hint of the play: a profile, a source and an edit, one of them circled. */
const Teaser = () => (
  <div aria-hidden className="mx-auto w-full max-w-xs space-y-1.5">
    {[
      { w: 'w-[82%]', icon: <span className="avatar size-5 rounded-full" style={{ '--hue': 214 }} />, mark: false },
      { w: 'w-[64%]', icon: <ClipIcon className="size-4 text-pin" />, mark: true },
      { w: 'w-[74%]', icon: <PencilIcon className="size-4 text-muted" />, mark: false },
    ].map((row, i) => (
      <div
        key={i}
        className={`flex items-center gap-2 rounded-2xl border bg-surface px-2.5 py-2 ${row.mark ? 'border-no ring-2 ring-no/25' : 'border-line'}`}
      >
        <span className="grid size-5 shrink-0 place-items-center">{row.icon}</span>
        <span className={`h-2 rounded-full bg-sunken ${row.w}`} />
        <span className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full bg-sunken px-2 py-0.5 text-xs font-bold whitespace-nowrap text-ink tabular-nums">
          <UpIcon className={`size-3.5 ${i === 0 ? 'text-accent' : 'text-muted'}`} filled={i === 0} />
          {[41, 12, 3][i]}
        </span>
      </div>
    ))}
  </div>
);

export const Splash = () => {
  const [lang, setLang] = useLang();
  const initial = readPostData();
  const [data, setData] = useState<SplashData | null>(null);
  const friend = parseShareData(getShareData());

  useEffect(() => {
    const refresh = () => {
      getJson<SplashData>('splash')
        .then(setData)
        .catch(() => setData(null));
    };
    refresh();
    // Returning from the expanded view fires focus; the result may have changed.
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, []);

  const number = data?.number ?? initial.number;
  const title = data?.title ?? initial.title;
  const difficulty = data?.difficulty ?? initial.difficulty;
  const played = data?.played ?? null;
  const streak = data?.streak?.current ?? 0;

  return (
    <div className="flex h-full flex-col overflow-hidden bg-paper px-4 py-3 select-none">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 text-xs font-semibold tracking-wide text-muted uppercase">
          <div className="truncate text-sm font-bold tracking-normal text-accent normal-case">{GAME_NAME}</div>
          {number !== null && (
            <div className="truncate tabular-nums">
              {t(lang, 'caseN', { n: number })}
              {data && ` · ${WEEKDAYS[lang][data.weekday]}`}
              {difficulty && ` · ${tx(DIFFICULTY_NAMES[difficulty], lang)}`}
            </div>
          )}
        </div>
        <LangPicker lang={lang} onChange={setLang} />
      </div>

      <div className="flex flex-1 flex-col justify-center gap-3 py-2">
        <div className="text-center">
          <h1 className="mx-auto max-w-md text-[1.5rem] leading-tight font-bold text-balance text-ink">
            {title ? tx(title, lang) : GAME_NAME}
          </h1>
          {data && (
            <p className="mx-auto mt-2 line-clamp-3 max-w-sm text-[0.92rem] leading-snug text-muted">{tx(data.question, lang)}</p>
          )}
        </div>
        <Teaser />
      </div>

      <div className="space-y-2">
        {friend && !played && (
          <p className="text-center text-sm text-ink">
            {t(lang, 'friendLine', { verdict: tx(VERDICT_NAMES[friend.verdict], lang), looks: friend.looks })}
          </p>
        )}
        <button
          type="button"
          onClick={(e) =>
            requestExpandedMode(e.nativeEvent, 'game', {
              title: number !== null ? `${GAME_NAME} · #${number}` : GAME_NAME,
            })
          }
          className="mx-auto flex min-h-12 w-full max-w-sm cursor-pointer items-center justify-center rounded-full bg-brand text-brand-ink hover:bg-brand-hover px-3 text-base font-bold transition-colors"
        >
          {played ? `${t(lang, 'seeResult')} · ${tx(VERDICT_NAMES[played.verdict], lang)}` : t(lang, 'start')}
        </button>
        <div className="flex h-5 items-center justify-center gap-1.5 text-sm text-muted">
          {streak > 0 ? (
            <>
              <FlameIcon className="size-4 text-accent" />
              <span className="font-semibold text-accent tabular-nums">{t(lang, 'streakDays', { n: streak })}</span>
            </>
          ) : (
            <span className="truncate">{t(lang, 'splashFooter')}</span>
          )}
        </div>
      </div>
    </div>
  );
};

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <Splash />
    </StrictMode>
  );
}
