# How `eo_pre1974.json` is made

## Start here: the words this document uses

You do not need to know either repository to read this.

**The data repository** is a second project on GitHub called
`BetaNYC/nyc-executive-orders`. It holds the scanned PDF files and the programs
that read them. This explorer project reads the JSON files that come out.

**A bound volume** is a printed book. City staff collected the mayoral orders of
several years, printed them, and bound them into 1 book. 14 such books exist for
the years 1946 to 1973. The city library later scanned them. Each scan is 1 PDF
file of 100 to 400 pages.

**DORIS** is the New York City Department of Records and Information Services.
It runs a public website that holds these scanned books.

**`eo_pre1974.json`** is the file made from those books. It holds 978 documents
signed between 1946 and 1973.

**OCR** means Optical Character Recognition. It is the act of reading text out
of a picture of a page.

**dots.ocr** is the OCR model this project uses. It runs on the local machine.
It reads a picture of a page and returns each block of the page with its
position, a category such as `Title` or `Table`, and its text.

**Segmentation** means cutting 1 long book into the separate documents inside
it. This is the hard part of the whole process.

**A recto** is a right-hand page in a book. A **verso** is a left-hand page.

## Why this is a separate file from `eo.json`

`eo.json` holds orders from 1974 onward. This file holds orders from before 1974.
They are kept apart for 3 reasons:

1. The New York City Administrative Code section 3-113.1 requires the city to
   publish orders from 1 January 1974 onward. `eo.json` is that legal product.
   These older documents are extra.
2. These come from a printed book somebody compiled later, not from the original
   signed filing.
3. Every one of them was read by OCR. None has a real text layer.

The 2 files have exactly the same 24 fields, so a 1951 order reads like a 2024
order.

## Why this era is harder

The 1974-and-later orders arrive as 1 PDF file per order. The boundaries are
given. Here they are not. The program gets 1 book and must work out where each
document starts and stops.

The books also hold 3 different kinds of document, not 1:

| Series code | Name |
| --- | --- |
| `EO` | Executive Order |
| `EM` | Executive Memorandum |
| `AM` | Administrative Memorandum |

There is no emergency series before 1974.

## Which programs make it

| Program | Job |
| --- | --- |
| `src/nyc_executive_orders/vlm_ocr.py` | Read each page of each book with the OCR model. |
| `src/nyc_executive_orders/volume_split.py` | Cut each book into separate documents. |
| `src/nyc_executive_orders/build_pre1974.py` | Clean each document and write the file. |

## Step 1: read every page

The OCR program turns each page into an image at 200 dots per inch. If a page is
wider than it is tall, it turns the page a quarter turn clockwise first. 2 of
the 14 books were scanned sideways.

It sends each image to the dots.ocr model with a fixed instruction. The
instruction asks the model to return, for each block on the page:

- the block's rectangle on the page,
- the block's category, from a fixed list of 11 such as `Title`, `Text`,
  `Table`, `Picture` and `Page-header`,
- the block's text.

The model runs on the local machine. It makes no network call. Its randomness
setting is 0, so the same page gives the same answer each time on the same
machine.

The answer is saved as 1 file per page, at
`sources/gpp/volumes/ocr/<book name>/page_0009.json`. Those page files are the
real output of this step. Everything later reads them and never touches the PDF
again.

Each page file also carries 3 quality signals, because the model gives no
confidence score of its own:

| Signal | What it catches |
| --- | --- |
| `finish_reason` | The model hit its token limit, so the page is cut short. |
| `logprobs` | The model's own certainty about each word. |
| `ink_coverage` | How much ink on the page falls outside every block the model returned. This is the only signal that catches **dropped** text. |

## Step 2: cut the book into documents

This is `volume_split.py`. It uses no AI model. Every decision is a fixed rule
reading text the model already returned.

First it measured what these books actually look like. 4 facts drive the rules:

1. **Only right-hand pages carry print.** Every printed page is followed by a
   blank page. So documents are usually separated by a blank page.
2. **A letterhead opens a document.** The block reads
   `CITY OF NEW YORK` / `OFFICE OF THE MAYOR` / `NEW YORK 7, N.Y.`, usually
   after a picture of the city seal.
3. **A page number ornament opens a continuation.** A line reading `-2-`,
   `- 4 -`, `PAGE 2` or `II` at the top of a page means the page belongs to the
   document before it.
4. **Each book opens with its own subject index.** The compilers printed a table
   of SUBJECT, NUMBER and DATE. The model returns it as an HTML table.

### Giving each page a role

The program reads the first 14 lines of each page and assigns 1 of 6 roles.

