// Reads the optional `since` / `until` query params shared by the report APIs.
// Returns a Prisma date filter, or undefined when neither bound was sent.
export function reportDateRange(req: Request): { gte?: Date; lte?: Date } | undefined {
  const { searchParams } = new URL(req.url);
  const since = searchParams.get("since");
  const until = searchParams.get("until");
  if (!since && !until) return undefined;
  return {
    ...(since ? { gte: new Date(since) } : {}),
    ...(until ? { lte: new Date(until) } : {}),
  };
}
