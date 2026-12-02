import type { Lang } from '../../shared/api';
import { LANGS } from '../../shared/api';
import { LANG_LABELS, LANG_NAMES, t } from '../i18n';

/** Four small buttons; tap targets stay at least 36px while fitting a 288px splash. */
export const LangPicker = ({ lang, onChange }: { lang: Lang; onChange: (lang: Lang) => void }) => (
  <div role="group" aria-label={t(lang, 'language')} className="flex shrink-0 rounded-full bg-sunken p-0.5">
    {LANGS.map((l) => (
      <button
        key={l}
        type="button"
        lang={l}
        aria-pressed={lang === l}
        aria-label={LANG_NAMES[l]}
        title={LANG_NAMES[l]}
        onClick={() => onChange(l)}
        className={`grid min-h-9 min-w-9 cursor-pointer place-items-center rounded-full px-1.5 text-xs font-bold transition-colors ${
          lang === l ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'
        }`}
      >
        {LANG_LABELS[l]}
      </button>
    ))}
  </div>
);
