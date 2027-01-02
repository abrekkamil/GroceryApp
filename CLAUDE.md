# Shopping list app

A phone web app: save recipes, plan the week, get one combined shopping list with
prices at a chosen supermarket in the UK or Italy. The full specification is
`BRIEF.md` (kept on the owner's computer, not in git). Read it before starting a stage.

**Status (26 December 2026):** built so far: quantities and recipes (Stage 1), the modern
look, "At home", typed prices, stores and comparison (parts of Stages 3 and 5, built early at
the owner's request), recipe search with built-in dishes, receipts and spending, the quick and
detailed lists with a choice of products, and sharing (Stage 2), which is live from the repository
`GroceryApp` and in use by the owner, several lists in one account, kinds of one thing (Gala or
Pink Lady apples), swiping items, and more Italian stores with prices for Unicoop Firenze.
Added after that, waiting for the owner's approval: reading the Unicoop Firenze prices again every week.
Receipts were tested only on imitation photos drawn for the purpose (`e2e/receipt.jpg` is one),
never on a real one.

**Agreed order from here**, chosen by the owner on 24 December 2026:

1. Recipe search (built). 2. Receipts and spending (built).
3. Quick list and detailed list, with products to choose from different stores (built).
4. Sharing: logins, and several people changing one list (Stage 2 of the brief, built).
   Several lists in one account, kinds of one thing, and swiping items (built).
5. More Italian stores (live). A weekly read of the Unicoop Firenze prices (live, part of Stage 4).
   A weekly read of Morrisons was approved, but the shop refuses it (see "Reading store pages").
6. One plain list where no prices are kept up to date, chosen by the owner on 1 January 2027 (live).
   Sections for items the app does not know (live since 2 January 2027).
   Next, after approval: another way to fresh prices for other stores, flyer links, loyalty cards.

## Commands

| Task | Command |
| --- | --- |
| Install | `npm install`, then `npx playwright install chromium webkit` |
| Run while editing | `npm run dev` |
| Unit tests (about 6 s) | `npm test` |
| Type check | `npm run typecheck` |
| Phone-size browser tests (about 2 min) | `npm run test:e2e` (builds a copy in `dist-e2e` first) |
| Build | `npm run build` |
| Try the built app | `npm run preview` |
| Read the Unicoop Firenze prices again (about 7 min, GitHub does it weekly) | `node scripts/refresh-prices.ts` |
| Redraw icons after editing `public/icon.svg` | `node scripts/make-icons.mjs` |

**Deploy:** push to `main`. `.github/workflows/deploy.yml` tests, builds and publishes
`dist` to GitHub Pages. The repository's Settings, Pages, Source must be "GitHub Actions".
The repository is `GroceryApp`, and Pages needs it to be public on a free plan.

**Weekly prices:** `.github/workflows/refresh-prices.yml` runs every Friday, on a push that changes
it, or by hand (GitHub, Actions, "Refresh prices", Run workflow). It needs no key. It commits
`public/prices/unicoop-firenze.json` to `main` as `github-actions[bot]` and then starts the deploy,
so run `git pull --rebase` before pushing. A failed run changes nothing, and its page says why.

**Setting up sharing**, done by the owner, never with a password or secret key in this project:

1. Supabase, SQL Editor: paste `supabase/schema.sql` and run it. Do so again whenever it changes.
2. Supabase, Authentication, Sign In / Providers, Email: without an email service of one's own,
   Supabase sends confirmation emails only to the project's own team. So either turn "Confirm
   email" off, or set up SMTP. Once everybody has an account, turn off new sign-ups.
3. `.env.local` on this computer, and Settings, Secrets and variables, Actions, Variables on
   GitHub: `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` (see `.env.example`). Without them the
   app is built without sharing.

## Rules for the whole project

- One stage at a time, in the brief's order. Stop at the end of each, show the test
  results and what to try on a phone, and wait for approval.
- Write a stage's tests first, then the code.
- Never put an API key in browser code or in git. The one exception is Supabase's publishable
  key, which is made to be public: it is kept out of git but ends up in the built app.
- Never invent a price. If a look-up fails, the item is unpriced.
- Do not get round a site that blocks automated access.
- British English in the interface, and no em dashes (a test checks this).

## How it fits together

- `src/domain/`: plain functions with no database or network. `parse.ts` reads a recipe
  line, `match.ts` finds the ingredient, `units.ts` converts, `combine.ts` builds the
  list, `status.ts` works out what is still to buy, `ingredients.ts` is the product list
  (over 400, including household goods). `kinds.ts` adds the kinds of some of them, each an
  ingredient of its own with `kindOf`, so that it has its own prices.
  `sections.ts` guesses the section of the shop for anything that is not in that list.
  `pricing.ts` chooses a price and product (`PriceBook`), `compare.ts` compares stores,
  `rows.ts` joins list, prices and home stock into what the screens show.
  `choices.ts` lists what each store has for one item, and finds products by typing.
- `src/domain/cookbook.ts` holds the built-in dishes, written for this app: ingredients only,
  no method. `search.ts` ranks results for these and for the user's own recipes.
- **Receipts:** `src/reader/` turns a photo into lines of text on the phone (`photo.ts` cleans and
  straightens it, `read.ts` runs Tesseract). It is loaded only when needed. `src/domain/receipt.ts`
  turns the lines into shop, date, total, items and prices, `review.ts` holds what the user is
  checking and which prices may be saved, `src/data/receipts.ts` saves it, `spending.ts` adds up.
- `src/data/names.ts` changes which names the app knows, then reads everything saved again.
  It also runs once at start-up after an update that changed the product list.
- `src/data/`: everything saved on the phone (IndexedDB through Dexie), and backups.
  Tables follow section 5 of the brief. Ids are UUIDs and deletions are marked, so that
  they can be shared.
- **Sharing:** the phone's own database stays the one the screens use. `sync.ts` compares it with
  what was sent before (table `sent`), sends the difference and fetches what is new, so no other
  code has to report a change. `live.ts` decides when, `cloud.ts` is the only file that talks to
  Supabase, `space.ts` and `household.ts` keep several lists on one phone, and `switching.ts`
  changes from one to another.
  `supabase/schema.sql` holds the tables and access rules. All kinds of rows go in one table,
  `entries`, as the phone keeps them.
- **The two lists** are one list of the week's items plus the table `detailed`, which says which
  items have moved on and the store chosen for each. `src/data/lists.ts` moves and picks.
  `ListScreen` is the quick list, `DetailedScreen` the detailed one, `CompareScreen` opens from it.
  `showsDetailed` in `src/data/prices.ts` says whether there is a detailed list at all.
- **Swiping:** `SwipeRow` is the gesture, `useRowActions` what it does on both lists, `Toast` the
  message with "Undo". Right ticks the item, and the message offers "I already had it", which puts
  it in "At home" and takes it out of the total. Left deletes.
- `src/screens/`, `src/components/`: the interface. Routes use the `#` part of the address.
- `src/domain/priceTest.ts` holds the 120 prices of the owner's test on 23 December 2026, and
  15 of apples found by web search a day later. They follow the normal rules for online prices,
  so they stop being used on 6 and 7 January 2027. Delete it when other stores have real look-ups.
- **Unicoop Firenze's prices:** `unicoopFirenzeProducts.ts` lists 108 products (85 things) with the
  shop's numbers and sizes. To follow another product, add a row. `scripts/unicoopFirenze.ts` reads its
  page, and `public/prices/unicoop-firenze.json` holds the prices. The phone fetches that file from
  the app's own site when it opens (`src/data/found.ts`) and keeps it in `settings` under
  `foundOnline`. The file is left out of the offline copy, so new prices never cause "A new version
  is ready". The scripts run in Node as they are: import with `.ts`, and only types from files that
  import others.
- `tests/brief-*.test.ts` hold the brief's own tests. Do not loosen them.

## Decisions to keep

- **Never guess an ingredient.** If any word is left over that is not a known size or
  preparation word, the line stays "not recognised" and the app only suggests a match.
  Be careful adding to `DESCRIPTORS` in `match.ts`: "ground" would turn ground ginger
  into fresh ginger.
- **A section may be guessed, a product never.** Everything outside the product list,
  such as plain "chicken", used to end up under "Other". `placeOf` goes by the words: the last one that says
  something in English ("lemon tea" is tea), the first in Italian ("torta di mele" is cake). It is worked
  out whenever the list is shown, never saved, so a better word list also helps items already there.
  Such an item still has no product and no price. To add a word, put it in `WORDS`.
- **The user's choice of section wins.** An unknown item has "Section" in its details. Choosing one
  makes it an ingredient of the user's own (`chooseAisle`), so every phone that shares the list
  gets it, and it is remembered.
- **Kinds.** A line says "apples" until a kind is chosen, on either list. The choice is kept in
  `detailed.kind`, so the line's `key` stays the same. A kind that was typed ("gala apples") is a
  line of its own. "Any kind" can be priced with any of them, but a chosen kind only with its own
  price. At home, any kind does for plain apples, and apples of an unknown kind do for any, but
  Gala never stands in for Pink Lady (`homeForAll` and `takeFrom` in `home.ts`).
- Fruit sold by the piece keeps its pack as pieces (`gPerPiece` links it to grams), so the app shows
  a price each, not a price per kg that no store gave.
- **Never guess a size.** Cups, glasses and packs that differ between countries keep
  their own line. Typical weights in `ingredients.ts` cover only pieces, spoons and tins.
- Pieces are rounded up only when shown, after adding.
- A pinch, a drizzle and "q.b." mean no quantity.
- A line's `key` must not change when the plan changes, or ticks are lost.
- **Prices:** whole pence or cents, never fractions. Every price has a source and a date,
  and is never edited: a new one is added. The order is the user's own price, an online
  price under 14 days old, the user's own price over 30 days old (marked "Check price"),
  then no price. No national averages, because there is no real source for them yet.
- The app picks the cheapest own-brand product that covers the amount. A brand is used only
  when there is no own-brand price, or when the user chose it.
- **No detailed list without prices.** The owner sees no use in it where prices cannot be kept up to
  date. By itself it shows only when a store in use has the user's own price (receipt or typed) or
  one read every week. Prices found a single time (`once`, in `priceTest.ts`) do not count, so the UK
  starts with one plain "Shopping list" without stores or prices. It then holds the items of both
  lists, and nothing moves, so the detailed list comes back as it was. Settings has Automatic, Always
  and Never.
- **Everything new starts on the quick list**, typed or from a recipe, and shows no price there.
  Only the detailed list counts in the total and the comparison. If an item is already on the
  detailed list, more of it joins it there, and the quick list says so.
- A mark on the detailed list is kept by item, not by line `key`, so it covers every line of it.
  It ends when the item is put away or has left the list.
- An item on the detailed list is bought at the store chosen for it, or else the store at the top.
- "2 butter" typed by hand means two packs, unless the thing is really counted, like eggs or
  bananas. Recipe lines are never read that way.
- Loose food without an amount shows its price per kg, and is not in the total.
- Items without an amount are compared between stores only when the packs are the same size.
  Otherwise one onion would look cheaper than a kilo of onions.
- No store is called cheapest unless at least 70% of the list has a price at every store.
- **Receipts are read on the phone**, with no key, server or cost, and the photo is never sent or
  kept. The brief suggested Claude for this. It can be added if real receipts read badly, but
  needs a server for the key and a monthly limit.
- A receipt's prices are saved only if its items add up to the total, or the user says they
  checked them. A doubtful number is marked, and settled only when one reading fits the total.
- A receipt cannot be saved without its total. The sum of the items may be missing a line.
- A price is ticked for the user only when the product is certain and its size or weight is known.
  Brands and shortened names are only suggested. What the user answers is kept in `receiptNames`,
  apart from the names used for recipes.
- Prices from a receipt carry its date and `receiptId`. Deleting the receipt stops them counting.
- Pounds and euros are never added together.
- "Coop" is several separate co-operatives with their own prices. The online ones here are from
  Unicoop Etruria, and the app says so next to each (`onlineFrom` in `stores.ts`).
- Unicoop Firenze and Carrefour Express are stores of their own, because their prices differ from
  other Coops and big Carrefours. `receipt` in `stores.ts` says how they are named on a receipt.
  Carrefour's Italian shops are being renamed GS by a new owner, until 2028. Then rename them here,
  but keep the ids, which prices and receipts refer to.
- Stores marked `extra` are compared only once they are turned on or a receipt is saved.
- A store with no price for anything on the list is left out of the comparison, and the screen says
  so. Otherwise turning on a store without prices would stop every comparison.
- Settings that hold a list (stores, cards) are changed with `turnStore` and `turnCard`, which start
  from what is saved. Starting from what is on screen lost quick taps.
- **A price is read only when the whole page fits:** the product's number, the pack the app knows, and
  the price against the price per kg. Anything not understood, such as a price for members, is
  skipped. One unreadable page keeps its last price, with its own date, until that is 14 days old. A
  product no longer sold, or in another size, loses its price at once.
- **The weekly read is polite:** `robots.txt` first, one page every 3 seconds or as long as the shop asks,
  an honest name, and it stops at the first refusal. Never make it try again, pretend to be a
  person, or come from somewhere else.
- **At home:** a tick records whole packs. "Put away" moves ticked items home, "Cooked" takes
  a meal's ingredients out, and undo puts back exactly what was taken.
- Food at home goes to the earlier weeks first, so two weeks never count the same food.
- "Need it" and "Buy anyway" win over what is at home, for that week only.
- **Deleting** something typed deletes it. A recipe's ingredient is only left out that week (status
  `off`) and can be put back; the recipe never changes. It returns in full when it is typed again,
  when another meal needs it or when the amount grows, so nothing goes missing unseen (`isOff`).
- Whatever a swipe does must also be on a button, for people who cannot swipe.
- Water in a recipe comes from the tap and is not bought. Water that was typed is on the list.
  Before 24 December 2026 the app dropped it without saying so: never do that with typed items.
- Weeks run Monday to Sunday. Dates are plain `YYYY-MM-DD` text.

- **Each list has its own database on the phone** (`shopping-list-<household id>`, and
  `shopping-list` for the phone's own). They never mix, and any of them opens without a signal.
  The first list an account starts gets everything on the phone. A later one starts without items,
  with the recipes and prices if wanted. Changing list sends what is waiting first, or keeps it. A page keeps to the
  list it opened (`openedSpace`), so that two tabs never send one household's data to another.
- Between two changes to the same thing the later `updatedAt` wins. A change is always later than
  the one it replaces, even on a phone with a slow clock (see the hook in `db.ts`). What to fetch
  is decided by the server's own counter `seq`, never by a clock.
- Everybody in a household can change everything in it. Only the owner invites and removes. A code
  works once, for a week, and only its fingerprint is stored.
- Country, stores and cards are each phone's own for each list, not shared. Recipe lines are not sent: each
  phone reads them from the recipe's text.
- What arrives from the server is checked like a backup file (`isValid`), because another phone
  wrote it.
- Signing out takes all of the account's lists off the phone, after sending what is waiting.
- There is no "forgot password", because it needs an email service. The owner can remove the old
  account from the list and invite the new one.

- **Built-in dishes** become an ordinary recipe of the user's own when first used (`ideaId`
  says which dish it was). Later changes to `cookbook.ts` never alter a saved recipe.
- Dish lines are in English, use only known products and always have an amount, except for
  cupboard items (tests check this). Salt and pepper are left out unless the dish is about them.
- Do not copy recipes from other sites or apps into `cookbook.ts`.
- A meal without a `slot` was planned before lunches existed and counts as dinner.
- "Orzo" alone stays unknown: it is barley in Italian and a pasta shape in English.

## Things to know

- Adding a table means a new `version()` in `src/data/db.ts`, a check in `src/data/backup.ts`,
  or it is left out of backups, and a line in `KEYS` in `src/data/sync.ts`, or it is not shared.
  Its rows need `updatedAt`, and must be marked as deleted, never removed.
- `tests/server.ts` runs `supabase/schema.sql` in a real Postgres in memory (PGlite), as Supabase
  would. `e2e/cloud.ts` answers the browser tests with it. No test reaches the real project.
- Browser tests fix the date at 24 December 2026, because prices expire. All tests use the prices in
  `tests/fixtures/unicoop-firenze.json`, because the published ones change every week and must never
  break a deploy.
- The browser tests of both phones at once need about 8 GB of free memory. With less, some run out of
  their 20 seconds. Then run one phone at a time (`--project=android`, `--project=iphone`).
- GitHub Pages puts every project of one account on one web address, and browser storage
  is shared across it. Lessico Drill lives there too. Keep the names `shopping-list`
  (database and cache) unique, and never delete caches that are not ours.
- Sharing has its own Supabase project, not the one Lessico uses. Every table has row level
  security: a new one needs it too, with a test in `tests/access.test.ts`.
- The reader's files (about 9 MB) are left out of the install and kept from first use by the
  `receipt-reader` cache in `vite.config.ts`. Its language files must keep their own names.
- `createWorker` never settles when it fails to start, so `read.ts` relies on its `errorHandler`.
- Nothing on the quick list may load late above "Add an item": it moves the Add button away
  from the finger.
- Vite allows one preview server at a time, so stop `npm run preview` before the browser tests
  if it is on another port.
- Few products have a price (24 December 2026): 20 at the UK stores, up to 20 at Coop, Conad and
  Eurospin, and 85 at Unicoop Firenze. Everything else, and every other store, is unpriced until the
  user types a price or saves a receipt.
- **Reading store pages** (checked on 24 December 2026, before Stage 4): Tesco and Asda refuse
  automated visits (403), so leave their pages alone. Aldi's pages open, but its terms forbid
  automated collection without written consent. Morrisons refused its product page on 30 December
  2026 (403, "Request blocked"), so leave its pages alone too, although `robots.txt` allows them and
  its terms of sale say nothing about it. The terms at `www.morrisons.com` are for `my.morrisons.com`
  and forbid storing its content in another website. So no UK store can be read every week. Web
  search with `allowed_domains`, as in the brief, needs no visit to a store's site.
  Open Prices (Open Food Facts) had 21 UK prices for December 2026, too few to help, and its
  `robots.txt` closes `/api/` to automated visitors.
  Carrefour Italy refuses automated visits (403), so leave its pages alone. Unicoop Firenze's
  `prenotalaspesa.coopfirenze.it` opens without a login, `robots.txt` allows category and product
  pages but not search, filters or "Carica altri", and its terms of sale, read in full on 26 December
  2026, say nothing about automated reading or reuse. A category page shows 12 products. A product's
  number followed by `.html` leads to its page. An offer shows as the price, with "Prezzo precedente"
  after it, and no end date. "Prodotto non disponibile" means out of stock, with no price on the page, so
  the last one stays until it is 14 days old. The shop let GitHub in on the first run, 1 January 2027.
  Prices in web search results for that shop were old and disagreed (sugar from 0.95 to 1.45, when
  the page said 1.19), so read the page itself.
- Settings is drawn only when its prices are loaded, and the font is asked for in `index.html`. Text that
  came in later moved the switches 161 px down, and a tap hit something else.
- The browser tests turn the detailed list on first (`bothLists` in `e2e/helpers.ts`).
  `e2e/one-list.spec.ts` is about the app as it starts. Run one phone size at a time: both at once
  run short of memory and time out.
- Playwright cannot test offline use in WebKit. Check that on a real iPhone.
- On an iPhone, Safari and the installed app keep separate data.
