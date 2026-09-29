/**
 * The day planner's practice query key, in a module of its own: the launcher
 * on every page invalidates it and the panel reads it, and neither should
 * have to import the other to agree on a string.
 */
export const TODAY_QUERY = "planner-today";

/** Per account, so a sign-out and a different sign-in never share a rail. */
export const todayQueryKey = (uid: string | null) => [TODAY_QUERY, uid] as const;
