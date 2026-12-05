# How `eo.json` is made

## Start here: the words this document uses

You do not need to know either repository to read this. These are the only
terms you need.

**The data repository** is a second project on GitHub called
`BetaNYC/nyc-executive-orders`. It collects New York City mayoral executive
orders. It holds the scanned PDF files, the programs that read them, and the
JSON files that come out. This explorer project reads those JSON files. It
never reads a PDF file to get text.

**An executive order** is a written instruction signed by the Mayor of New York
City. The city numbers them. The numbers restart under each mayor.

**The corpus** is the finished collection of orders, as text plus facts about
each order. It lives in the directory `corpus/` in the data repository.

**`eo.json`** is one large file in that directory. It holds every order signed
in 1974 or later, as a list. Today it holds 2,291 orders. Each order is one
block of data with 24 fields.

**OCR** means Optical Character Recognition. It is the act of reading text out
of a picture of a page. A scanned page is a photograph. A computer must read it
to get words.

**A text layer** is text stored inside a PDF file as text, not as a picture.
A PDF made by a word processor has one. A PDF made by a scanner does not.

**PyMuPDF** is a software library that opens PDF files and reads what is inside
them.

**dots.ocr** is an OCR model that runs on the local machine. It reads a picture
of a page and returns the words plus the position of each block on the page.

**A frontmatter field** is one of the 22 facts recorded about an order, such as
the year or the mayor. The data repository calls the set of fields "locked",
which means nobody may add or remove a field without a decision.

## What this file is for

`eo.json` is the main product of the data repository. The explorer reads it and
turns it into 2 table files that the browser can query.

## Which programs make it

The data repository is written in Python. The program that writes `eo.json` is
`src/nyc_executive_orders/build_corpus.py`.

That program does not do the work alone. It calls 6 other programs in order.
Each one has a single job:

| Program | Job |
| --- | --- |
| `enumerate.py` | Ask the nyc.gov website which orders exist. |
| `resolve_pdf.py` | Find the PDF link on each order's web page. |
| `download.py` | Download the PDF file. |
| `textlayer.py` | Decide if the PDF holds real text or only a picture. |
| `extract.py` or `vlm_ocr.py` | Get the words out. |
| `clean.py` | Tidy the words and measure their quality. |
| `enrich.py` | Add the mayor and the administration. |

## Step 1: find out which orders exist

The city runs a search service at
`https://www.nyc.gov/bin/nyc/articlesearch.json`. The program asks it for one
year at a time. The service answers with a list of articles. Each article has a
title, a date and a link.

The program keeps an article only if the title contains the phrase "executive
order". The city mixes other documents into the same list, such as agency
"Designation" notices. Those have no order number and no PDF file.

From the title, the program reads 2 facts with a simple text rule:

- **Is it an emergency order?** The answer is yes if the title starts with the
  word "Emergency".
- **What is its number?** The rule looks for the word "order", then an optional
  "No.", then a number. The number may hold a dot, such as `1.37`.

The dot matters. Under one mayor, emergency orders are numbered `718`. Under
another they are numbered `1.37` and `2.37`. Those last 2 are different orders
signed on the same day. If the program threw away the part before the dot, the
2 orders would collapse into 1.

The date comes from a field such as "December 29, 2024". The program turns it
into the form `2024-12-29`.

## Step 2: give each order a unique name

An order number alone is not unique. Numbering restarts under each mayor, so
several different orders are all "number 42".

So the data repository invents a name for each order. It calls that name the
`eo_id`. The rule is in `src/nyc_executive_orders/identity.py`:

```
regular order     YYYY-EO-NNN      2024-EO-042
emergency order   YYYY-EEO-<num>   2024-EEO-718, 2026-EEO-1.37
```

A regular order's number is padded to at least 3 digits, so that a list of names
sorts correctly. An emergency order's number is kept exactly as the city prints
it, for the reason given above. If the number cannot be read, the program uses
`UNK`.

## Step 3: get the PDF file

