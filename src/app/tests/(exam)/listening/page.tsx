import { redirect } from "next/navigation";

// Legacy URL shape (/tests/listening?book=X&test=N&part=P) — permanently moved
// to the statically generated /tests/listening/[book]/[test]. This page only
// redirects, so it stays a cheap dynamic route with no data fetch.

interface Props {
  searchParams: Promise<{
    book?: string | string[];
    test?: string | string[];
    part?: string | string[];
  }>;
}

function pick(value: string | string[] | undefined): string | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

export default async function LegacyListeningExamPage({ searchParams }: Props) {
  const params = await searchParams;
  const bookId = pick(params.book);
  const test = pick(params.test);
  if (!bookId || !test || !Number.isFinite(Number(test))) redirect("/tests");

  const part = pick(params.part);
  redirect(`/tests/listening/${bookId}/${test}${part ? `?part=${part}` : ""}`);
}
