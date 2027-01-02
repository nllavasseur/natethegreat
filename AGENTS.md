# Vasseur Estimator

Next.js app on Vercel, deployed from `main`. Supabase backend. Used on iPhones by Nate and his brother.

## Checks
- `npx tsc --noEmit`, `npx eslint <files>`, `npm run build`. There is no test suite.
- `.env.local` points at the live database. Test UI changes against a stub Supabase URL, not real data.

## Working with Nate
- Never change how materials, labor or prices are figured without asking him first, even to fix a mistake. Tell him what's off and let him decide.
- Explain things in plain language. He pushes to `main` to deploy; ask before pushing.
- The materials markup, day rate and fence removal per foot are on the Price Sheet (`lib/rates.ts`) and saved with each estimate in
  `materialUnitPrices`. One without them was priced at 20%, $1300 and $5. A saved quote never changes price by itself. Contracts should keep their current look and content.

## Vinyl and aluminum prices
- Weatherables retail. For a new price file: `node scripts/build-weatherables-catalog.mjs <file.csv> <YYYY-MM-DD>`
  rebuilds `lib/weatherablesVinyl.json`; aluminum lives in `public/aluminum_pricing_form.csv` and `lib/priceSheet.ts`.
- Aluminum also comes from Aluminum Fences Direct (`lib/aluminumDistributors.ts`: their styles, sizes, colors, gate shapes and prices under
  `AFD_` keys; posts and gates are shared by a group of styles). Picking it changes the style, picture and line names to theirs, at Nate's
  request, contract included. The distributor itself is never named to customers. A missing price stays blank, never the other one's.
- Pictures came from a file Nate supplied. Both sites refuse automated requests, so gate shapes, extras, caps and latches are drawn
  (`GateDrawing`, `OptionDrawing`). The Specs buttons read `lib/aluminumSpecs.ts`: only what each company publishes, nothing guessed.
- Weatherables' extra parts (latches, arched Toledo gates) go by `WX_` keys, like `AFD_` ones. Anything on the whole fence (rings, caps) is
  added in `rowsForCard`, since a fence can be in more than one stretch.
- Vinyl style pictures belong in `public/style-thumbs/vinyl/brochure/styles/<name>.jpg`. Most are still missing:
  weatherables.com was refusing automated requests (HTTP 429) on 2026-12-25.

- Vinyl post caps: both catalogs hold every 4x4 and 5x5 cap (`capStyles` in Weatherables', `caps` in Homestead's), picked as `vinylCap` and read through `lib/vinylCaps.ts`.
  Drawn in `components/CapShape.tsx`; neither maker has said their photos can be used. Homestead's solar ones are priced by the box. The crew's drawing needs `supabase_crew_catch_up.sql`.

- Gate post spacing (`lib/gateSpacing.ts`): Weatherables sells vinyl gates by the gate (posts 2" wider, 3" for a double), but aluminum by the opening. Aluminum Fences Direct and
  Homestead go by the opening too. Gaps a maker doesn't publish say "Measure"; don't fill them in.
  Ready-made chain link goes by the opening too, less Hoover Fence's, YardGard's and ShopChainLink's usual hinge and latch room. Made to order ones use `chainGateSizes`, like the print.

## Crew app (`/crew`)
- Employees see installs with no prices. The database enforces it: `scripts/supabase_crew.sql` (undo, access report and
  check scripts beside it). Never send crew whole quotes; add fields to `vf_crew_job` one at a time.
- Install days are calculated, not saved. Both calendars use `lib/schedule.ts`.
- Rollout, in order: Nate runs `supabase_access_report.sql` and it's compared with `supabase_crew.sql`; he runs
  `supabase_crew.sql`, then `supabase_crew_check.sql`; only then does an employee get a login.
- Still to do: make the `draft-photos` bucket private (signed links when showing photos, both phones updated, then switch).

