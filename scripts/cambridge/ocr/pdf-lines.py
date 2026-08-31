#!/usr/bin/env python3
"""PDF triage + page rendering for the OCR pipeline (PyMuPDF).

Two subcommands, both emitting one JSON object on stdout:

  probe  <pdf> <start> <end>              per-page text-layer survey
  render <pdf> <start> <end> <out> <dpi>  rasterise pages to PNG

`probe` is the step that decides whether a page needs OCR at all. A digital
PDF's own text layer is byte-perfect; OCRing it can only lose information. But
"has a text layer" is not the same as "has a good text layer" — pirate scans
are routinely pre-OCRed with a bad engine, so probe returns the native lines
themselves and lets the caller score them before trusting them.

Native line boxes come back in PDF points and rendered ones in pixels; both are
reported alongside the page width/height they belong to, so downstream layout
work stays resolution-independent.
"""
import json
import sys
from pathlib import Path

import fitz


def line_items(page):
    """Native text as line-level records matching the OCR engines' shape."""
    out = []
    try:
        data = page.get_text("dict")
    except Exception:
        return out
    for block in data.get("blocks", []):
        if block.get("type") != 0:  # 0 = text, 1 = image
            continue
        for line in block.get("lines", []):
            text = "".join(span.get("text", "") for span in line.get("spans", []))
            if not text.strip():
                continue
            x0, y0, x1, y1 = line.get("bbox", (0, 0, 0, 0))
            out.append(
                {
                    "text": text,
                    "conf": 1.0,
                    "x": round(x0),
                    "y": round(y0),
                    "w": round(x1 - x0),
                    "h": round(y1 - y0),
                }
            )
    return out


def text_coverage(page, lines):
    """Fraction of the page covered by native text boxes.

    Raw character count is a bad signal on its own: a scanned page whose only
    text layer is a running head and a folio still reports a few hundred
    characters. Comparing the area the text actually occupies against the area
    the images occupy is what separates "digital page" from "scan with a
    caption".
    """
    page_area = abs(page.rect.get_area())
    if page_area <= 0:
        return 0.0
    covered = sum(line["w"] * line["h"] for line in lines)
    return min(covered / page_area, 1.0)


def image_coverage(page):
    """Fraction of the page covered by raster images (1.0 => full-page scan)."""
    page_area = abs(page.rect.get_area())
    if page_area <= 0:
        return 0.0
    covered = 0.0
    for info in page.get_image_info():
        bbox = fitz.Rect(info["bbox"])
        covered += abs((bbox & page.rect).get_area())
    return min(covered / page_area, 1.0)


def probe(pdf, start, end):
    doc = fitz.open(pdf)
    pages = []
    for i in range(start - 1, min(end, doc.page_count)):
        page = doc[i]
        lines = line_items(page)
        chars = sum(len(line["text"].strip()) for line in lines)
        pages.append(
            {
                "page": i + 1,
                "width": round(page.rect.width),
                "height": round(page.rect.height),
                "rotation": page.rotation,
                "unit": "pt",
                "chars": chars,
                "textCoverage": round(text_coverage(page, lines), 4),
                "imageCoverage": round(image_coverage(page), 4),
                "imageCount": len(page.get_images(full=True)),
                "lines": lines,
            }
        )
    return {"pdf": str(pdf), "pageCount": doc.page_count, "pages": pages}


def render(pdf, start, end, out, dpi, pages_wanted=None):
    doc = fitz.open(pdf)
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    rendered = []
    for i in range(start - 1, min(end, doc.page_count)):
        num = i + 1
        if pages_wanted is not None and num not in pages_wanted:
            continue
        page = doc[i]
        # Render the composited page rather than lifting the embedded image:
        # a scan whose page carries an overlay (stamps, redactions, the
        # publisher's own text layer) must be OCRed as the reader sees it.
        pix = page.get_pixmap(dpi=dpi, colorspace=fitz.csGRAY)
        path = out / f"p{num:04d}.png"
        pix.save(str(path))
        rendered.append(
            {"page": num, "path": str(path), "width": pix.width, "height": pix.height, "unit": "px"}
        )
    return {"rendered": rendered, "dpi": dpi}


def main():
    if len(sys.argv) < 4:
        sys.exit("usage: pdf-lines.py probe|render <pdf> <start> <end> [out] [dpi] [pages-csv]")
    cmd, pdf, start, end = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
    if cmd == "probe":
        result = probe(pdf, start, end)
    elif cmd == "render":
        out, dpi = sys.argv[5], int(sys.argv[6])
        wanted = None
        if len(sys.argv) > 7 and sys.argv[7]:
            wanted = {int(x) for x in sys.argv[7].split(",") if x}
        result = render(pdf, start, end, out, dpi, wanted)
    else:
        sys.exit(f"unknown command {cmd}")
    json.dump(result, sys.stdout, ensure_ascii=False)


if __name__ == "__main__":
    main()