The search service gives a link to a web page, not to a PDF file. The program
opens that page and looks at every link on it. It takes the first link whose
address contains `executive-orders/` and ends in `.pdf`.

The PDF file is saved as `pdfs/YYYY/<eo_id>.pdf`. If the file is already there,
the program does not download it again.

Some orders have no PDF file. The city removed some files, and some links point
at an internal server the public cannot reach. 3 recovery programs look for
those files in the Internet Archive:

- `gather_wayback_eo.py` covers 1974 to 2013.
- `recover_gaps.py` covers orders from 2022 and later whose link failed.
- A separate pass covers 2014 to 2021. No source covered those years at all.

Each recovery route writes a different value into the `source` field, so you can
always see where a file came from.

## Step 4: decide how to read the PDF file

This is the most important decision in the whole process. The program
`textlayer.py` opens each PDF file and makes 2 measurements.

**Measurement 1: how many characters per page?** The program counts the
characters that PyMuPDF can extract, then divides by the page count. If the
result is 100 or lower, the PDF holds no usable text. It is a picture of a page.

The value 100 is safe because the 2 groups are far apart. A real text layer
holds thousands of characters per page. A picture holds 0 or a few.

**Measurement 2: how much of the text is invisible?** This catches a trap.
Somebody may have run OCR over a scan years ago and stamped the result into the
PDF as invisible text. That PDF passes measurement 1, but its text is a
machine's old guess, not the document.

A PDF draws text in 1 of 8 modes. Mode 3 means "do not paint this". That mode is
the exact signature of an OCR overlay. The program counts the characters drawn
in mode 3 and divides by all characters traced. Above 0.5, the PDF is an
overlay.

Again the 2 groups are far apart. Of 1,205 PDF files that passed measurement 1,
665 measure 0.999 or higher, and 537 measure 0.001 or lower. Only 5 sit between.

The result is 1 of 4 labels:

| Label | Meaning | What happens next |
| --- | --- | --- |
| `text` | Real text from a word processor. | Read the text layer. |
| `scanned-ocr-layer` | A scan with somebody else's old OCR. | Read the text layer for now. Queue it for new OCR. |
| `scanned` | A picture only. | Run OCR. |
| `error` | The file cannot be opened. | Record the failure. |

The program also records which individual pages hold no text inside a document
that otherwise passed. 8 documents hold such a page. A mean value hides them,
and the order would publish with a page missing.

## Step 5: get the words out

**If the PDF holds real text**, `extract.py` reads it with PyMuPDF and tidies it:

- **Rejoin a word split across a line.** A PDF may end a line with `adminis-`
  and start the next with `tration`. The program joins them only when at least
  1 half is not a real word. So `adminis` + `tration` joins, but `public-` +
  `private` keeps its hyphen, because both halves are real words.
- **Remove invisible hyphens.** The character U+00AD is a "break here if you
  must" mark. It never prints, but a search for `person-to-person` cannot match
  a text that holds one. 135 orders carried one.
- **Add paragraph breaks.** PyMuPDF returns 1 line per printed line and says
  nothing about paragraphs. The program measures the vertical gap between lines
  and puts a blank line where the gap jumps.
- **Tidy the spacing.** Runs of spaces become 1 space. Runs of blank lines
  become 1 blank line.

**If the PDF is a picture**, the OCR program `vlm_ocr.py` runs. It works like
this:

1. It turns each page into an image at 200 dots per inch.
2. If the page is wider than it is tall, it turns the page a quarter turn
   clockwise first. 2 volumes were scanned sideways.
3. It sends the image to the dots.ocr model, with a fixed instruction that asks
   for each block's position, its category, and its text.
4. It saves the answer as 1 file per page, named `page_0001.json`.

The model runs on the local machine. It makes no network call and has no cloud
fallback. The setting for randomness is 0, so the same page gives the same
answer each time on the same machine.

The model gives no confidence score of its own, so the program measures 3
signals per page:

