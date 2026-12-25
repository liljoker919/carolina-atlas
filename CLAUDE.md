# CLAUDE.md

Carolina Atlas is a public site for North Carolina civic data (carolina-atlas.com).
Next.js 16 App Router, React 19, TypeScript, Tailwind v4. Hosted on AWS Amplify.

## Commands
- `npm ci`
- `npm run lint`
- `npm run test` (Vitest + React Testing Library)
- `npm run build`

CI runs lint, test and build on every pull request.

## Layout
- `app/`: pages and API routes (`app/api/`)
- `components/`: UI by feature area
- `lib/api/`: data fetching and transformation
- `lib/validation/`: input validation (`lib/utils/validation.ts` is a deprecated re-export)
- `types/`: shared types
- `data/raw/`, `data/dist/`, `scripts/`: source files, generated JSON, parsers

## Raleigh police data
- `Police_Incidents` holds the history. `Daily_Police_Incidents` only holds records
  flagged `yesterday = 'Yes'`, so it cannot answer date queries.
- The code still uses `Daily_Police_Incidents` as of 2026-12-25 (issue #57).
- Date filters need date literals (`reported_date >= DATE '2026-05-14'`), not epoch numbers.
- ArcGIS can return HTTP 200 with an `error` body. Check for it.

## Privacy
- Show block-level addresses only.
- Request an explicit list of fields. Never use `outFields=*`, and never send
  `latitude` or `longitude` to the browser without the owner's approval.
- Never commit personal data (emails, names, user submissions) to this repo or
  put it in a static file. The repo and the site are public.

## Working on an issue
1. Comment with a short plan.
2. Write or update tests first.
3. One issue per pull request. Open it yourself with `gh pr create`, with `Closes #N`
   in the body; do not stop at a "Create PR" link. The owner merges.
4. Stop and ask when a change affects what users see in a way the issue does not
   cover, weakens a privacy rule, adds a paid service, or adds a dependency
   without a permissive license.
5. Finish with a comment: Status (date) / Done / Next / Blockers.

Only claim tests passed if you ran them or CI did.
