# How `pre1974_provenance.json` is made

## Start here: the words this document uses

You do not need to know either repository to read this.

**The data repository** is a second project on GitHub called
`BetaNYC/nyc-executive-orders`. It holds the scanned PDF files, the programs
that read them, and the JSON files that come out.

**A bound volume** is a printed book. City staff collected the mayoral orders of
several years and bound them into 1 book. 14 such books exist for 1946 to 1973.
Each scan is 1 PDF file of 100 to 400 pages.

**A side file** is a second file that carries extra facts about records in a
main file. It is keyed by the same name, so the 2 can be joined.

**Provenance** means the record of where something came from and how it was
made.

**A locked field set** means the 22 facts recorded about every order. Nobody may
add a field to that set without a decision, because every consumer depends on
the shape staying fixed.

## What this file is

`pre1974_provenance.json` is the side file for the 978 pre-1974 documents. It
carries everything the locked field set has no room for.

It exists because of a conflict. Every order in this project, from 1946 to today,
carries exactly the same 22 facts. That is what lets a 1951 order read like a
2024 order. But a pre-1974 document needs facts a modern order does not:

- **Which pages of the book is it on?** A modern order is a PDF file of its own,
  so it starts on page 1. A pre-1974 document is 2 pages of a 400-page book.
- **Which book is it in?**
- **What label was actually printed on the page?**
- **Who signed it?** These books are full of Acting Mayors standing in.
- **What did the book's own index say about it?**
- **What went wrong while reading it?**

Adding 8 fields to the locked set for 1 era would break the rule. So those facts
go here instead, keyed by the order name.

This file is the reason the explorer can say "page 44 of 204" under a scanned
volume. Without it the viewer could only open the book at page 1.

## Which program makes it

The same program that makes `eo_pre1974.json`:
`src/nyc_executive_orders/build_pre1974.py`. The 2 files are written in the same
run, from the same work. Read `eo_pre1974.json.md` first; it explains how the
books are cut into documents. This document explains only what each field here
holds.

## What it reads

| Input | What it gives |
| --- | --- |
| `sources/gpp/volumes.json` | The catalogue record for each of the 14 books: its identifier on the DORIS website, its download link, its file name and its description. |
| `sources/gpp/volumes/ocr/<book>/page_NNNN.json` | 1 file per scanned page, holding what the OCR model read. |
| The segmentation result | Which pages make each document, its number, its date, its flags. |
| The book's own printed index | The subjects and dates the compilers recorded. |

## The output format

The file is **not** a list. It is a lookup object. The key is the order name, and
the value is that order's record. So a program can ask for 1 order directly.

Here is a real entry, shortened:

```json
{
  "1946-EO-D0107": {
    "eo_id": "1946-EO-D0107",
    "volume": {
      "gpp_id": "r207tq833",
      "fileset_id": "c821gm40c",
      "filename": "1946-01-07_1950-10-04_ODwyer-Impellitteri_Memoranda.pdf",
      "pdf_path": "sources/gpp/volumes/1946-01-07_1950-10-04_ODwyer-Impellitteri_Memoranda.pdf",
      "download_url": "https://a860-gpp.nyc.gov/downloads/c821gm40c",
      "covers": "1946-01-07..1950-10-04"
    },
    "page_span": [9, 9],
    "pages": [9],
    "instrument": {
      "series": "EO",
      "number": null,
      "number_source": "page",
      "printed_label": null,
      "signed_by": "WILLIAM O'DWYER"
    },
    "date": {
      "value": "1946-01-07",
      "source": "page",
      "index_date": null
    },
    "index_subjects": [],
    "ocr": { "model": "mlx-community/dots.mocr-8bit", "dpi": 200, "temperature": 0.0 },
    "flags": ["page 9: uncovered-ink"]
  }
}
```

## Every field, and where it comes from

### The top level

| Field | What it holds |
| --- | --- |
| `eo_id` | The order's name. Repeated inside the record so 1 entry can travel alone. |
| `volume` | Which book this came from. See below. |
| `page_span` | The first and last page of the document, as 2 numbers. |
| `pages` | **The authoritative list.** Every page the document is actually on. |
| `instrument` | What the page calls this document. See below. |
| `date` | The signing date and how it was decided. See below. |
| `index_subjects` | Every subject heading the book's own index files this number under. |
| `ocr` | Which model read the pages, at what resolution, with what randomness setting. |
| `flags` | Everything that went wrong or needed a decision. See below. |

### Why `pages` matters more than `page_span`

`page_span` is the first page and the last page. `pages` is the real list.

They differ, because these books print on right-hand pages only and leave the
left-hand pages blank. 153 documents skip blank pages. One document,
`1946-EO-D0916`, is on pages 44, 46, 48 and 50.

`page_span` for that document says 44 to 50. That range claims pages 45, 47 and
49, which belong to nothing. So anything that needs the truth reads `pages`.

The explorer uses `pages[0]` as the page to open the PDF file at.

### `volume`

| Field | What it holds |
| --- | --- |
| `gpp_id` | The book's identifier on the DORIS public website. |
| `fileset_id` | The identifier of the file itself on that website. |
| `filename` | The PDF file name. |
| `pdf_path` | Where the PDF file sits in the data repository. |
| `download_url` | The public download link. |
| `covers` | The first and last date the book covers. |

The `covers` dates come from the **file name**, which the earlier integration
built from each book's own description prose, such as "between January 7, 1946
and October 4, 1950".

