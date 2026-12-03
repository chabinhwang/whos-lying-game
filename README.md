# Who’s Lying?

[한국어](https://github.com/chabinhwang/whos-lying-game/blob/main/README.ko.md)

Who’s Lying? is a daily detective game that runs inside a Reddit post. Read a fictional neighborhood thread, look for contradictions in profiles, sources, and edit histories, then decide which commenter knowingly lied. The game includes 14 cases in English, Korean, Japanese, and Chinese.

We built it to help people practice spotting misinformation while reading Reddit. Each case lets players start with a gut reaction, then check original sources, timestamps, and edits before deciding what to believe. The reveal shows how the same evidence can distinguish an honest mistake from a deliberate lie.

## Play the judging demo

1. Open the [dedicated Reddit demo post](https://www.reddit.com/r/whos_lying_game_dev/comments/1y3nfvj/whos_lying_1_is_the_saturday_night_market/) and select **Start investigating** or **See your result** if you have already played. Select **EN** in the language picker to switch to English.
2. Choose **Easy** to identify the liar or **Detective** to identify the liar and prove they knew. In **Detective**, choose **Use as proof** on the evidence board. Hard cases also ask which kind of lie was used.
3. Select **Trust** on the comment you believe on first impression. Then open profiles, sources, and edits to investigate. Some evidence only appears after you open a connected item.
4. Select a suspect and choose **Accuse**. The result explains the timeline and how the evidence fits. **Play again (practice)** lets you try a different approach. **Share result** creates a spoiler-free card on daily posts and the first demo case.
5. Select **Play next case** on the demo result screen to start the next case in the same Reddit post. The demo runs from Case 1 through Case 14. Regular daily posts show a preview of the next case when one is available.

The [test subreddit](https://www.reddit.com/r/whos_lying_game_dev/) is a private Devvit playtest community. The official [Devvit Admin Helper App](https://developers.reddit.com/apps/devvit-dev-bot) is installed for Reddit administrator access. [Devvit app listing](https://developers.reddit.com/apps/whos-lying-game)

## How the game works

Regular daily posts draw from a weekday schedule with six easy, six medium, and two hard cases. Players can compare first-impression votes and results with others who played the same case. Saved daily results contribute to streaks. The dedicated demo lets judges try the next case immediately and stores each case’s progress separately.

Devvit Web serves React and TypeScript screens inside Reddit. A Hono server uses Devvit Redis to pin each post to its case, save progress, and aggregate results. Case solutions and unrevealed evidence stay on the server until they are needed in play.

**Spoiler warning** The source files in `src/server/cases/` include all case solutions.

## Local development

Use Node.js 24.18 or later.

| Command | Purpose |
| --- | --- |
| `npm ci` | Install dependencies |
| `npm run preview` | Open the local playtest at <http://127.0.0.1:5199> |
| `npm run test:unit` | Run the Vitest suite for cases, verdicts, progress, streaks, and the daily queue |
| `npm run validate:cases` | Run the case validation tests |
| `npm run test:types` | Check TypeScript types |
| `npm run lint` | Run ESLint |
| `npm run build` | Build `dist/client` and `dist/server` |
| `npm run dev` | Playtest on Reddit with a registered Devvit app |

The local preview uses the game client and server routes with in-memory Redis and mock Devvit client APIs. The preview toolbar can change the post, simulated player, viewport, and theme, advance the date, simulate other players, open a share link, or reset local data. Open `/game.html` for the expanded view on its own. Check Reddit-native behaviors such as the share sheet, login prompt, and expanded view on Reddit. [Devvit playtest guide](https://developers.reddit.com/docs/guides/tools/playtest)

| Path | Purpose |
| --- | --- |
| `src/server/cases/` | Localized case files and character profiles, including server-side answers and evidence |
| `src/server/game/` | Case validation, evidence traversal, verdicts, progress, daily scheduling, and streaks |
| `src/server/routes/api.ts` | Hono routes shared by Devvit and the local preview |
| `src/server/routes/{menu,scheduler,triggers}.ts` | Moderator post commands, daily scheduling at 00:00 UTC, and the install-time demo |
| `src/shared/api.ts` | Shared types and spoiler-free share-card formatting |
| `src/client/splash.tsx`, `src/client/game.tsx` | Inline starting screen and expanded investigation |
| `src/client/i18n.ts`, `src/client/components/` | Language handling and gameplay components |

The API routes are `/api/splash`, `/api/init`, `/api/gut`, `/api/look`, `/api/submit`, `/api/practice/look`, `/api/practice/submit`, and `/api/archive`. Responses use `{ ok: true, data }` or `{ ok: false, error: { code, message } }`. The `demoCase` query parameter is available for extra rounds on registered demo posts. Practice rounds leave the original result, aggregate counts, and streak intact.

Post metadata and aggregate stats are stored by post. Logged-in player progress and submissions have a 30-day retention window, with submission storage refreshed on new submissions. Streak records use a 35-day rolling expiry. Signed-out progress is stored locally in the browser and is revalidated by the server if the player signs in. Daily history tracks which cases have been posted and links to their Reddit posts.

## Credits

Built with the Reddit Devvit React starter, Devvit Web, React, TypeScript, Hono, Vite, and Tailwind CSS. The interface uses system fonts and in-code graphics. The fictional cases are part of the game. [Starter](https://github.com/reddit/devvit-template-react) · [Starter license](https://github.com/chabinhwang/whos-lying-game/blob/main/LICENSE)
