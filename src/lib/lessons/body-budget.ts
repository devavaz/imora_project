/**
 * Words of *prose* in an MDX body.
 *
 * Component tags, table pipes and code spans are stripped: they are structure,
 * and a lesson should not be able to buy budget by moving a paragraph into a
 * table. What is left is the text a reader actually reads.
 */
export function countProseWords(mdx: string): number {
  const prose = mdx
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/`[^`]*`/g, " ")
    .replace(/[|#*_>[\]()]/g, " ");
  return prose.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}
