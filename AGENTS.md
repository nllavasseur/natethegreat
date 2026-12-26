# Vasseur Estimator

Next.js app on Vercel, deployed from `main`. Supabase backend. Used on iPhones by Nate and his brother.

## Checks
- `npx tsc --noEmit`, `npx eslint <files>`, `npm run build`. There is no test suite.
- `.env.local` points at the live database. Test UI changes against a stub Supabase URL, not real data.

## Working with Nate
- Explain things in plain language. He pushes to `main` to deploy; ask before pushing.
- Fence removal is $5/LF. Contracts should keep their current look and content.

## Vinyl and aluminum prices
- Weatherables retail. For a new price file: `node scripts/build-weatherables-catalog.mjs <file.csv> <YYYY-MM-DD>`
  rebuilds `lib/weatherablesVinyl.json`; aluminum lives in `public/aluminum_pricing_form.csv` and `lib/priceSheet.ts`.
- Vinyl style pictures belong in `public/style-thumbs/vinyl/brochure/styles/<name>.jpg`. Most are still missing:
  weatherables.com was refusing automated requests (HTTP 429) on 2026-12-25.

## Crew app (`/crew`)
- Employees see installs with no prices. The database enforces it: `scripts/supabase_crew.sql` (undo, access report and
  check scripts beside it). Never send crew whole quotes; add fields to `vf_crew_job` one at a time.
- Install days are calculated, not saved. Both calendars use `lib/schedule.ts`.
- Rollout, in order: Nate runs `supabase_access_report.sql` and it's compared with `supabase_crew.sql`; he runs
  `supabase_crew.sql`, then `supabase_crew_check.sql`; only then does an employee get a login.
- Still to do: make the `draft-photos` bucket private (signed links when showing photos, both phones updated, then switch).

## Pending: turn on the photo dimension reader
Nate asked to be walked through this later. The code shipped in `c52365b`
(`app/api/photo-dimensions/route.ts`); it only needs a key. Remove this section once it works.

1. At platform.claude.com, create an account, add about $5 of prepaid credit with auto-reload off, and create an API key.
2. In Vercel: project > Settings > Environment Variables. Add `ANTHROPIC_API_KEY` for Production, marked Sensitive.
   He should paste the key only into Vercel, never into chat.
3. Optional: add `PHOTO_SCAN_EMAILS`, the sign-in emails for him and his brother, comma-separated.
4. Deployments > newest > ... > Redeploy.
5. Test with the 924 Chambers Cir photo. Expected: 70 ft no gate, 38 ft double gate, 108 ft total.
   Real reading accuracy is untested. His squiggle next to a length means a double gate; only handwritten numbers count.
