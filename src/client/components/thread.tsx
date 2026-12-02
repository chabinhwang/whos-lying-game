import type { ReactNode } from 'react';
import type { Lang, PublicCase, PublicComment, SourceRef } from '../../shared/api';
import { BOARD_NAME, itemId } from '../../shared/api';
import { avatarHue } from '../lib/avatar';
import { SOURCE_KIND_NAMES, t, tx } from '../i18n';
import { CheckIcon, ClipIcon, ClockIcon, EyeIcon, PencilIcon, TargetIcon, UpIcon } from './icons';

export type Phase = 'gut' | 'investigate' | 'result';

export const Avatar = ({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' }) => {
  const dim = size === 'sm' ? 'size-7 text-[0.7rem]' : 'size-9 text-sm';
  return (
    <span
      aria-hidden
      className={`${dim} avatar grid shrink-0 place-items-center rounded-full font-semibold uppercase`}
      style={{ '--hue': avatarHue(name) }}
    >
      {name.slice(0, 1)}
    </span>
  );
};

/** The author's name doubles as the button that opens their profile. */
export const AuthorButton = ({
  author,
  opened,
  onOpen,
  lang,
  small = false,
}: {
  author: string;
  opened: boolean;
  onOpen: (() => void) | null;
  lang: Lang;
  small?: boolean;
}) =>
  onOpen ? (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`${author} · ${t(lang, 'profile')}`}
      className={`-mx-1 inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-full px-1 font-bold text-ink underline decoration-line decoration-2 underline-offset-4 hover:decoration-accent ${
        small ? 'text-xs' : 'text-sm'
      }`}
    >
      {author}
      {opened && <EyeIcon className="size-3.5 text-accent" />}
    </button>
  ) : (
    <span className={`font-bold text-ink ${small ? 'text-xs' : 'text-sm'}`}>{author}</span>
  );

export const Time = ({ time, small = false }: { time: string; small?: boolean }) => (
  <span className={`inline-flex items-center gap-1 text-muted tabular-nums ${small ? 'text-xs' : 'text-sm'}`}>
    <ClockIcon className={small ? 'size-3' : 'size-3.5'} />
    {time}
  </span>
);

export const SourceChip = ({
  source,
  lang,
  opened,
  onOpen,
}: {
  source: SourceRef;
  lang: Lang;
  opened: boolean;
  onOpen: (() => void) | null;
}) => {
  const kind = tx(SOURCE_KIND_NAMES[source.kind], lang);
  const content = (
    <>
      <ClipIcon className="size-4 shrink-0 text-pin" />
      <span className="truncate">
        <span className="font-semibold">{kind}</span> · {tx(source.title, lang)}
      </span>
      {opened && <EyeIcon className="size-3.5 shrink-0 text-accent" />}
    </>
  );
  const cls = `inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-full border px-3 text-sm text-ink ${
    opened ? 'border-accent/50 bg-accent/10' : 'border-transparent bg-sunken'
  }`;
  return onOpen ? (
    <button type="button" onClick={onOpen} className={`${cls} cursor-pointer hover:border-accent/60 hover:bg-line`}>
      {content}
    </button>
  ) : (
    <span className={cls}>{content}</span>
  );
};

export const PostCard = ({
  game,
  lang,
  opened,
  onOpen,
}: {
  game: PublicCase;
  lang: Lang;
  opened: Set<string>;
  onOpen: ((id: string) => void) | null;
}) => {
  const profile = itemId('profile', game.post.author);
  const source = game.post.source;
  return (
    <article className="rounded-2xl border border-line bg-surface p-4">
      <div className="mb-2 flex items-center gap-2">
        <span
          aria-hidden
          className="grid size-8 shrink-0 place-items-center rounded-full bg-brand text-sm font-extrabold text-brand-ink"
        >
          {BOARD_NAME.slice(0, 1)}
        </span>
        <div className="min-w-0 leading-tight">
          <div className="flex items-center gap-1.5 text-xs text-muted">
            <span className="font-bold text-ink">{BOARD_NAME}</span>
            <span aria-hidden>•</span>
            <Time time={game.post.time} small />
          </div>
          <div className="text-xs">
            <AuthorButton
              author={game.post.author}
              opened={opened.has(profile)}
              onOpen={onOpen && game.profiles.includes(game.post.author) ? () => onOpen(profile) : null}
              lang={lang}
              small
            />
          </div>
        </div>
      </div>
      <h1 className="text-[1.3rem] leading-snug font-bold text-balance text-ink sm:text-[1.45rem]">
        {tx(game.post.title, lang)}
      </h1>
      <p className="mt-1.5 text-[0.95rem] leading-relaxed text-ink">{tx(game.post.body, lang)}</p>
      {source && (
        <div className="mt-3">
          <SourceChip
            source={source}
            lang={lang}
            opened={opened.has(itemId('source', source.id))}
            onOpen={onOpen ? () => onOpen(itemId('source', source.id)) : null}
          />
        </div>
      )}
    </article>
  );
};

