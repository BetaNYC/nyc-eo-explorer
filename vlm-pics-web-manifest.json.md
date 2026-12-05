# How the picture manifest (`vlm-pics-web/manifest.json`) is made

## A note on the file name

This document is named `vlm-pics-web-manifest.json.md` rather than
`manifest.json.md`. The file it describes is called `manifest.json`, but it sits
in a directory called `vlm-pics-web/` in the data repository. This explorer
project generates a different file that is also called `manifest.json`. The
longer name here keeps the 2 apart.

## Start here: the words this document uses

You do not need to know either repository to read this.

**The data repository** is a second project on GitHub called
`BetaNYC/nyc-executive-orders`. This explorer project reads the JSON files it
produces.

**A bound volume** is a printed book. City staff collected the mayoral orders of
several years and bound them into 1 book. 14 such books exist for 1946 to 1973.
The city library scanned them. Each scan is 1 PDF file of 100 to 400 pages.

**OCR** means Optical Character Recognition. It is the act of reading text out
of a picture of a page.

**dots.ocr** is the OCR model this project uses. It runs on the local machine.
It reads a picture of a page and returns each block on the page with its
rectangle, its category, and its text.

**A bounding box**, or bbox, is a rectangle on a page, given as 4 numbers: the
left edge, the top edge, the right edge and the bottom edge.

**A crop** is a small image cut out of a page.

**DPI** means dots per inch. It is how finely a page is turned into an image. A
higher number gives a larger, sharper image.

**PyMuPDF** is a software library that opens PDF files, renders pages as images,
and cuts pieces out of them.

## What this file is for

When the OCR model reads a page, it labels each block with a category. One of
its 11 categories is `Picture`. The model returns **no text** for such a block,
because there are no words in it.

Every later step then throws those blocks away. The program that cuts books into
documents drops them from reading order. The program that builds the order text
drops them too.

That is correct for the text. But the pictures are real content:

- The engraved city seal in the letterhead.
- The mayor's handwritten signature at the foot of the order.
- The library's date stamp.
- The occasional real figure or diagram.

So a separate program turns each of those rectangles back into an actual image,
cut fresh from the original PDF file. This manifest is the index of those
images. It is what lets the explorer show the pictures beside an order.

## Two programs, in order

| Program | Job | Output |
| --- | --- | --- |
| `scripts/run_picture_clips.py` | Cut each `Picture` rectangle out of the book as a lossless PNG image. | `vlm-pics/` |
| `scripts/build_web_crops.py` | Re-encode each PNG as a smaller JPEG. | `vlm-pics-web/` |

The second program exists for size. 2,147 crops as PNG come to 472 megabytes.
The same crops as JPEG come to about 72 megabytes, which is 15 percent of the
bytes. The loss is invisible on photographs of a bound book.

That difference decides which tree gets published. `vlm-pics/` is not committed
to the data repository. `vlm-pics-web/` is committed, as plain files, so this
explorer's build can check the data repository out and never spend bandwidth on
large-file storage.

The 2 trees carry the **same** manifest shape. The only difference is the file
extension inside each entry: `.png` in one, `.jpg` in the other.

## Step 1: cut the crops

The program reads the page files the OCR step wrote, at
`sources/gpp/volumes/ocr/<book>/page_NNNN.json`. It never re-runs the model. It
opens the original PDF file only to render pixels.

For each page that holds at least 1 `Picture` block, it does this:

### Work out the geometry

This is the part that must be exact. A rectangle from the model is measured in
the model's own coordinate space, and 3 transformations sit between that and the
PDF page.

1. **The render size.** The OCR step turned the page into an image at 200 dots
   per inch. The program computes what that image's size was. It computes it
   rather than rendering it, using the same arithmetic the library does inside.
2. **The model size.** The model does not see the full render. It sees a resized
   copy, rounded and capped by area. Its coordinates live in that space.
3. **The rotation.** 2 of the 14 books were scanned sideways, so the OCR step
   turned those pages a quarter turn clockwise before the model saw them. Every
   measurement above is therefore taken in the **rotated** frame, because that is
   the image the model was given.

