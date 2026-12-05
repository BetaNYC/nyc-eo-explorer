# How `mentions.json` is made

## Start here: the words this document uses

You do not need to know either repository to read this.

**The data repository** is a second project on GitHub called
`BetaNYC/nyc-executive-orders`. This explorer project reads the JSON files it
produces.

**An agency** is a part of the New York City government, such as the Department
of Correction or the Office of Management and Budget.

**The registry** is a separate BetaNYC project called `ny-gov-web-registry`. It
holds a list of 317 New York City agencies with their names, acronyms and
websites. **It holds only agencies that exist today.** Every entry is marked
active. This limit shapes everything below.

**A mention** is 1 place in 1 order where an agency name appears.

**A span** is a pair of numbers that says where something sits in a text: the
character it starts at, and the character it ends at.

**The letterhead** is the printed stationery at the top of an order. It reads
`CITY OF NEW YORK` / `OFFICE OF THE MAYOR` / an address.

**A reorganization** means creating, renaming, moving, merging or closing an
agency.

**`eo_id`** is the unique name this project gives each order, such as
`2022-EO-021`.

## What this file is

`mentions.json` is the largest and richest of the input files. It answers 4
questions:

1. Where does each known agency name appear in each order?
2. What other phrases look like agency names but are not on the list?
3. Which sentences create, rename, move, merge or close an agency?
4. Which orders act on which other orders?

Today it records 16,906 name finds, 195 agencies, 7,705 proposed names, 388
reorganization sentences and 353 order-to-order links.

It is written by `lineage/run_scan.py`. That program and its 10 helper files sit
in a directory called `lineage/` and stand alone. They never import the rest of
the data repository.

## What it reads

| Input | What it gives |
| --- | --- |
| `corpus/eo.json` | Orders from 1974 onward, with their text. |
| `corpus/eo_pre1974.json` | Orders from 1946 to 1973, with their text. |
| `../ny-gov-web-registry/data/registry.json` | 317 agencies that exist today. |
| `../ny-gov-web-registry/data/descriptions.json` | Each agency's own description of itself, taken from its website. |
| `lineage/data/extra_agencies.json` | Agencies written in by hand. See below. |
| `lineage/data/name_rules.json` | Decisions about how to match short names. |

All 3,269 orders are read, both eras together. The program never writes to the
collection. It makes no network call and uses no AI model.

## The problem that shapes everything

The registry holds only agencies that exist **today**.

So a body that was closed cannot be in it. The Board of Estimate, the Bureau of
the Budget and the Department of Information Technology and Telecommunications
are all missing. Those are most of the history.

If the program searched for registry names only, it would find nothing from the
past. So there are 2 name passes, and both are published.

## Pass 1: names we already know

### Building the list of names to search for

The program collects every way each agency spells its name: its full name, its
acronym, and every other name recorded for it. That is 592 names from the
registry, plus the hand-written extras.

Then it adds 1 generated shape. The registry writes 48 bodies as "Mayor's Office
of X" or "Mayor's Office for X". The orders very often write the same body as
"Office of X". Measured over the collection, 520 places across 35 names are an
exact registry name with the word "Mayor's" removed. "Office of Management and
Budget" alone is 166 of them.

So the program strips the prefix and adds the short spelling under the **same**
agency. The rule runs 1 way only. It never adds a "Mayor's" to a name that lacks
one, because "Office of the Comptroller" is not a mayoral office and inventing
that spelling would give its text to the wrong body.

The generated spelling is added **last**, and never over a spelling a real source
already supplied. Otherwise a real name would lose its own provenance.

### Short names need a written decision

168 of the 592 names are 5 characters or shorter. Matching those without regard
to capital letters is ruinous:

| Name | Matches ignoring case | Matches respecting case |
| --- | --- | --- |
| `LAW` | 4,949 | 14 |
| `UP` | 221 | 5 |