| Signal | What it catches |
| --- | --- |
| `finish_reason` | The model hit its token limit, so the page is cut short. |
| `logprobs` | The model's own certainty about each word it chose. |
| `ink_coverage` | How much ink on the page falls outside any block the model returned. This is the only signal that catches **dropped** content. |

A later program, `vlm_pages.py`, turns those per-page files into the order's
text. It drops blocks the model tagged `Picture`, because the model returns no
words for those. It turns a table's HTML into lines. It joins the blocks with
blank lines.

## Step 6: clean the text and measure it

The program `clean.py` runs on every order that has text. It never rewrites the
order. It uses no AI model. Every change is a fixed rule, so the same input
always gives the same output. Nothing is deleted; anything removed is kept in
another field.

It makes 5 passes.

**Pass 1: trim the header.** A scanned order starts with noise: library stamps,
crooked page edges, OCR garbage. The program looks for the earliest line that
matches 1 of 3 anchor phrases:

- `EXECUTIVE ORDER`
- `OFFICE OF THE MAYOR`
- `THE CITY OF NEW YORK`

The match is fuzzy, because OCR mangles a few characters. A line scores from 0
to 1 against the anchor, and 0.72 is enough. That catches real cases such as
`operce oF THE MAYOR` and `EXEcurryE ORDER NO`.

Everything above the anchor moves to the field `dropped_header`. 2 safety rules
apply. If no anchor is found, nothing is trimmed. If the trim would remove more
than 900 characters, nothing is trimmed, because the match probably landed deep
in the body.

**Pass 2: remove file marks.** Scans carry clerk marks on their own line, such
as `nl-8`, `37-12` or `ps 7-&`. The rule removes a line only when the whole line
is at most 8 characters, holds a digit, and matches 1 of 2 shapes. Legal markers
such as `2.`, `(a)` and `§4-a` are protected by name. Each removed line is kept
in the field `dropped_marks`.

**Pass 3: find the title and the date.** This runs only when the field is
already empty.

For the title, the program looks below the header for a line that is at least
80 percent capital letters. It skips the letterhead, the address line, the order
number line and the date line. It stops at the first line that opens the body,
such as `WHEREAS` or `NOW THEREFORE`. A found title is accepted only when every
meaningful word in it is a real word. 1 mangled word holds the whole title back
for a person to check.

For the date, the program scans the first 12 lines for a month name plus a day
plus a 4-digit year, or for a form such as `3/12/2020`. It accepts the date only
when the year matches the year already known for the order. The day is never
invented.

**Pass 4: score the text.** The program computes 4 numbers on the cleaned text:

| Number | Meaning |
| --- | --- |
| leading noise | How many characters the header trim removed. |
| word ratio | The share of words that look like English by shape. |
| junk ratio | The share of characters that are not letters, digits, spaces or normal punctuation. |
| recognized ratio | The share of words that are in a fixed word list. |

Then it assigns 1 of 3 grades:

- **`needs-review`** if no anchor was found, or the word ratio is below 0.70, or
  the junk ratio is above 0.15, or the recognized ratio is below 0.85.
- **`clean`** if the trim removed 20 characters or fewer, the word ratio is 0.90
  or higher, the junk ratio is 0.05 or lower, and the recognized ratio is 0.94
  or higher.
- **`minor-noise`** in every other case.

The anchor test does real work. 1 order in the corpus lost its whole first page
and still read as clean English on every other measure. Only the missing
letterhead gave it away.

**Pass 5: force a review when OCR failed.** A truncated page produces perfect
English up to the point where it stops. No text measure can see that. So if any
page of the document raised a flag such as `truncated`, `parse-error`,
`empty-output` or `low-ink-coverage`, the grade is forced to `needs-review`.

## Step 7: add the mayor

The program `enrich.py` holds a small table of mayoral terms. New York City
mayoral terms start on 1 January, so the signing year alone gives the mayor for
every year from 1974 on.