A quarter turn swaps the width and the height. Resizing the swapped shape is not
the same as swapping the resized result. Getting this wrong scales every
rectangle by the page's aspect ratio, which gives a visibly wrong crop rather
than a subtle one.

The setting that says which resolution the OCR ran at **must** match the real
one. If it does not, every crop lands somewhere else on the page.

### Cut the image

The program maps the rectangle back into PDF coordinates, adds a 2 percent pad
around it, and renders that area at 300 dots per inch. If the page was rotated,
the crop is rotated the same way, so a signature from a sideways-scanned book
comes out upright like every other crop.

The image is saved as:

```
<book name>/page_NNNN_pic_KK[_sig|_seal].png
```

`NNNN` is the page number in the whole PDF file, counting from 1. `KK` is the
index among `Picture` blocks on that page, in reading order.

### Guess what the picture is

The model has **one** `Picture` category and no more. So the signature, the seal,
the library stamp, a scanner artifact and a printed ornament all arrive
indistinguishable.

2 shapes are worth naming, so the program measures 6 signals and applies 2 rules.

**Is it a signature?** All 5 tests must pass:

| Test | Threshold | Why |
| --- | --- | --- |
| Its centre sits low on the page. | at or below 40 percent from the top | A signature is under the body text. The seal and the stamps sit up in the letterhead band. This is the strongest single signal. |
| It is wider than it is tall. | aspect ratio 1.2 or more | Signature strokes run horizontally. Seals are square, about 0.9. |
| It is not tiny. | at least 12 percent of the page width | This excludes printed ornaments. |
| Its ink is sparse. | density 0.15 or lower | An engraved seal is dense, 0.18 to 0.38. |
| It is near the end of the page's blocks. | at least 60 percent through | A signature comes at the end of an order. |

There is deliberately **no lower** limit on ink. Faint pencil and light ink
measure 0.0 against the threshold used, and 3 real signatures in 1 book do
exactly that. A lower limit would drop them.

**Is it the city seal?** The seal is the most stereotyped thing in these books,
the same engraving printed page after page. So this rule is shape and size only:

| Test | Threshold |
| --- | --- |
| Nearly square. | aspect ratio between 0.75 and 1.05 |
| A narrow width band. | between 4 and 15 percent of the page width |
| Not flat. | at least 3 percent of the page height |

Anything neither rule recognizes stays untagged, rather than being forced into a
bucket. On 1 book: 38 signatures, 56 seals and 15 untagged, out of 109 pictures.

**Treat the tags as a filter for a person, not as truth.** Every measurement
behind a tag is written into the manifest beside it, so a wrong call is visible
rather than baked in. The thresholds were calibrated on 1 book's scans. Check
them again on a book whose scans look different.

### Merge into the manifest

The manifest is updated, not rewritten. A run over 1 book replaces that book's
entries and leaves the other 13 alone. That matters because the books are OCR'd
one at a time over a long period.

## Step 2: make the web copies

The second program walks `vlm-pics/` and writes a matching tree under
`vlm-pics-web/`, 1 JPEG per PNG, at quality 85.

It also copies the manifest, with every image name changed from `.png` to
`.jpg`. It copies rather than points at the original, so the published tree
stands on its own in a checkout where `vlm-pics/` does not exist.

1 extra rule caps a tail of bad rectangles. A handful of crops in 1 book are most
of a page rather than a seal, because the model called the whole scan a
`Picture`. Those dominate the byte count out of all proportion to their number.
So the long edge of any image is capped at 2,000 pixels. At 300 dots per inch
that is still about 4 times a seal's size on screen, so the cap only ever bites
on the full-page mistakes it is there for.

Re-running either program is a no-op. An existing output file is left alone.
JPEG carries no timestamp and the encoder settings are fixed, so a crop that is
re-encoded comes out identical to the last one.

## The output format

The file is a single JSON object with 1 field, `pictures`, holding a list. Today
that list holds 2,147 entries. The list is sorted by book, then page, then index
on the page.

Here is 1 entry:

