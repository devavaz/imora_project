import sharp from "sharp";
import fs from "node:fs";
const [,, svgPath, out] = process.argv;
const buf = Buffer.from(fs.readFileSync(svgPath, "utf8"));
await sharp(buf, { density: 300 })
  .resize(420, 420)
  .flatten({ background: "#ffffff" })
  .png()
  .toFile(out);
console.log("ok", out);
