/** Split blank-line paragraphs and keep editor list items on their own lines. */
export function splitBodyIntoBlocks(text: string): string[] {
  const normalized = text.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];
  return normalized
    .split(/\n\s*\n+/)
    .map((block) => {
      const lines = block.split(/\n+/).map((line) => line.trim());
      const listItem = (line: string) =>
        /^(?:(?:\*\*)?\d{1,2}(?:\*\*)?[.)]|[-–•*])\s+/.test(line);
      return lines.reduce(
        (result, line, index) =>
          result + (index === 0 ? "" : listItem(line) || listItem(lines[index - 1]) ? "\n" : " ") + line,
        "",
      ).replace(/ {2,}/g, " ").trim();
    })
    .filter(Boolean);
}
