import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth-server";
import { BookmarkInputError, parseBookmarkId, parseBookmarkInput } from "@/lib/profile/bookmarks";
import { addBookmark, listBookmarks, removeBookmark } from "@/lib/profile/bookmarks.server";
import { callerKey, checkRateLimit } from "@/lib/rate-limit";
import { apiError, apiUnauthorized } from "@/lib/api-error";

// GET /api/profile/bookmarks — fetch user's bookmarked questions
export async function GET(req: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();
  const limited = await checkRateLimit(callerKey(req, user.uid), {
    scope: "bookmarks.get",
    limit: 40,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const bookmarks = await listBookmarks(user.uid);
    return NextResponse.json(bookmarks);
  } catch (error) {
    return apiError(error, "Could not load bookmarks");
  }
}

// POST /api/profile/bookmarks — add a bookmark
export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();
  const limited = await checkRateLimit(callerKey(request, user.uid), {
    scope: "bookmarks.post",
    limit: 30,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const body: unknown = await request.json().catch(() => null);
    const bookmark = parseBookmarkInput(body);
    await addBookmark(user.uid, bookmark);

    return NextResponse.json({ ok: true, bookmark });
  } catch (error) {
    if (error instanceof BookmarkInputError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return apiError(error, "Could not save bookmark");
  }
}

// DELETE /api/profile/bookmarks — remove a bookmark
export async function DELETE(request: Request) {
  const user = await getUser();
  if (!user) return apiUnauthorized();
  const limited = await checkRateLimit(callerKey(request, user.uid), {
    scope: "bookmarks.delete",
    limit: 30,
    windowMs: 60_000,
  });
  if (limited) return limited;

  try {
    const { searchParams } = new URL(request.url);
    const questionId = parseBookmarkId(searchParams.get("id"));
    await removeBookmark(user.uid, questionId);

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof BookmarkInputError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return apiError(error, "Could not remove bookmark");
  }
}