/** In-game score: shown, never clickable, so it is not mistaken for a real vote control. */
const Score = ({ votes, mine, lang }: { votes: number; mine: boolean; lang: Lang }) => (
  <span
    className={`inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full px-2.5 text-sm font-bold tabular-nums ${
      mine ? 'bg-accent/12 text-accent' : 'bg-sunken text-ink'
    }`}
    aria-label={t(lang, 'votes', { n: votes })}
  >
    <UpIcon className={`size-4 ${mine ? 'text-accent' : 'text-muted'}`} filled={mine} />
    {votes}
  </span>
);

export const CommentCard = ({
  comment,
  lang,
  phase,
  canOpenProfile,
  opened,
  onOpen,
  gutVote,
  onGut,
  suspect,
  onSuspect,
  children,
}: {
  comment: PublicComment;
  lang: Lang;
  phase: Phase;
  canOpenProfile: boolean;
  opened: Set<string>;
  onOpen: ((id: string) => void) | null;
  gutVote: string | null;
  onGut?: () => void;
  suspect?: boolean;
  onSuspect?: () => void;
  children?: ReactNode;
}) => {
  const profile = itemId('profile', comment.author);
  const edits = itemId('edits', comment.id);
  const myGut = gutVote === comment.id;
  const source = comment.source;
  return (
    <article
      className={`rounded-2xl px-3 py-3 transition-colors ${suspect ? 'bg-no-bg ring-2 ring-no/60' : ''}`}
    >
      <div className="flex gap-2.5">
        <div className="flex flex-col items-center">
          <Avatar name={comment.author} size="sm" />
          <span aria-hidden className="mt-1 w-0.5 flex-1 rounded-full bg-line" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs">
            <AuthorButton
              author={comment.author}
              opened={opened.has(profile)}
              onOpen={onOpen && canOpenProfile ? () => onOpen(profile) : null}
              lang={lang}
              small
            />
            <span aria-hidden className="text-muted">•</span>
            <Time time={comment.time} small />
            {comment.editedAt &&
              (onOpen ? (
                <button
                  type="button"
                  onClick={() => onOpen(edits)}
                  className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-full px-1.5 text-xs text-muted italic underline decoration-dotted underline-offset-4 hover:bg-sunken hover:text-ink"
                >
                  <PencilIcon className="size-3.5" />
                  {t(lang, 'edited', { time: comment.editedAt })}
                  {opened.has(edits) && <EyeIcon className="size-3.5 text-accent" />}
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs text-muted italic">
                  <PencilIcon className="size-3.5" />
                  {t(lang, 'edited', { time: comment.editedAt })}
                </span>
              ))}
          </div>
          <p className="mt-1 text-[0.95rem] leading-relaxed text-ink">{tx(comment.body, lang)}</p>
          {source && (
            <div className="mt-2">
              <SourceChip
                source={source}
                lang={lang}
                opened={opened.has(itemId('source', source.id))}
                onOpen={onOpen ? () => onOpen(itemId('source', source.id)) : null}
              />
            </div>
          )}

          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Score votes={comment.votes} mine={myGut} lang={lang} />
            {phase === 'investigate' && myGut && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent">
                <CheckIcon className="size-3.5" />
                {t(lang, 'yourGut')}
              </span>
            )}
            {phase === 'gut' && onGut && (
              <button
                type="button"
                onClick={onGut}
                aria-label={t(lang, 'trustLabel', { author: comment.author })}
                className="ml-auto inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full bg-accent/10 px-4 font-bold text-accent transition-colors hover:bg-accent/20"
              >
                <UpIcon className="size-4" />
                {t(lang, 'trust')}
              </button>
            )}
            {phase === 'investigate' && onSuspect && (
              <button
                type="button"
                aria-pressed={suspect}
                aria-label={t(lang, 'suspectLabel', { author: comment.author })}
                onClick={onSuspect}
                className={`ml-auto inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full px-4 font-bold transition-colors ${
                  suspect ? 'bg-no text-surface' : 'bg-sunken text-no hover:bg-no-bg'
                }`}
              >
                <TargetIcon className="size-4" />
                {suspect ? t(lang, 'suspected') : t(lang, 'suspect')}
              </button>
            )}
          </div>
        </div>
      </div>
      {children}
    </article>
  );
};