So each name gets 1 of 3 match rules:

| Rule | Meaning |
| --- | --- |
| `any-case` | Match whatever the capitals. The default for a name longer than 5 characters. |
| `same-case` | The text must use the same capitals. The default for a short name. |
| `never` | Never match this name on its own. Longer names containing it still match. |

A rule written by hand in `name_rules.json` always wins. A safety check lists
every short name that is found more than 200 times and has no written rule. A
test fails the build when that list is not empty, which forces the decision into
a file a person can read.

### The search

All the names are compiled into 1 large pattern, longest name first. The first
match wins, so at any spot the longest name is preferred: "New York City Police
Department" beats "Police Department".

3 details matter:

- **The positions point into the untouched order text.** The text is never tidied
  before the search. So `full_text[start:end]` gives back exactly what was found.
  The **name** is tidied instead, only to look it back up.
- **Spaces inside a name stretch.** Pulling text out of a PDF wraps phrases
  across lines. A name broken after `Department of`, with `Information
  Technology` on the next line, is normal rather than rare.
  Each space in a name is allowed to match any run of whitespace. The recorded
  position stays exact.
- **A name that belongs to 2 agencies pins down neither.** The find is recorded
  with no single agency and a marker saying `several-agencies`. Both agencies'
  pages show it, marked. Picking a winner would invent a fact. 4 names in the
  whole collection are affected.

### The letterhead

Nearly every order opens with `OFFICE OF THE MAYOR` on its stationery. That line
is in the text on purpose: the cleaner trims the header **to** it, so the line
itself stays.

Counting it would put the Office of the Mayor at the top of every table on the
strength of its notepaper. 2,681 of the 16,906 finds are letterhead.

So the find is **marked, never deleted**. A find is marked only when both tests
pass:

1. **The line holds nothing but the name.** Not enough on its own, because
   pulling text out of a PDF drops a real sentence onto its own line often
   enough to matter, such as a sentence that ends `...is hereby established in the`
   and then breaks the line before `Office of the Mayor.`
2. **Another stationery line sits within 3 lines.** The stationery never comes
   alone. The city name, the street address, the postal code or the order number
   is beside it.

A stationery line must be short, at most 6 words. That is what separates
`OFFICE OF THE MAYOR` from a real capital-letter title such as
`ESTABLISHMENT OF THE MAYOR'S MIDTOWN ACTION OFFICE`.

The test is asked only of the mayoral office. Over the whole collection it marked
2,547 finds with no wrong mark in a 40-case hand check. Letting it judge every
agency marked 63 more finds, of which about 30 were plain sentences that OCR had
broken onto their own line. A narrow list is the honest one.

## Pass 2: names we did not know

This pass finds phrases **shaped** like an agency name that are not on the list.
It is not a backstop. It is the pass the history depends on, because a closed
body can appear only here.

The rule reads:

```
[up to 5 capitalized words]  <agency noun>  [an "of"/"for"/"on" tail]
```

The agency nouns are: Task Force, Taskforce, Administration, Corporation,
Commission, Department, Committee, Authority, Division, Council, Bureau, Agency,
Office, Center, Panel, Board, Fund, Unit, Program.

5 rules earn their place, and each has a test behind it:

| Rule | Why |
| --- | --- |
| Small joining words stay inside the name. | Without them, "Taxi and Limousine Commission" is cut to "Limousine Commission". |
| A noun on its own is thrown out. | "Commission" alone was the most common find under a first draft, 1,174 times, and it names nothing. |
| The noun's first letter must be a capital. | Letting it be any case pulls in 228 places of plain prose, such as "Each agency shall report". |
| A trailing possessive is removed as a whole word. | Cutting the characters `'s` turns "Department of Buildings" into "Department of Building". |
| Words from the next clause are trimmed off. | "Board of Estimate on June" and "Bureau of the Budget for" were both real finds. |