| Role | How it is decided |
| --- | --- |
| `blank` | The OCR step already marked the page blank. |
| `failed` | The OCR produced nothing usable for this page. |
| `index` | The head holds the phrase `INDEX TO THE`, or the page holds a table with the cells SUBJECT and NUMBER. |
| `start` | See the rules below. |
| `furniture` | Every line is a library stamp, such as `MUNICIPAL REFERENCE LIBRARY`. |
| `continuation` | Anything else. |

A page is a `start` in 1 of 4 ways, checked in this order:

1. **A page number ornament outranks everything.** If the first line is `-2-` or
   similar, and the page carries no number label and less than 2 letterhead
   lines, the page continues the document before it. A first page is never
   numbered `-2-`.
2. **An instrument label decides it.** The program looks for a line that
   **starts with** a phrase such as `EXECUTIVE ORDER NO. 14`,
   `ADMINISTRATIVE MEMORANDUM NO. 7` or `MEMORANDUM NO. 1`. The patterns are
   tried most specific first. 1 page reads `MEMORANDUM` then
   `EXECUTIVE ORDER NO. 14`; the specific pattern wins, so the page is recorded
   as an executive order.

   The match must start the line. These documents refer to themselves constantly
   in their own body, such as "...arising under this Executive Order." An
   unanchored match turned a 4-page order into 2 records.

   If the line right after the label is a page number ornament, the page is a
   continuation instead. Some documents repeat their own label as a running
   header.
3. **Letterhead plus a date.** If 2 distinct letterhead phrases appear as lines
   of their own, and a date in the book's own year range follows, the page opens
   a document with no readable number.

   A letterhead phrase must be its own short line, at most 12 words. A long body
   sentence can contain both phrases by accident, such as
   "...are hereby delegated to the Office of the Mayor...".
4. **A reply letter.** A page that opens with `Re:` or `In answer to` plus an
   instrument number is its own piece of correspondence. It starts a document,
   but it is **not** given the number it merely cites.

### Reading the number off the page

A number may be printed as `NO. 7-A`, `7 a` or `007A`. The index may print the
same number as `7A`. All of those reduce to `7A`. Leading zeros are dropped.

The letter suffix matters. 1 book prints both `MEMORANDUM NO. 7` and
`MEMORANDUM NO. 7-A`. A digits-only rule reads the second as `7` and merges 2
different documents into 1.

### Deciding the series for the whole book

The printed label varies **inside a single numbering sequence**. 1 book's 39
documents run as a continuous sequence 1 to 39, but they are printed as
"Memorandum No. 1", "EXECUTIVE ORDER NO. 14" and "EXECUTIVE MEMORANDUM #30".
Reading each label separately would claim 3 independent sequences that do not
exist.

So the series is decided once for the whole book, in this order:

1. The book's own index title, such as
   `INDEX TO THE EXECUTIVE ORDERS OF THE MAYOR`. This is the compilers' own
   statement, printed in the book.
2. The library catalogue's description of the book, which says in words what the
   book collects.
3. The most common printed label across the book.
4. Executive memorandum, with a flag, if none of the above is available.

Each document still keeps its own printed label, word for word, in the
provenance file. See `pre1974_provenance.json.md`.

### Grouping the pages

The program walks the pages in order. Every `start` page opens a new document.
Every `continuation` and `failed` page after it joins that document. Blank,
index and furniture pages are skipped.

A `failed` page joins rather than being dropped. That way its flag lands on the
record whose text is incomplete because of it.

Then the program assembles the document's text from its pages, and reads 3 more
facts from all its lines together:

| Fact | Rule |
| --- | --- |
| The date | The first date in the book's own year range, found in the first 14 lines. |
| The signer | The capitalized name printed directly above a line such as `MAYOR`, `ACTING MAYOR` or `DEPUTY MAYOR`. |
| The subject | The text after a `SUBJECT:`, `RE:` or `IN RE:` label. |

The subject rule is narrow on purpose. A 1940s memorandum has no caption line.
Where it states a subject at all, it says so explicitly. The capital-letter
title rule used for modern orders is switched off for this era, because it would
assemble a title out of whatever happened to be typed in capitals.

## Step 3: cross-check against the book's own index

Each book opens with an index the compilers wrote: SUBJECT, NUMBER, DATE. That
index is the compilers' own list of what the book contains. The program compares
its own result against it and makes 4 repairs, in this order.

**Repair 1: split a duplicated number.** If 2 documents both claim number `7`,
and 1 of them carries a date that the index lists against an unclaimed number,
that document is renumbered to the index's number. This recovers the real `7A`
from a page whose suffix the OCR dropped.

**Repair 2: recover a missing number.** If a document has no number but its date
matches exactly 1 unclaimed index row, it takes that number.

Both repairs act only when there is exactly 1 candidate. Anything else is left
alone and flagged.

**Repair 3: fill a missing date.** If the number is now trusted and the document
carries no date, the index's date is taken.

