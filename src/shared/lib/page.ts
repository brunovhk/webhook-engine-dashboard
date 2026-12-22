/** The backend rejects pages beyond its own maximum. */
const MAX_PAGE = 1_000_000;

/** Anything that cannot be a page number reads as the first page. */
export function readPage(params: URLSearchParams): number {
  const page = Number(params.get('page'));
  return Number.isInteger(page) && page > 0 && page <= MAX_PAGE ? page : 1;
}
