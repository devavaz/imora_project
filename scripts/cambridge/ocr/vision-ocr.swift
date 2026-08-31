// Apple Vision OCR CLI — line-level text + confidence + pixel bounding boxes.
//
// Built on demand by lib/ocr/vision.mjs into ocr/bin/vision-ocr (gitignored).
// Vision's engine is the same one behind Live Text; it beats Tesseract on the
// scanned exam pages this repo imports, and — unlike Tesseract — it hands back
// geometry, which is what lets layout.mjs find the real column gutter instead
// of guessing at width/2.
//
//   vision-ocr [--fast] [--no-correction] [--langs=en-US,uz] page1.png page2.png
//
// Emits one JSON array on stdout: [{ image, width, height, engine, lines: [...] }]
// Coordinates are pixels, top-left origin (Vision's own are normalised and
// bottom-left, converted here so callers never have to think about it).

import Foundation
import Vision
import CoreGraphics
import ImageIO

struct Line: Codable {
  let text: String
  let conf: Double
  let x: Int
  let y: Int
  let w: Int
  let h: Int
}

struct PageOut: Codable {
  let image: String
  let width: Int
  let height: Int
  let engine: String
  let lines: [Line]
  let error: String?
}

func loadCGImage(_ path: String) -> CGImage? {
  let url = URL(fileURLWithPath: path)
  guard
    let src = CGImageSourceCreateWithURL(url as CFURL, nil),
    let img = CGImageSourceCreateImageAtIndex(
      src, 0, [kCGImageSourceShouldCache: false] as CFDictionary)
  else { return nil }
  return img
}

var paths: [String] = []
var fast = false
var correction = true
var langs = ["en-US"]

for a in CommandLine.arguments.dropFirst() {
  if a == "--fast" {
    fast = true
  } else if a == "--no-correction" {
    correction = false
  } else if a.hasPrefix("--langs=") {
    langs = String(a.dropFirst("--langs=".count)).split(separator: ",").map(String.init)
  } else if a.hasPrefix("--") {
    FileHandle.standardError.write("vision-ocr: unknown flag \(a)\n".data(using: .utf8)!)
    exit(2)
  } else {
    paths.append(a)
  }
}

if paths.isEmpty {
  FileHandle.standardError.write(
    "usage: vision-ocr [--fast] [--no-correction] [--langs=a,b] <image>...\n".data(using: .utf8)!)
  exit(2)
}

var out: [PageOut] = []

for path in paths {
  guard let cg = loadCGImage(path) else {
    out.append(
      PageOut(
        image: path, width: 0, height: 0, engine: "vision", lines: [],
        error: "cannot decode image"))
    continue
  }

  let W = Double(cg.width)
  let H = Double(cg.height)

  let req = VNRecognizeTextRequest()
  req.recognitionLevel = fast ? .fast : .accurate
  req.usesLanguageCorrection = correction
  req.recognitionLanguages = langs
  // Revision 3 is the current maximum on macOS 13+; pinning it keeps output
  // stable across OS updates, which the cross-engine agreement check relies on.
  if #available(macOS 13.0, *) {
    req.revision = VNRecognizeTextRequestRevision3
  }

  do {
    let handler = VNImageRequestHandler(cgImage: cg, options: [:])
    try handler.perform([req])
    let observations = req.results ?? []
    var lines: [Line] = []
    lines.reserveCapacity(observations.count)
    for o in observations {
      guard let best = o.topCandidates(1).first else { continue }
      let bb = o.boundingBox
      lines.append(
        Line(
          text: best.string,
          conf: Double(best.confidence),
          x: Int((bb.minX * W).rounded()),
          y: Int(((1.0 - bb.maxY) * H).rounded()),
          w: Int((bb.width * W).rounded()),
          h: Int((bb.height * H).rounded())))
    }
    out.append(
      PageOut(
        image: path, width: cg.width, height: cg.height,
        engine: fast ? "vision-fast" : "vision", lines: lines, error: nil))
  } catch {
    out.append(
      PageOut(
        image: path, width: cg.width, height: cg.height, engine: "vision", lines: [],
        error: "\(error)"))
  }
}

let enc = JSONEncoder()
enc.outputFormatting = [.withoutEscapingSlashes]
FileHandle.standardOutput.write(try enc.encode(out))