**Repair 4: flag a disagreement.** If both dates exist and differ, the
document's own printed date wins and a flag records the difference. The index is
a hand-compiled finding aid and is wrong in places. 1 book's index dates 3
memoranda a month later than their own faces.

Numbers are settled before dates. Otherwise a document with a misread number
picks up a date complaint against the wrong index row, and that wrong complaint
survives the renumbering.

## Step 4: fill any date still missing

The books are bound in order. So an undated document sitting between 2 documents
dated in the same year takes that year.

Only the year. The day is never invented. The record gets `date_signed: null`
and a year, which is the honest answer.

## Step 5: give each document a name

The naming rule is in `src/nyc_executive_orders/identity.py`.

**A numbered document** takes the same shape as a modern order, with the series
swapped in:

```
1951-EO-014     Executive Order No. 14, signed 1951
1951-EM-001     Memorandum No. 1
1972-AM-007     Administrative Memorandum No. 7
```

**An unnumbered document** takes its name from its date instead:

```
1967-EM-D0104   the memorandum signed 4 January 1967
```

A date is used rather than a sequence number on purpose. A sequence number would
shift every name in the book whenever the segmentation changed by 1 document.

**If 2 documents still claim the same name**, the second one gets the page it
opens on added:

```
1955-EO-027-p088
```

The page says **which** copy this is. 1 book prints page 2 of Executive Order 27
twice, on pages 88 and 90. A plain counter says only "the second"; the page
names it. Both copies keep a record.

The name counter is shared across all 14 books, not reset per book. 2 books
overlap in time, and both yielded an unnumbered document dated 1 July 1970.
Without a shared counter, the second silently overwrote the first.

## Step 6: clean and write

Each document goes through the same cleaner used for modern orders. See
`eo.json.md` step 6 for what it does. 1 setting differs: the capital-letter
title extractor is switched off, for the reason given above.

If any page of the document raised a flag such as `parse-error`, `truncated`,
`empty-output` or `low-ink-coverage`, the quality grade is forced to
`needs-review`. A truncated page reads as perfect English right up to where it
stops, so no text measure can see the problem.

The program writes 3 files:

- `corpus/YYYY/<eo_id>.md`, 1 per document,
- `corpus/eo_pre1974.json`, all documents together,
- `corpus/pre1974_provenance.json`, the side file described in its own document.

## The output format

`eo_pre1974.json` is a JSON array of 978 documents. It has exactly the same 24
fields as `eo.json`. Here is what differs.

| Field | Value in this file |
| --- | --- |
| `eo_id` | Uses the series `EO`, `EM` or `AM`, and may carry a page suffix. |
| `number` | The number printed on the page, or recovered from the index, or empty. |
| `year` | From the date on the page, then from the index, then from the neighbours, then from the book's start year. |
| `is_emergency` | Always false. No emergency series existed before 1974. |
| `date_signed` | From the page, or from the index, or empty. The day is never invented. |
| `mayor` | Looked up from the **full date**, not the year. See below. |
| `title` | The `SUBJECT:` or `RE:` line, or empty. Most of these documents state no subject. |
| `source` | Always `gpp-volume`. |
| `source_pdf_url` | The DORIS download link for the whole book. |
| `pdf_path` | The book's path, such as `sources/gpp/volumes/<book name>.pdf`. This points at a 100-to-400-page book, not at the order. |
| `page_count` | How many **book** pages this document occupies. |
| `text_source` | `ocr-vlm`, or `ocr-vlm-failed` when no text came out. |

### Why the mayor needs the full date

New York City mayoral terms start on 1 January in the modern era, so the year
alone is enough there. Before 1974 that is false. William O'Dwyer resigned on
31 August 1950. Vincent Impellitteri took over the next day. So 1950 has 2
administrations, and a year alone cannot separate them.

The pre-1974 table is therefore keyed by date:

| Dates | Mayor |
| --- | --- |
| 1946-01-01 to 1950-08-31 | O'Dwyer |
| 1950-09-01 to 1953-12-31 | Impellitteri |
| 1954-01-01 to 1965-12-31 | Wagner |
| 1966-01-01 to 1973-12-31 | Lindsay |

If a 1950 document carries no date, the mayor field stays empty and `admin_note`
says the year spans 2 administrations.

Who actually **signed** is a different question. These books are full of Acting
and Deputy Mayors standing in. That is a property of the signature, so it is
recorded in the provenance file as `signed_by`, not confused with the
administration.

## What you can rely on

- The segmentation uses no AI model. The model's job ended at turning pixels
  into text plus layout.
- The whole step 2 onward runs offline from committed page files. It never
  reads a PDF file, so a re-run is cheap and gives identical output.
- Every repair the index cross-check makes is recorded as a flag on the record.
- A document the index names but the program did not produce is reported as
  `missing`. The reverse is reported as `unindexed`. Both are findings to chase,
  not errors to hide.