## Wood spec sheets
- Nate's build rules, measured with a tape hooked on top of the post: picture framed with 3 pieces of trim has the middle one's top edge at 22"; with
  2, the middle 2x4 is centered between the top and bottom rails. A 6' one with a top cap or flat top has 74" of post, bottom rail 2" off the ground.
  Standard 6' has 68" of post, top rail 2" down it and 6" below the picket tops, bottom rail's top 11" off the ground, the middle centered, 16' rails
  staggered. Posts go 27" deep (8') or 36" (10'). Posts go under 8' apart so 8' and 16' boards reach
  (the materials math still figures 7.5'). No post-by-post layout: he took it out, too many unknowns. Niko's top is 12" tall: three 2x2s
  across (really 1 1/2") with two rows of 3 3/4" openings. Post cap styles keep the same rails but
  the post is 3 1/2" taller: 1 1/2" for a 2x4 on top of the rail and trim, 2" for the cap to sit on. Scalloped dips 6", with the top
  rail 1" below that; the bottom rail is 4" off the ground to its bottom between posts, or 11" to its top with 16' rails. Rail
  styles with wire: 48" of it starting 2" off the ground, a rail along the top and bottom of it, the rest evenly between. Ask him for a style that isn't here; don't guess.
- The drawing is in the contract swipe and on the crew's job page.
- `lib/woodSpecs.ts` repeats the wood rules in `app/estimates/page.tsx` to describe and draw each style. It doesn't price anything. If a rule changes
  there, change it here too.

## More of Nate's wood rules
- Niko, Casto, Mary Jane: bottom rail, a rail at the top of the cut pickets, a 2x4 flat on that, then the lattice or spindles. No middle rail (it's trim).
- Unframed board on board: same rails as standard. Horizontal: 5.5" boards, 1/4" apart, 2" off the ground. Basket weave: no rails, 2x2s centered on
  the posts and one in the middle, boards tight. 1x4 shadowbox: 6' boards 2" off the ground, cap on top. Split rail: set by the posts.
- Hog wire (he calls it cattle panel): the panel is 50" tall, drawn from 2" off the ground. It has a top cap, a 2x4x16 besides the five 2x4x8s a panel. On by default for new estimates.
- Nate checked these and the math is right as is, so don't raise them again: 4 rails a panel on Casto and Mary Jane, no 2x2s on Mary Jane,
  13 boards on 6' horizontal, 14 on basket weave.
- Every shadowbox: pickets 2" off the ground, posts to the top of them, bottom rail's top 11" up like standard, and as much picket above the
  top rail as below the bottom one (5 1/2").
- Four rail poplar gets a box of 3" nails (`fourRailPoplarNails`, new estimates only). He's checking A & M, and lattice panel.

## Vinyl color mixes
- `lib/vinylMix.ts`: each part can be its own color (`vinylParts`), on styles sold in more than one. Posts and caps are catalog prices. Mixed panels are made to order by
  Weatherables (614-771-4805) with no published price, so those and their gates are estimates: the dearest color in the mix. The drawing is saved as the job's style picture.
- `vinylGateStyles`: a gate can be another style than its fence, in the fence's colors, at catalog prices when that style comes in them.

## Homestead vinyl
- The second vinyl distributor. `lib/homestead.ts` has the styles, posts, caps, inserts; `lib/homesteadVinyl.json` the prices, from `node scripts/build-homestead-catalog.mjs <YYYY-MM-DD>`
  (reads their site slowly). Regular retail, white first, standard orders. Nate doesn't want contractor prices or their sales in the app.
- Every name starts with "Homestead", which is how any code tells whose a fence is. Their panels and gates are merged into the catalog in `lib/weatherables.ts`; posts are priced by style.
  Gates go by the whole opening, doubles too. A gate hangs on an end post.
- No photos: their terms say they can't be used. Everything's drawn. Panel heights are only given where their parts add up to one, and the spec sheet says so when it isn't known.
- `check` in the JSON marks prices on their site that look wrong; those show as estimated. Shipping is a line Nate types, left off the contract at $0.
- Nobility (Sharon Fence) is wanted next. It needs Sharon's price list and spec sheets.

## Chain link gates made to order, and openers
- `lib/chainGate.ts`: rolling (cantilever) and swing gates, saved in `materialsDetails.chainLink.custom` by run, so the crew's SQL already sends them. Sizes follow
  ASTM F1184 and F900 (posts, pipe, 40% least tail); the tail is half the opening. The frame's price is typed, in `driveGatePrices` like a driveway gate's. Posts, rollers
  and the latch come out of `chainTakeoff`. The fabricator installs the mesh; it's in his price unless `isOurMesh`. Print: `lib/chainGatePrint.ts`.
- `lib/openers.ts`: LiftMaster openers matched by weight and length to any made to order gate, wood and vinyl driveway gates too. `gate.opener` has the pick, never a price.
  Nate mounts them; an electrician wires them, so the quote says wiring isn't included unless he types the electrician's price.

## Gate gaps
- Nate's rule: the hardware picked sets every gap, to the maker's number (`hardwareGaps`, `chainHardwareGaps`, `lib/hinges.ts`). Where nobody publishes one it's
  typed, and the app says so. Never make one up. Vinyl driveway gates use custom hardware, so Nate always types those. Gates saved without `gapsBy` keep their typed gaps.

## Driveway gates
- Custom welded gates on any wood or vinyl run (`driveGates`, by segment id). Picked only with the gate button beside the segment length, then built in Details. `lib/driveGate.ts` has the sizes, checks and cut list, `lib/driveGatePrint.ts`
  draws the fabricator's two pages, which are also the PDF. Nate's numbers: 1" gaps at the posts and middle, 3/16" posts, 1/8" frame, vinyl hinges welded 6" from top and bottom
  (to center), galvanized hinges usually bolt-on. The ground gap and the height have to be typed. Nate wants everything about these in inches, never feet, typed as decimals or fractions.
- Price: what he types for the fabricator (`driveGatePrices`, never sent to the crew), plus vinyl's steel posts at $400 a 20' stick and powder coating at $800 for a double. A single's isn't known, so it uses that and is marked estimated. Hinges are only added when he types what he paid. Replaces the regular gate, a wood gate's kit and
  framing, and a vinyl gate's 2 stiffeners. The gate breaks its run (`fenceAround`): each short piece beside it gets its own panels, 2x4s and posts, and pickets
  (or vinyl panels) cover the gate too, and a wood one gets 3 2x4s a side on its steel frame, with picture framing's top cap and trim if he picks them. A wood post goes beside each steel one. Its own 2 posts get concrete like any other. Estimates with no driveway gate never go through that.
- Vinyl sleeves sit tight to the steel on the gate's side (Nate), so a bare steel measurement only loses both walls, 5/16". Everything else is between the finished posts.
- He often sets the posts first and measures between them (`postsFirst`, `measured`). That size only goes on the print, never into price or materials, and until it's typed the
  print is stamped for pricing only.
- Wood's middle steel rail: top edge 22" down from the top on picture framed, to match the fence's middle trim, and centered on the rest (Nate).
- Galvanized gate hinges are in `lib/hinges.ts` with the sellers' clearances. Only Nate's own photos are shown; sellers' are linked.
- Vinyl's frame corners are all cut at 45°, and the removable side goes on with 3 plates and screws (Nate). Not confirmed: plates 3" from each end and centered, posts 2" above the gate.

## Chain link
- `lib/chainLink.ts` has the styles, takeoff and starting prices, `lib/chainSpecs.ts` the spec sheet, all from the package Nate sent 2026-12-31. The takeoff matches
  its sample job. It's figured for the whole fence at once, not by stretch like the others. A gate's opening comes out of its stretch, with fence on both sides unless it fills it.
- Prices are what stores publish, some estimated (`isEstimate`). His supplier is Sharon Fence in Columbus (no public prices); he sends them a job's list for a quote before he sells it, so the app only has to be close. Three styles he sent (backstop, temporary, cage) need their own quotes, so they aren't in.
- The photos he sent belong to other companies and aren't cleared for customers, so the app only uses its own drawings (`public/style-thumbs/chainlink`).
  `lib/chainPicture.ts` draws the fence as picked, as an image, and that's saved as the job's style picture (`selectedStyle.thumb`).

## County
- `components/County.tsx` shows the county for an address, from `/api/county` (Census Bureau, then OpenStreetMap). It's kept on the phone, not saved with the
  quote, and isn't on the contract.

## Vinyl spec sheets
- `lib/vinylSpecs.ts`: sizes from Weatherables' "Master CAD" pages (weatherables.com/pages/<style>-<h>ft-cad). Their site blocks automated requests,
  but those pages' text comes back from a web search. Panels go 2" off the ground (Nate). It doesn't price anything.

## Trash
- Clearing a note or a quote out of the trash only hides it (`vf_note_hides.cleared`, `vf_cleared_quotes`). Nothing is erased: payments,
  contracts, photos and hours hang off quotes, and another phone's saved copy could bring a deleted one back.
- The crew's notes leave their screens after 14 days (`app/crew/notes`), except ones not done yet. The office keeps them all.

## Website leads
- A script in Nate's Gmail sends Hibu's form emails to `/api/hibu-lead`. `/leads` shows if it's still connected and makes
  a new script. Nothing links to it, at Nate's request.

## Dig tickets
- Ohio 811, not Michigan's MISS DIG. A script in each person's Gmail (`/leads/dig`, one key each; Cam calls in most of them) sends
  utilities' answers to `/api/dig-mail`. `scripts/supabase_dig.sql` matches them to a job by address, only when exactly one fits.
- Never have the app say it's safe to dig. Show the utilities' own words.

## Contracts and warranty
- Signed in the app or from `/sign/<token>` (`lib/contracts.ts`, `scripts/supabase_contracts.sql`). Each link keeps its own copy of the contract
  and warranty (`lib/warranty.ts`), so later edits don't change it. Signing marks the job Sold and opens its invoice.
- An office phone makes the PDF and files it (`SignedFiler`), since customers can't add to a job's files.
- Warranty requests are emails with "warranty" in the subject, sent by the same Gmail script as dig tickets (`lib/digScript.ts`). Changing that
  script means Nate and Cam each have to paste in a new one.

## Notifications
- Each one's `url` says what to open, like `/calendar?dig=<ticket>`; the page reads it with `askedFor` (`lib/openFrom.ts`). With the app
  already open, `public/notes-sw.js` leaves the url in a cache and the page picks it up. Not tested on a real iPhone by the agent.

## App restarts
- `/restarts` lists when and why the app reloaded on that device. Nothing links to it, at Nate's request.

## Time clock
- Crew clock in from `/crew`; the office fixes and approves on `/time`. `scripts/supabase_time.sql` holds the rules and
  turns it on: the crew's clock stays hidden until it has been run. `scripts/supabase_clock_timer.sql` is the 6 PM reminder.
- Taps are saved on the phone first and sent with their own time. Crew never see pay, prices or labor cost.
- Days and weeks are Ohio's, through `lib/timeMath.ts`. Location is only saved at clock in and out, and is only a flag.
- ADP: RUN has no API for private apps, so the Crew page (`/team`, Hours) makes its Time Sheet Import file (`lib/adpExport.ts`, layout from ADP's
  guide GTSG V0418A). Weekly pay, overtime past 40 in a workweek, crew logins only. Nate and Cam's time is for job costs.
- Nate's rules: they clock out for lunch; driving to the first stop and home from the last isn't paid (`unpaidTime`). Lunch can also be clocked, unpaid; breaks are paid.
- QuickBooks comes next, with its own plan.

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