A find is thrown out for 4 reasons, each counted rather than quietly deleted:

| Reason | Meaning |
| --- | --- |
| `just-a-noun` | The phrase is 1 of the nouns alone, or fewer than 2 words. |
| `unreadable` | The text is too mangled by OCR for a person to judge. |
| `already-matched` | Pass 1 already claimed that spot. A name-list match says more than a pattern guess. |
| (not recorded) | The phrase is already on the name list. |

The readability test is deliberately loose: at least 70 percent of words must
look like English by shape, and at most 15 percent of characters may be junk.
The strict test used elsewhere throws away real names from the 1946-to-1973
books, where 285 of 978 orders are already flagged for review.

Nothing here becomes an agency automatically. The finds are grouped by name and
counted. A name seen 3 times or more goes on a review list. A person moves the
real ones by hand into `extra_agencies.json`, and only then does pass 1 find
them.

## Pass 3: what an order does to an agency

This pass finds the sentences that link 2 agencies: established, continued,
renamed, transferred, merged, abolished. Those sentences are the family tree.

### The verbs

| Verb as written | What it means | Times found |
| --- | --- | --- |
| established, reestablished, re-established, created, constituted | `establishes` | 367 |
| continued | `continues` | 125 |
| abolished | `abolishes` | 13 |
| renamed, redesignated, designated | `renames` | 266 |
| transferred | `transfers_to` | 61 |
| merged, consolidated | `merges_into` | 1 |

2 further shapes carry no passive verb but say the same thing: "shall hereafter
be known as" means a rename, and "successor to" means a succession.

### How the false friends are kept out

The 2 commonest verbs are also the 2 least trustworthy:

- **designated**, 258 times. "The Honorable Paul R. Screvane is hereby
  designated Vice-Chairman" is a person taking a post, not a reorganization.
  But the verb cannot simply be dropped: 1 order reads "The Department of
  Information Technology and Telecommunications shall hereafter be designated as
  the Office of Technology and Innovation", which is the single most important
  link in the collection.
- **transferred**, 61 times. "salaries or wages transferred to 'UNCLAIMED'
  account" is money, not government.

So the filter is not a list of words. **Every side of a sentence must land on a
span that pass 1 or pass 2 already found.** A person keeps their post, money
keeps moving, and neither produces a link, because neither names an agency on
both sides.

A sentence that named no agency is not thrown away. It goes to a review list,
where it tells a person which body is missing from `extra_agencies.json`.

### Which name takes which side

**The nearest name to the verb wins, not the pass that found it.** "There is
hereby established in the Office of the Mayor an M/WBE Advisory Committee" names
the container first and the new body second. Preferring pass 1 there would record
the Office of the Mayor as the thing established.

2 rules keep a named body out of the roles when the sentence is not acting on it,
and both look at the words **in front of** the name:

1. **"in" / "within" / "inside" marks a container.** Up to 2 words may sit
   between. "established IN THE EXECUTIVE Office of the Mayor a Mayor's Office
   of X" records the new office, not the Office of the Mayor. That 1 word,
   "Executive", used to hide 23 sentences from the rule.
2. **A wrapper phrase marks a body that merely ran something.** Phrases such as
   "administered by", "a division of" and "under the direction of" can reach past
   a name in between. "the Head Start Program ... formerly administered by the
   Agency for Child Development of HRA shall be continued" continues the
   programme; the agency ran it.

### A sentence can name several bodies

1 verb can govern several bodies at once. 1 order moves 3 offices into a new
office in a single sentence. Taking only the nearest name would record 1 and
silently drop 2.

So the nearest name is kept, and each name before it joins as well while the text
between them is nothing but list glue. 4 tests decide whether a gap is glue, and
each stops a different wrong join:

- It is short.
- It holds no sentence break.
- It holds a comma, "and" or "&", **and** that word sits next to the name it
  joins.
