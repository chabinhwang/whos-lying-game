import type { Lang, Mode } from '../../shared/api';
import { MODES } from '../../shared/api';
import { t } from '../i18n';

const LABEL = { easy: 'modeEasy', detective: 'modeDetective' } as const;
const HINT = { easy: 'modeEasyHint', detective: 'modeDetectiveHint' } as const;

/** Easy (liar only) or detective (liar + proof). Can be switched any time before accusing. */
export const ModePicker = ({ mode, lang, onChange }: { mode: Mode; lang: Lang; onChange: (mode: Mode) => void }) => (
  <div role="radiogroup" aria-label={t(lang, 'modeLabel')} className="grid grid-cols-2 gap-1 rounded-full bg-sunken p-1">
    {MODES.map((m) => {
      const active = m === mode;
      return (
        <button
          key={m}
          type="button"
          role="radio"
          aria-checked={active}
          onClick={() => onChange(m)}
          className={`min-h-11 cursor-pointer rounded-full px-3 py-1 text-center leading-tight transition-colors ${
            active ? 'bg-surface text-ink shadow-sm ring-1 ring-line' : 'text-muted hover:text-ink'
          }`}
        >
          <span className="block text-sm font-bold">{t(lang, LABEL[m])}</span>
          <span className="block text-[0.7rem] font-medium">{t(lang, HINT[m])}</span>
        </button>
      );
    })}
  </div>
);