| Years | Mayor |
| --- | --- |
| 1974-1977 | Beame |
| 1978-1989 | Koch |
| 1990-1993 | Dinkins |
| 1994-2001 | Giuliani |
| 2002-2013 | Bloomberg |
| 2014-2021 | de Blasio |
| 2022-2025 | Adams |
| 2026-2029 | Mamdani |

If the year is past the last term in the table, the mayor field stays empty and
the field `admin_note` says why.

## Step 8: write the file

The program writes 1 Markdown file per order at `corpus/YYYY/<eo_id>.md`, and it
writes all the orders together into `corpus/eo.json`.

A safety rule protects the file. If the build would write fewer orders than the
file already holds, it stops with an error. Otherwise a small test run would
silently delete most of the corpus.

## The output format

`eo.json` is a JSON array. Each item is 1 order. Here is every field, and where
its value comes from.

| Field | Type | Where it comes from |
| --- | --- | --- |
| `eo_id` | text | Built from the year, the series and the number. See step 2. |
| `number` | text | Read from the title with a text rule. Kept as text, because values include `001`, `23` and `1.37`. |
| `year` | number | The year part of the signing date. If there is no date, the year of the search window. |
| `is_emergency` | true or false | True when the title starts with "Emergency". |
| `date_signed` | text | The signing date as `YYYY-MM-DD`. From the website, or found in the text by the cleaner. |
| `mayor` | text | Looked up from the year in the term table. |
| `administration` | text | The same value as `mayor`. An administration is named after its mayor. |
| `admin_note` | text | Filled only when the mayor could not be resolved. It says why. Empty for every order today. |
| `title` | text | The link text from the city website. If that was empty, the capital-letter line found by the cleaner. |
| `source` | text | Which route found this order: `live-nycgov`, `wayback`, `wayback-gap`, `wayback-deblasio` or `gpp`. |
| `source_pdf_url` | text | The web address the PDF file was downloaded from. |
| `pdf_path` | text | Where the PDF file sits in the data repository, such as `pdfs/2022/2022-EO-021.pdf`. |
| `supersedes` | list | Order names this order replaces. Filled by a later pass. See `supersession.json.md`. |
| `superseded_by` | list | Order names that replace this order. Same later pass. |
| `establishes_entity` | text | The identifier of an agency this order creates. Written only on an exact name match. |
| `in_effect` | true, false or empty | False when a later order wholly revokes this one. Never true. |
| `text_source` | text | How the words were obtained. See the table below. |
| `page_count` | number | Pages in the PDF file, counted by PyMuPDF. |
| `text_quality` | text | `clean`, `minor-noise`, `needs-review` or `no-text`. See pass 4. |
| `dropped_header` | text | The noise trimmed off the top. Kept, not deleted. |
| `dropped_marks` | list | The clerk marks removed from the middle. Kept, not deleted. |
| `clean_flags` | list | What the cleaner noticed but could not settle, such as `title-uncertain`. |
| `full_text` | text | The cleaned order text. |
| `full_text_raw` | text | The text before cleaning. Identical to `full_text` for about 92 percent of orders. |

### The values `text_source` can take

| Value | Meaning |
| --- | --- |
| `born-digital` | The PDF held real text. The text is the document. |
| `ocr-layer` | The PDF held text, but it is somebody else's old OCR of a scan. |
| `ocr-vlm` | The dots.ocr model read the scan. |
| `ocr` | The older Tesseract engine read the scan. |
| `ocr-vlm-failed` | The model ran and produced nothing usable. |
| `ocr-failed` | Tesseract ran and produced nothing usable. |
| `ocr-skipped` | The PDF is a scan, but OCR was not run. |
| `unreadable` | The PDF could not be opened, or held no extractable text. |
| `none` | There is no PDF file on disk. |

## What you can rely on

- The build is repeatable. Run it again on the same input and you get the same
  output.
- No AI model writes any field except the order text, and that model runs
  locally with randomness set to 0.
- Nothing is deleted. Text removed by the cleaner is kept in `dropped_header`
  and `dropped_marks`, and the text before cleaning is kept in `full_text_raw`.
- An empty field is a correct answer. The rules never invent a value.