- It holds no finite verb. Without this test, "...revoking the Board of Estimate,
  and the Committee on the Judiciary established thereunder is hereby abolished"
  reads as abolishing both.

A single bare comma is not enough, because 2 names joined by a comma are as
likely to be an apposition as a list. A chain must either use "and", or reach 3
names.

**One sentence, one body, one event.** When a sentence names 3 bodies, it becomes
3 events, each carrying the roles all 3 share. They keep the same span and the
same text, so the sentence is still readable whole from any of them.

## Pass 4: what an order does to another order

This pass finds order-to-order links: "Executive Order No. 21, dated March 3,
1978, is hereby revoked". It works exactly like `supersession.json`; read
`supersession.json.md` for the patterns.

2 things differ, and both are deliberate:

1. **Every order is read, not just 1974 onward.** The older pass reads only
   `eo.json`. This one reads the pre-1974 books as well.
2. **A name must match exactly.** Only 526 of the 978 pre-1974 orders carry the
   plain `YYYY-EO-NNN` shape. The rest carry a printed suffix such as
   `1966-EO-019B`, or a page suffix such as `1966-EO-019-p007`, or a different
   series. 86 name stems are shared by more than 1 order; `1966-EO-019` alone
   covers 50 of them.

   So a citation whose name is absent, but whose stem does match orders held, is
   recorded with the reason `suffix-variant`. It is never attached to 1 of them.

## The output format

The file is 1 large JSON object. Here are its fields, grouped by what they do.

### Counts and settings

| Field | Today | Meaning |
| --- | --- | --- |
| `generated_by` | `lineage/run_scan.py` | The program that wrote it. |
| `corpus_records` | 3,269 | Orders in the collection. |
| `orders_read` | 3,269 | Orders that have text. |
| `orders_without_text` | 0 | Orders skipped for having none. |
| `passes_run` | both | Which name passes ran. |
| `name_list` | object | How many names came from each source. |
| `review_from` | 3 | How many times a new name must be seen to reach the review list. |

### Pass 1 output

| Field | Today | Meaning |
| --- | --- | --- |
| `mention_count` | 16,906 | Every find. |
| `body_mention_count` | 14,225 | Finds in the order text. |
| `letterhead_count` | 2,681 | Finds in the stationery. |
| `mentions` | list | The finds. See below. |
| `agency_count` | 195 | Agencies that were actually found. |
| `agencies` | list | The registry record for each. See below. |
| `agency_description_credit` | text | The licence notice for the descriptions. |

**One mention:**

```json
{
  "eo_id": "1946-EO-002",
  "start": 20,
  "end": 39,
  "text": "OFFICE OF THE MAYOR",
  "agency_id": "office-of-the-mayor",
  "found_by": "known-name",
  "pins_down": "one-agency",
  "source": "registry",
  "in_letterhead": true
}
```

| Field | Meaning |
| --- | --- |
| `eo_id` | Which order. |
| `start`, `end` | Where in that order's text. `full_text[start:end]` equals `text`. |
| `text` | Exactly what the order says, line breaks included. |
| `agency_id` | Which agency. Empty when the name belongs to 2. |
| `found_by` | `known-name` for pass 1. |
| `pins_down` | `one-agency` or `several-agencies`. |
| `source` | `registry`, `extra-agencies` or `mayoral-variant`. |
| `in_letterhead` | Written only when true. |

**Why the agency records ride along.** A mention records an agency identifier and
nothing else. That is enough for this program, which only compares identifiers.
It is not enough for anything downstream: a reader handed
`"office-of-the-mayor"` cannot label it.

So the file carries the registry's own record for every agency the run matched:
name, acronym, other names, level, classification, parent, website, status and
dates. 207 of them also carry the agency's own description of itself, cut to 600
characters on a word boundary. That text is licensed CC BY-SA 4.0, so the file
records the credit and anything showing the text must repeat it.

