const normalized = (search: URLSearchParams) => {
  search.sort();
  return search.toString();
};

export const isSameSearch = (
  current: URLSearchParams,
  next: Record<string, string>,
): boolean =>
  normalized(new URLSearchParams(current)) ===
  normalized(new URLSearchParams(next));
