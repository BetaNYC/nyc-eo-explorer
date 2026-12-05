# How `supersession.json` is made

## Start here: the words this document uses

You do not need to know either repository to read this.

**The data repository** is a second project on GitHub called
`BetaNYC/nyc-executive-orders`. This explorer project reads the JSON files it
produces.

**`eo.json`** is the main file in that project. It holds every executive order
signed in 1974 or later, with its full text. See `eo.json.md`.

**To supersede** means to replace. When a mayor signs a new order that cancels
an older one, the new order supersedes the old one.

**An edge** is 1 link between 2 orders. It says "order A revoked order B". The
whole set of edges makes a graph, which is a network of links.

**The actor** is the order doing the revoking. **The target** is the order being
revoked.

**A citation** is a sentence in 1 order that names another order, such as
"Executive Order No. 21, dated March 3, 1978, is hereby revoked".

**A dangling citation** is a citation the program understood, but whose target is
not in the collection. The order it names was never archived.

**`eo_id`** is the unique name this project gives each order, such as
`2022-EO-021`. An order number alone is not unique, because numbering restarts
under each mayor.

## What this file is

`supersession.json` is the list of links between orders. Today it holds 244
edges, built from 2,291 orders.

It is written by `scripts/run_supersede.py`, which uses
`src/nyc_executive_orders/supersede.py` to do the work.

## What it reads

| Input | Why |
| --- | --- |
| `corpus/eo.json` | The order text, which holds the citations. |
| `../ny-gov-web-registry/data/registry.json` | A list of New York City agencies, used for a separate job described at the end. |

The program reads only text that is already in the collection. It runs no OCR,
makes no network call, and uses no AI model. Every link traces back to a literal
sentence you can read.

## The important problem: a number alone is not enough

If an order says "Executive Order No. 50 is hereby revoked", which order is
that?

Numbering restarts under each mayor, and emergency numbering collides across
administrations. Emergency Executive Order 50 of 2021 and Emergency Executive
Order 50 of 2022 are different orders by different mayors.

So the program refuses to resolve a citation by number alone. It needs a **year**,
and it takes that year from the **cited date**, never from the year of the order
doing the citing.

A citation with no date produces no link. It is recorded as a dangling citation
with the reason `no-year`. That is the honest answer.

## Source 1: the body of the order

This is where most links come from. The program works in 2 stages.

**Stage 1: find every citation.** One pattern finds text of this shape:

```
[Emergency] Executive Order [No.|Nos.|Number] <digits>
    [, dated <Month> <day>, <year>]
    [of <year>]
```

The word "Emergency" at the front decides the series. The year comes from
whichever date form is present.

A year outside 1950 to 2099 is thrown away. A year like 1474 or 2994 is OCR
noise, and it must never build a wrong link.

**Stage 2: find every verb, and see which citations it governs.** A second
pattern finds text of this shape:

```
is | are | hereby is | hereby are   [hereby]   <verb>
```

The verb must be 1 of these:

| Verb group | Verbs | Effect |
| --- | --- | --- |
| Nullifying | revoked, rescinded, superseded, repealed, replaced | Makes a link. Can take the target out of force. |
| Amending | amended | Makes a link. Does **not** take the target out of force. |
| Extending | extended | Makes **no** link. Counted and skipped. |

The pattern requires `is` or `are`. That requirement does real work. It keeps the
order carrying the sentence as the actor. It also excludes the backwards form
"revoked by <other order>", where the roles would be reversed.

Then the program looks **backwards** from the verb and takes every citation in
the same clause. It looks back at most 400 characters, and it stops earlier at
the nearest clause boundary, which is a `§` symbol or the word "Section".

The backwards look is what handles a list:

```
EO A, dated ...; EO B, dated ...; and EO C, dated ..., are hereby REVOKED
```

All 3 orders are revoked by that 1 verb.

**Why extensions make no link.** Text such as "... is extended for five (5)
days" appears 1,616 times. An emergency order expires by operation of law, and
extending it is not the same as replacing it. Modelling expiry is a separate
job. The count is published so the omission is visible.

**Partial edits.** If the citation is directly preceded by a scoping phrase such
as "Section 8 of" or "Paragraph (b) of Section 8 of", the link is marked
`partial: true`. The link is still recorded. But a partial repeal does not take
an order out of force, so it is excluded from the in-force calculation.

## Source 2: the archival stamp

Some older orders carry a routing stamp that city archivists added, such as:

```
XREF: AMENDED BY 'EO 18) 1978"
```