They do **not** come from the catalogue's publication date. That date is when
the compilation was printed, and it runs years after the orders inside it.

The covers dates do real work later. They bound the date search, so a misread
year cannot invent an order outside the book's span.

### `instrument`

| Field | What it holds |
| --- | --- |
| `series` | `EO`, `EM` or `AM`. Decided once for the whole book. |
| `number` | The document's number, or empty. |
| `number_source` | `page` if the number was printed on the document. `index` if the book's index supplied it. |
| `printed_label` | The label exactly as the page prints it, such as `MEMORANDUM NO. 7-A`. |
| `signed_by` | The capitalized name printed above a line such as `MAYOR` or `ACTING MAYOR`. |

`printed_label` exists because the series is a decision about the whole book, not
about this page. 1 book's 39 documents run as a single sequence 1 to 39, but
they are printed as "Memorandum No. 1", "EXECUTIVE ORDER NO. 14" and
"EXECUTIVE MEMORANDUM #30". The book gets 1 series; each page keeps its own
words here, so nothing is lost.

`signed_by` is kept separate from the `mayor` field in the main file on purpose.
These books are full of Acting and Deputy Mayors standing in: Impellitteri for
O'Dwyer, Sharkey for Impellitteri, Theobald for Wagner. Who held the office is
the administration. Who put pen to paper is a property of the signature. Mixing
the 2 would be wrong.

### `date`

| Field | What it holds |
| --- | --- |
| `value` | The signing date as `YYYY-MM-DD`, or empty. |
| `source` | How the date was decided. See the table below. |
| `index_date` | What the book's own index says, when it says anything. |

`source` takes 1 of 3 values, and they form a ladder:

| Value | Meaning |
| --- | --- |
| `page` | The date is printed on the document itself. This is the best case. |
| `index` | The document carried no date, and the book's index supplied 1. |
| `position` | Neither had a date. The document sits between 2 neighbours dated in the same year, and the book is bound in order, so it takes that year. |

The third rung gives a **year only**. The day is never invented. Such a record
gets `date_signed: null` in the main file plus a year, and a flag here that
explains it in words.

`index_date` is kept even when it disagrees with `value`. The document's own
printed date wins, because the index is a hand-compiled finding aid and is wrong
in places. 1 book's index dates 3 memoranda a month later than their own faces,
which would also put a fourth out of sequence. Both values are kept, so a person
can judge.

### `ocr`

The same 3 values for every record in a run: which model read the pages, at what
resolution in dots per inch, and the randomness setting. The setting is 0, which
means the model picks its most likely answer every time rather than sampling.

### `flags`

A list of plain sentences. Each one names the page it came from. There are 2
kinds.

**Page-level flags** come from the OCR step. They say what went wrong reading a
page:

| Flag | Meaning |
| --- | --- |
| `uncovered-ink` | Ink on the page falls outside every block the model returned. Text may be missing. |
| `truncated` | The model hit its token limit, so the page is cut short. |
| `parse-error` | The model's answer could not be read as valid data. |
| `empty-output` | The model returned nothing for a page that is not blank. |
| `low-ink-coverage` | The same problem as `uncovered-ink`, measured with a number. |

Any of those forces the record's quality grade to `needs-review` in the main
file. A truncated page reads as perfect English right up to where it stops, so
no text measure can see the problem.

**Decision flags** come from the segmentation. They say what the program had to
decide, and each one is a full sentence:

| Flag | What it says |
| --- | --- |
| `number-recovered-from-index` | The number on the page was wrong or absent, and the index supplied the right one. It names both. |
| `date-from-index` | No date on the page; the index supplied one. |
| `date-mismatch-with-index` | Both have a date and they differ. The page's date was kept. |
| `year-from-position` | No date anywhere. The neighbours agree on a year. The day was deliberately not inferred. |
| `no-date` | No date on the page, none in the index, and the neighbours do not agree. |
| `id-collision` | Another document already claimed this name. This record was given a page suffix. Check the segmentation. |
| `referential-label-ignored` | The page names another document with `Re:` or `In answer to`. It was not given that document's number. |

## How the explorer uses this file

The explorer's build program joins this file onto the orders by name, and writes
3 columns into its own table:

| Column | Value |
| --- | --- |
| `source_page_start` | `pages[0]`. The page to open the PDF file at. |
| `source_pages` | The whole `pages` list. |
| `source_page_total` | How many pages the whole book has. |

The last column does **not** come from this file. The books are large files that
the explorer's build deliberately does not download. So the page total is
counted from the committed page files instead: the OCR step writes 1 file per
page including blanks, so the count of files is the book's page count. This was
checked against the real PDF on 1 book: 204 pages either way.

A book whose OCR has not finished has published no page files, so its total is
empty. The viewer then hides the "of N" rather than showing a wrong maximum.

Note that `page_count` in the main file is a different number. For
`1946-EO-D0916` it is 4, because the document is 4 pages long. The book's total
is 204.

Every order from 1974 onward gets empty values in all 3 columns, and correctly
so. Each has a PDF file of its own, in which it starts on page 1.

## What you can rely on

- This file has 1 entry for every record in `eo_pre1974.json`. Today that is 978
  entries in each.
- Both files are written in the same run, so they cannot drift apart.
- Nothing here is a guess. Where the program could not decide, the field is
  empty and a flag says why in plain words.