Only agencies that were **found** are carried. The registry holds 317; a run
matches about 178 of them, plus the hand-written extras. Shipping the other 139
would add weight and say something untrue.

### Pass 2 output

| Field | Today | Meaning |
| --- | --- | --- |
| `proposed_count` | 7,705 | Every phrase found. |
| `to_review_count` | 593 | Distinct names seen 3 times or more. |
| `rare_count` | 1,673 | Distinct names seen once or twice. |
| `proposed` | list | Each find, with its span. |
| `to_review` | list | Name, count, and up to 5 example orders. |
| `rare` | list | The same shape, kept rather than dropped. |
| `discarded` | list | Name, reason, and count, for what was thrown out. |

**One proposed name:**

```json
{
  "eo_id": "1946-EO-003",
  "start": 2257,
  "end": 2278,
  "text": "Department of Welfare",
  "name": "Department of Welfare",
  "found_by": "new-name",
  "why": "not-on-the-list"
}
```

`text` is what the order literally says, line breaks included. `name` is the
tidied form used for grouping. The promise that `full_text[start:end]` matches
holds on `text`, not on `name`.

### Pass 3 output

| Field | Today | Meaning |
| --- | --- | --- |
| `agency_event_count` | 388 | Reorganization sentences found. |
| `fully_resolved_event_count` | 97 | Sentences where every side is a known agency. |
| `same_agency_event_count` | 4 | Sentences where both sides are the same agency, such as a rename. |
| `agency_events_by_kind` | object | A count per kind. |
| `unresolved_event_count` | 508 | Sentences that named no agency we could attach. |
| `agency_events` | list | The events. See below. |
| `unresolved_events` | list | The review list. |

**One event:**

```json
{
  "eo_id": "1954-EO-012",
  "kind": "establishes",
  "verb": "established",
  "start": 1862,
  "end": 1953,
  "text": "...the picket line that was established",
  "fully_resolved": false,
  "roles": [
    {
      "role": "to",
      "agency_id": null,
      "name": "The Building and Construction Trades' Council",
      "start": 1863,
      "end": 1908,
      "text": "The Building and Construction Trades' Council",
      "found_by": "new-name"
    }
  ]
}
```

`start` and `end` cover the **sentence**, so the claim can be read back out of
the order and judged. Each role carries its own span for the same reason.

A role takes 1 of 3 names:

| Role | Meaning |
| --- | --- |
| `from` | The body the order acts on: the one abolished, renamed away from, or moved. |
| `to` | The result: the body established, continued, renamed to, or moved into. |
| `parent` | The body a new office was placed **inside**. Containment, not succession. |

A role with an empty `agency_id` is not a failure. It says the body is not on the
name list yet, which is exactly the case `extra_agencies.json` exists to fix.

**An unresolved event** records the sentence and a reason: `one-side-only` means
the sentence did name a body and the other side is missing from the list;
`no-agency-named` is mostly prose that happens to share a verb, such as a target
date being established.

### Pass 4 output

| Field | Today | Meaning |
| --- | --- | --- |
| `order_edge_count` | 353 | Order-to-order links. |
| `order_dangle_count` | 139 | Citations that produced no link. |
| `extensions_skipped` | 1,680 | Extension citations counted and skipped. |
| `order_edges` | list | The links. |
| `order_dangles` | list | The citations that went nowhere, with a reason. |

## What you can rely on

- Every list is sorted on a key that cannot tie, so running the program again on
  unchanged input gives an identical file.
- The program depends on nothing but the collection, the registry, the
  hand-written extras and the name rules. No network, no AI model.
- `full_text[start:end]` equals the recorded text for every find and every role.
  So every claim can be checked against the order it came from.
- The file stands on its own. The agency records ride along, so nothing
  downstream needs the registry beside it.
- Nothing is quietly deleted. Letterhead finds are marked and kept, thrown-out
  phrases are counted, and sentences that named nothing are published as a
  review list.