The cleaner moves that stamp off the top of the order into a field called
`dropped_header`, because it is not part of the order. This program reads it
from there.

The roles are **reversed** here. "X amended by Y" means Y acted on X. So the
order carrying the stamp is the **target**, and the cited order is the **actor**.

The pattern is written to tolerate OCR noise. The `)` between the number and the
year is an artifact of the stamp, and a plain space or comma is accepted too.

## What happens to each citation

Each resolved citation takes 1 of 4 routes:

| Outcome | Condition |
| --- | --- |
| A link is recorded | The target is an order in the collection. |
| Nothing happens | The order cites itself. |
| A dangling citation, reason `not-in-corpus` | The target resolved to a real name, but no such order is held. |
| A dangling citation, reason `no-year` | The citation carried no date, so the year could not be fixed. |

Repeated citations of the same order inside 1 document are collapsed into 1 link.

## The output format

The file is a single JSON object with 6 fields.

| Field | Type | What it holds |
| --- | --- | --- |
| `generated_by` | text | The program that wrote the file. |
| `corpus_records` | number | How many orders were read. Today 2,291. |
| `edge_count` | number | How many links were found. Today 244. |
| `edges` | list | The links. See below. |
| `dangling_citations` | list | Citations that produced no link. See below. |
| `extensions_skipped` | number | How many extension citations were counted and skipped. Today 1,616. |

### One edge

```json
{
  "actor": "2022-EO-021",
  "target": "2018-EO-031",
  "verb": "revoked",
  "source": "body-citation",
  "partial": false
}
```

| Field | What it holds |
| --- | --- |
| `actor` | The name of the order doing the revoking or amending. |
| `target` | The name of the order acted on. |
| `verb` | The verb as the order writes it, in lower case. |
| `source` | `body-citation` if found in the order text. `header-xref` if found in an archival stamp. |
| `partial` | True when the citation was scoped to a section or paragraph. |

### One dangling citation

```json
{
  "actor": "2022-EO-008",
  "target": "EO-122",
  "verb": "revoked",
  "source": "body-citation",
  "reason": "no-year"
}
```

The `target` here is a label, not a real order name, because no name could be
minted. `reason` is `no-year` or `not-in-corpus`.

## The 4 fields this pass also writes back into `eo.json`

The same run writes 4 fields into every order record. Those fields are part of
`eo.json`, not of this file, but they are computed here.

| Field in `eo.json` | How it is filled |
| --- | --- |
| `supersedes` | Every target of a link where this order is the actor. Sorted, with duplicates removed. |
| `superseded_by` | Every actor of a link where this order is the target. |
| `in_effect` | See below. |
| `establishes_entity` | See below. |

### `in_effect`

This field takes 1 of 2 values: `false` or empty. **It is never `true`.**

It is `false` when a resolvable order in the collection **wholly** revoked,
rescinded, superseded, repealed or replaced this order. An amendment does not
count, and a partial repeal does not count.

Otherwise it is empty. The project will not claim that a 1970s order is still in
force, because nothing in the text proves that. An empty field is the correct
answer.

Emergency orders are always empty here, because they expire by operation of law
and that is out of scope.

### `establishes_entity`

A separate rule looks for a sentence of this shape:

```
there is hereby established [within <office>,] the|a <Name>
```

The captured name is compared against the agency registry. The comparison folds
case, drops accents, removes punctuation and drops a leading "the".

The name is written into the field **only** when it matches exactly 1 registry
agency **and** the order produced exactly 1 such match. Every other case goes to
a report for a person to review, rather than into the data.

This rule is narrow and catches little. It finds only the sentence shape that
puts the name **after** the verb. The far commoner shape puts the name first,
such as "The Office of the Auditor General ... is hereby established in the
Office of the Mayor". This rule sees none of those.

That gap is why a separate, much larger pass exists. See `mentions.json.md`,
which reads both shapes and records much more.

## What you can rely on

- The program is repeatable. It rebuilds the fields from scratch each run, so
  running it twice never doubles a link.
- The order count never changes. This pass annotates orders; it never adds or
  drops one.
- Every link traces to a literal sentence you can read in the order.
- Nothing is silently dropped. Citations that produced no link are published as
  dangling citations, and skipped extensions are counted.

## What this file does not cover

- **It reads only orders from 1974 onward.** The pre-1974 volumes are not
  scanned by this program. A newer pass does cover them; see `mentions.json.md`,
  section "Pass four".
- **Extensions are not modelled.**
- **No order is ever marked as in force.**