```json
{
  "volume": "1946-01-07_1950-10-04_ODwyer-Impellitteri_Memoranda",
  "pdf_path": "sources/gpp/volumes/1946-01-07_1950-10-04_ODwyer-Impellitteri_Memoranda.pdf",
  "page": 9,
  "picture_index": 0,
  "element_index": 0,
  "image": "1946-01-07_1950-10-04_ODwyer-Impellitteri_Memoranda/page_0009_pic_00_seal.jpg",
  "tag": "seal",
  "shape_signals": {
    "y_center_frac": 0.1128,
    "aspect_ratio": 0.923,
    "width_frac": 0.078,
    "height_frac": 0.0642,
    "tail_frac": 0.0,
    "ink_density": 0.23822
  },
  "bbox_model": [942, 244, 1121, 438],
  "bbox_render_px": [947.33, 243.35, 1127.35, 436.84],
  "bbox_pdf_pt": [341.04, 87.608, 405.845, 157.263],
  "clip_pdf_pt": [339.744, 86.215, 407.141, 158.656],
  "crop_px": [282, 303],
  "ocr_dpi": 200,
  "dpi": 300,
  "pad_pct": 2.0,
  "ink": { "ink_px": 3277, "area_px": 13756, "density": 0.23822 },
  "logprob_stats": { "bbox": { "n_tokens": 19, "mean": -0.341 } }
}
```

### Every field

| Field | What it holds |
| --- | --- |
| `volume` | The book's name, which is also the directory the image sits in. |
| `pdf_path` | Where the book's PDF file sits in the data repository. |
| `page` | The page in the whole PDF file, counting from 1. |
| `picture_index` | Which `Picture` block this is on that page, counting from 0. |
| `element_index` | Which block this is among **all** blocks on the page, in reading order. |
| `image` | The image file's path, relative to the manifest. |
| `tag` | `sig`, `seal`, or empty. A guess, not model output. |
| `shape_signals` | The 6 measurements the tag rules used. See below. |
| `bbox_model` | The rectangle as the model gave it. |
| `bbox_render_px` | The same rectangle in the rendered image. |
| `bbox_pdf_pt` | The same rectangle in PDF coordinates. |
| `clip_pdf_pt` | The rectangle actually cut, which is the above plus the pad. |
| `crop_px` | The saved image's width and height in pixels. |
| `ocr_dpi` | The resolution the OCR step rendered at. |
| `dpi` | The resolution this crop was rendered at. |
| `pad_pct` | How much pad was added around the rectangle. |
| `ink` | How much of the rectangle is ink. |
| `logprob_stats` | The model's own certainty about the rectangle it gave. |

**The 6 shape signals:**

| Signal | Meaning |
| --- | --- |
| `y_center_frac` | How far down the page the centre sits. 0 is the top, 1 is the bottom. |
| `aspect_ratio` | Width divided by height. Above 1 is wide; below 1 is tall. |
| `width_frac` | The width as a share of the page width. |
| `height_frac` | The height as a share of the page height. |
| `tail_frac` | How far through the page's blocks this one sits. |
| `ink_density` | The share of the rectangle that is dark. |

All 4 rectangle fields are kept on purpose. A wrong crop is then a wrong number
somebody can find, rather than a mystery.

## How the explorer uses this file

The explorer's build program joins this manifest to the orders, but the join is
not direct. The 2 sides do not share a key.

- This manifest records a picture as "book X, page 44".
- The provenance file records an order as "order Y is on pages 44, 46, 48, 50 of
  book X". See `pre1974_provenance.json.md`.

So the join is on the pair of the book path and the page number. The result is:
this order has these pictures.

2 rules follow from that:

1. **A page can belong to 2 orders**, because one order ends where the next
   begins. So a crop is attached to **every** order claiming its page, not to the
   first one found.
2. **A crop on a page no order claims** belongs to nothing. Index pages, cover
   pages and library endpapers produce these. They are counted as orphans and
   left out, rather than silently dropped.

The explorer writes the result to a file called `pictures.json`, grouped by
order, and copies the referenced images into the published site. It copies only
the images the result actually references, so a stale image left behind by an
earlier run does not ride along.

## What you can rely on

- No model runs here. The OCR model's job ended at giving a rectangle. This is
  arithmetic plus rendering.
- Re-running writes nothing new, so a routine run adds no files.
- Every tag is a guess, and every number behind the guess is published beside it.
- A book that has not been OCR'd yet simply has no entries. It is reported and
  skipped, not silently counted as empty.
