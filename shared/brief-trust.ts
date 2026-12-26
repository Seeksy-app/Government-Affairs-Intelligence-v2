export function buckets<T extends { score: number }>(ordered: T[]) {
  return {
    high: ordered.filter((i) => i.score >= 70).slice(0, 5),
    watch: ordered.filter((i) => i.score >= 40 && i.score < 70).slice(0, 10),
  };
}
export function latestPublication(items: { publishedAt: Date | null }[]) {
  const latest = items.reduce(
    (n, item) => Math.max(n, item.publishedAt?.getTime() || 0),
    0,
  );
  return latest ? new Date(latest).toISOString() : null;
}
