# Guild Hexmap

Hexploration campaign companion — map, quests, shop and initiative tracker — served at
the root of [map.jaeg.click](https://map.jaeg.click).

It is **public**, and deliberately so: players identify themselves by typing a name
and never sign in. The admin is one signed-in Supabase account, the one listed in the
`site_admins` table (seeded in the jaeg.click repo). The sign-in is shared across all
of `*.jaeg.click`.

## Where the backend lives

The map shares one Supabase project with the other jaeg.click apps. Everything it owns
lives in its own `hexmap` schema so it can sit alongside them: tables and RPCs are
named without a prefix (`hexmap.quests`, `hexmap.join_quest`), and the client reaches
them with `supabase.schema("hexmap")`. `hexmap` must be listed under the project's
exposed schemas (Project Settings > Data API) or PostgREST will not serve it. Older
migrations and notes below still say `hexmap_quests` and so on: that was the name in
`public` before `hexmap_0006_own_schema.sql` moved it. This repo holds only the web
client; the schema and Edge Functions live in the `supabase/` folder of
[HunterEScheel/jaeg.click](https://github.com/HunterEScheel/jaeg.click):

- **Migrations:** `hexmap_0001_init.sql`, `hexmap_0002_lockdown.sql`,
  `hexmap_0003_schema_catchup.sql`, `hexmap_0004_discord_message_id.sql`,
  `hexmap_0005_purchase_shop_item_buyer.sql`, `hexmap_0006_own_schema.sql`,
  `hexmap_0007_rivers.sql`, `hexmap_0008_npcs.sql`, `hexmap_0009_magic_items.sql`,
  `hexmap_0010_quest_search_areas.sql`, in that order.
- **Edge Functions:** `admin-action`, `generate-quests`, `discord-quest-sync`,
  `discord-finding-post`, `npc-quest-report`. Their secrets are set on the shared
  project — whatever the Discord and quest-generation functions read. There is no
  admin secret; the functions check the caller's JWT against `site_admins`.

Schema changes and function deploys are made from that repo, not this one.

## History of the schema

When the map moved from its own Supabase project into the shared one (while it was
served at `/hexmap` from the collections repo), the committed schema turned out to have
drifted well behind the running database. `hexmap_0003_schema_catchup.sql` exists to
close that gap:

| Missing | What |
|---|---|
| `characters`, `shop_purchases` | Two whole tables the app reads |
| `hexes.challenge_tier`, `.landmark`, `.landmark_name` | Two sat in the schema file as commented-out ALTERs; the third was never written down |
| `quests.end_hex_col`, `.end_hex_row`, `.scheduled_date`, `.completed_at`, `.found_items` | All read by `mapQuest()`; `scheduled_date` is also written by the `join_quest` RPC in 0002, which would have failed against the schema as committed |
| `quests.discord_message_id` | Only the Edge Functions touch it, so reading the client alone missed it (0004) |
| `create_quest_finding`, `purchase_equipment`, `save_character`, `set_quest_active` | Four RPCs the client calls |

The root cause in every case: the old `supabase-schema.sql` carried seven
`-- alter table ... add column` lines that had been run against the live database but
never uncommented. `0003` is additive and idempotent.

### The four reconstructed RPCs

`0003` contains working versions of `create_quest_finding`, `purchase_equipment`,
`save_character` and `set_quest_active`, but they were rebuilt from their call sites —
the real definitions existed only in the old project. `purchase_equipment` in
particular moves gold, so read it before trusting it. To dump the originals from the
old project for comparison:

```sql
select p.proname, pg_get_functiondef(p.oid)
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('create_quest_finding', 'purchase_equipment',
                    'save_character', 'set_quest_active');
```

## If a CSV import complains about a column

The live database is the source of truth, not the schema file, so an export can still
carry a column no migration creates. Before importing, compare the CSV header against
the table:

```sql
select column_name
from information_schema.columns
where table_schema = 'hexmap' and table_name = 'quests'
order by column_name;
```

Anything in the CSV and not in that list is another uncommitted column: add it with
`alter table ... add column if not exists`, and commit the ALTER as a migration in the
jaeg.click repo so the next person starts level.

## Realtime

The live-update subscriptions filter on schema and table name (`schema: "hexmap",
table: "quests"` and so on), so those names have to match the tables exactly — they are not routed through the
`.from()` calls and will silently stop updating if the two drift apart.

## Anonymous players, one signed-in admin

Players' requests are anonymous. That works because the table policies allow public
reads and the RPCs are granted to `anon`.

The admin signs in with the lock button (GitHub, Discord or an email magic link). The
client in `src/supabase.ts` is built with `createBrowserClient` from `@supabase/ssr`,
and on `*.jaeg.click` it keeps the session in a cookie on `.jaeg.click` rather than in
this origin's localStorage, so signing in on any jaeg.click app signs you in here too.
Locally the cookie stays on the host.

`src/hooks/useAdminMode.ts` asks the database whether the signed-in account is the
admin (`rpc('is_site_admin')`), which only decides what the UI shows. Anything that
needs admin rights goes through the `admin-action`, `generate-quests` or
`npc-quest-report` Edge Functions; supabase-js attaches the session's JWT, and the
functions answer 401 ("Sign in as the admin first") without one and 403 ("Not the
admin") for any other account. The client shows that message as it shows other admin
errors.

## NPC-completing one quest from the map

On the map, an admin sees an **NPC Complete** button on any available quest in the
side panel that nobody has joined. It calls `npc-quest-report` with `{ questId }` in
the body, and the function completes exactly that quest instead of letting the AI
pick 1–2: 404 if it doesn't exist, 409 if it isn't `available` or players have
signed up. The recurring/explore rule doesn't apply to a quest the admin names. With
an empty body it behaves as before, which the Rival Party Report button on Active
Quests still relies on.

## Rivers

Rivers run along the borders between tiles, not through them, and live in
`hexmap.rivers`, one row per border. A border belongs to two hexes, so it is stored
once, under the hex whose lower half it bounds: `side` 0 is that hex's lower-right
edge, 1 its bottom, 2 its lower-left. `canonicalEdge()` in `src/utils/hexMath.ts`
folds an upper side (3–5) over to the neighbour's matching lower side, and
`hexMath.test.ts` checks that both hexes name a border the same way.

The admin draws them with the **River** button in the toolbar: while it is on, every
border is a click target, and clicking one adds or removes a river through
`admin-action`'s `set_river`. Rivers don't depend on terrain, so erasing a tile
leaves the rivers around it in place.

## Quests with a hidden objective

In the quest editor, **Hide the objective in a search area** sets a radius of 1 to 8
hexes and the hex the objective is really in (clicked, or picked at random). Players
see the area shaded on the map and "Somewhere within 3 hexes of (4, 2)" on the quest.
The area is centred on the quest's end hex if it has one, otherwise on its own hex.
The admin also sees the real hex, marked with a dashed X. **Reveal Location** on the
quest shows players the hex in place of the area, and **Hide Location** undoes that.

The real hex is never on `hexmap.quests`: everyone can read that table, and Realtime
sends it to every player. It is in `hexmap.quest_objectives`, which only the account in
`site_admins` can read. **Never add `quest_objectives` to the `supabase_realtime`
publication, and never copy it onto the quest** except through `reveal_quest_objective`,
which fills `quests.revealed_col` and `revealed_row`. `useQuestObjectives` reads the
table again whenever the quests change instead of subscribing to it.

`admin-action` saves the hex, end hex, radius and objective together through
`hexmap.set_quest_location`, which refuses an objective outside the area.

Changing an ordinary quest into a hidden one doesn't erase what players already saw:
if its end hex was the objective, move the end hex too.

## NPC generator

The **NPCs** tab is admin-only (it isn't shown to anyone else, and the tables behind
it are readable only by the account in `site_admins`).

- **Setup** holds the lists it rolls from: first names, last names, and any number
  of characteristic categories (Temperament, Occupation, ...) each with its own
  options, one per line. They are one row in `hexmap.npc_config`, saved whole
  through `admin-action`'s `set_npc_config`, which trims, de-duplicates and caps
  them at 10,000 entries per list.
- **Weights:** an option line can end in a weight, `Human x10`, to make it roll ten
  times as often as an unweighted option; `x0.5` halves its odds and `x0` keeps it
  on the list without ever rolling it. Setup shows each option's resulting chance
  once any weight is set. Stored as `{ value, weight }`; options saved as plain
  strings before weights existed read as weight 1. Name lists have no weights.
- **Generate** rolls one first name, one last name and one option per category,
  each category by its weights (`src/utils/npc.ts`). Any field can be typed over or re-rolled, notes added, and
  the NPC saved.
- **Saved** lists kept NPCs (`hexmap.npcs`), searchable by name, trait or note.
  Open one to edit its notes or fields, or delete it (`save_npc`, `delete_npc`).

A saved NPC keeps its traits as rolled, category name included, so renaming or
removing a category later doesn't change NPCs already saved.

## Magic-item catalog

The magic shop stocks from the admin's own catalog, `hexmap.magic_items`, not from
Open5e (mundane weapons and armour still come from Open5e). In the Shop, the admin
opens **Magic Item Catalog** to add an item (rarity, name, description), or to
edit, delete and search the ones there. Writes go through `admin-action`'s
`magic_item_save` and `magic_item_delete`; only the admin can read the table.

**Restock Shop** draws, for each rarity in Restock Settings, that many catalog
items of that rarity at random (fewer if the catalog has fewer), then adds each
enabled restock rule's dice roll of its item. An item already in stock has its
quantity raised rather than getting a second row. The restock-rule search
searches the catalog.

Each item's `slug` is its name lower-cased and hyphenated, and is what
`shop_inventory.item_index` and `shop_restock_rules.item_index` hold. Those match
the Open5e slugs already stored, so adding "Bag of Holding" to the catalog lines
up with an existing Bag of Holding rule or stock row. A rule whose item is not in
the catalog still stocks, without a description.

The Open5e "varies" items (spell scrolls, healing potions, giant-strength potions
and belts) used to be expanded into a variant of the right rarity at restock. The
catalog has no such expansion: add each variant you want as its own item, e.g.
"Potion of Greater Healing" as Uncommon.
