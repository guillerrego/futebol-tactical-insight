<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

- Keep wager records owner-scoped in Cloud and use authenticated server functions for all operations; financial history must never be publicly accessible.
- Calculate wager amounts and net results in integer cents using each record's unit-value snapshot; pending bets do not count as losses and pending bets are settled automatically from stored final scores when listed (user can still override).
- Store personal statistics cutoffs as non-privileged account metadata through authenticated server functions; filter balances and breakdowns by wager creation time while retaining the full ledger, so a reset never deletes financial history or affects other accounts.
- Keep the public pick-statistics epoch in a browser-safe helper shared by the score read and statistics page; exclude earlier fixture dates before fetching results, so resets preserve football history and private wagers.
- Filter settlement score reads through the shared kickoff eligibility helper, including cached scores, so every automatic settlement path obeys the same timing gate.
- Share the account session through one root provider; reading football and NBA statistics never requires signing in. The old betting screens stay removed; the user later asked for a minimal `/apostas` registry ("Minhas apostas") on the existing wager layer: manual entry of the real odd taken, stake in R$ stored as units of the R$ 22,22 snapshot, optional app chance, manual status for non-football bets (fixture_id 1 or the ESPN event id never matches API-Football `previsoes`), with profit, ROI, break-even hit rate and app-expected profit (`src/lib/calibracao.ts`). Selections go through a browser-only cupom (`src/lib/cupom.ts`, localStorage with try/catch, max 20): the shared `BotaoCupom` ("+ Cupom") on every market list (football EV+, main and 75%+ markets with the API-Football fixture id so they auto-settle; NBA totals, team points, variations, card markets and player markets with the ESPN event id), "Levar para o cupom" on the daily/combined parlays, manual additions on `/apostas`, and one floating `CupomFlutuante` per page (home, `/jogos`, `/nba`); one selection saves as a single bet, two or more through `salvarMultipla`.
- Keep the wager data layer (owner-scoped table, authenticated server functions, settlement and statistics helpers) in the project even though its screens were removed, so stored financial history survives and the area can be restored without migration.
- Refresh every live list while the tab is visible and on focus or reconnection (wagers and games every 30 seconds, pick statistics every 5 minutes); reuse authenticated reads, and keep the games poll off unless the response came from the stored cache, so the statistics source quota is not burned.
- Build football AI context from saved statistics and pre-kickoff history with venue-specific samples; filter approved markets through the browser-safe AI-specific probability-derived odds helper before limiting candidates and validate output against that list, so generated prose cannot bypass criteria or change public recommendations.
- Generate football AI analyses only on authenticated explicit actions, reuse a content-hashed internal cache, and persist terminal gateway blocks there; this protects paid inference without making public match statistics require login.
- Fetch match status, injuries and season venue/formation statistics only during explicit AI analysis, caching enrichment for one hour; this gives the analyst source-backed context without adding football API traffic to list polling.
- Derive visual opportunity signals in browser-safe helpers from the existing eligible markets and pre-kickoff status, without triggering AI calls; this keeps alerts distinct from paid analysis and avoids new source requests.
- Keep football AI analysis behind an explicit per-match authenticated action with a content-hashed cache and account-scoped snapshots, and do not render an AI summary block above the match lists; the lists lead with the 99play EV+ list, so reopening the app never triggers paid inference.
- Keep bookmaker comparison browser-only and separate from AI selection; compare manually entered decimal quotes against unrounded probability-derived odds without changing recommendations or wager records.
- Expire today's and future-date fixture caches after one hour and include all covered-league fixtures without a global truncation; refresh predictions/odds/injuries only for games not yet started, keep the pre-kickoff analysis of started games, and keep past dates cached.
- Treat API-Football `errors`/HTTP failures as errors (`src/lib/fonte-futebol.ts`): surface an `aviso`/`erro` instead of an empty list, query in batches of 5, never overwrite stored data with a failed fetch, and flag games without source predictions as `dadosIncompletos`.
- Read bookmaker odds (99play) for all mappable markets from its public sportsbook JSON only through an authenticated server function with 10-minute internal caches; EV+ is computed browser-side from them using the app probability blended with the bookmaker-implied probability (outliers dropped), never feeding AI selection or wagers, to bound paid scraping and inference.
- Installability: `public/manifest.json` + icons in `public/`, head tags in the root route, plus the user-requested offline screen: `public/sw.js` caches only `offline.html` and the icon and intercepts navigations network-first, never app code or data, so installed apps cannot be stranded on old code; no `vite-plugin-pwa`.
- The home page (`/`) separates sports with tabs "⚽ Futebol" (default) and "🏀 NBA" (`?aba=nba`); the NBA page body lives in `src/components/NBA.tsx` (`ConteudoNBA`) and is shared by the home tab and the `/nba` route.
- NBA lives in its own `/nba` page fed by the public ESPN scoreboard (the API-Sports free plan blocks current basketball seasons); it never shows bookmaker odds from that feed and stays separate from football wagers.
- NBA predictions use the last 15 completed pre-tipoff regular-season/playoff games, backfilling the previous season when needed; cached ESPN injury reports adjust estimates only from at least three verified historical boxscores without confirmed absentees, never from doubtful players or missing data, to avoid invented injury penalties and future-data leakage.
- Filter football cards and EV+ inputs through the browser-safe visibility helper using the ticking page clock, stored scores and terminal statuses; stale cached status must not leave completed games on screen.
- Render the shared EV+ section on both football pages regardless of session, with explicit sign-in, loading, failure and empty states; odds reads remain authenticated so missing access never looks like a missing feature.
- NBA total-points picks read the 99play main game total and each team's most balanced "Pontos Totais" line (event detail, championship 2980) through an authenticated server function with a 10-minute cache, scored by the app's NBA model and shown only at ≥70%; no paid AI call, to keep the page free of inference cost.
- NBA total-points picks are stored once pre-tipoff in the internal cache (`nba-palpite:{espnId}`) via an authenticated server function and graded publicly from ESPN final scores on `/nba-acertos`, keeping them separate from football pick statistics.
- Compare active NBA totals within ±6 using last-15 history; show and save only the single highest-probability ≥70% alternative per game (key `nba-palpite:{espnId}:variacao`, first pre-tipoff save wins), tagged separately from principal picks; older per-line keys stay in history. Grade equality as a push excluded from hit rates to prevent inflated history.
- NBA player markets (`src/lib/nba-jogadores.ts`, button per not-started game): computed only on explicit request from the whole current season of ESPN boxscores (previous season fills early-season gaps), 50% season + 50% last 10 games with (k+1)/(n+2) smoothing over games with similar minutes (±15%, min 4) when at least 8 exist, each past game scaled by the opponent allowance factor per stat (shrunk n/(n+10), capped ±12%), ×0.95 on back-to-backs and ×0.94 for 28+ min players when the expected margin is 12+ (net points/2 + 2.5 home); highest ladder line ≥80% per player and stat, with the adjustments listed; exclude confirmed absentees, players under 8 games, not in 3 of the team's last 5 games or under 15 minutes; flag doubtful players. Completed boxscores are stored compactly in the internal cache (`nba-box:{espnId}`) and never kept as full JSON in memory; no AI call and no bookmaker odds.
- NBA player picks are saved server-side once pre-tipoff when a game's player markets are computed (`nba-jogador:{espnId}:{playerId}:{stat}`, first save wins) and graded on `/nba-acertos` ("Jogadores" tab) only from boxscores of games the ESPN scoreboard marks completed; a player who did not play is a push excluded from hit rates.
- NBA "Múltipla do dia" (`src/lib/nba-multipla.ts`, explicit button on `/nba`): best non-doubtful ≥80% player leg per not-started game, 4 legs if combined chance ≥45% else 3, odds estimated as fair odds × 0.93 (no bookmaker player odds). Games and team ids come from the ESPN scoreboard server-side; the first parlay built each date is stored (`nba-multipla:{date}`) and always returned afterwards; graded on `/nba-acertos` ("Múltiplas"), a did-not-play leg is voided. Player picks are only stored after the event and teams are verified on the scoreboard.
- NBA "Múltipla combinada" (`src/lib/nba-combinada.ts`, authenticated because it reads 99play lines): per not-started game, pair a non-doubtful player market (candidates: highest line ≥80% and highest line ≥70% per player and stat; the user asked for 70% here only) with "mais de" (main + non-integer alternatives up to 15 below) or "menos de" (main + alternatives up to 15 above) of his team's 99play line or the game total; the measured joint frequency decides, so negatively correlated pairs lose on their own (main lines sit near 50%, so the ≥70% points leg needs lower lines; team alternatives are kept in the 99play cache `odds-99play-nba-totais-v4`); the pair's chance is the real joint hit frequency over the player's adjusted sample (team points use the opponent points factor), pairs need the points leg ≥70% alone and 8+ games; best 3 pairs from different games if combined ≥30% else 2. Points odds are real 99play, player odds estimated; first parlay per date stored (`nba-combinada:{date}`) and graded on `/nba-acertos` ("Combinadas").
- `/nba-acertos` "Calibração" tab compares the app's stated chance with the real hit rate per 5-point band (players, principal totals, variations), graded picks only, and only draws a conclusion from 30+ picks.
