/**
 * Serialize a schema.org object for a JSON-LD <script> block.
 *
 * JSON.stringify alone is not safe inside <script>: a `</script>` sequence in
 * any string value ends the block early and turns the rest into markup.
 * Escaping `<` as `<` (valid JSON, identical parse result) closes that
 * injection path no matter where the data came from.
 */
export function jsonLdString(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
