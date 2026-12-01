export function readListPagination(params: URLSearchParams) {
  const page = Number(params.get('page') ?? 1);
  const pageSize = Number(params.get('pageSize') ?? 10);
  const valid =
    Number.isSafeInteger(page) &&
    page >= 1 &&
    page <= Math.floor(2_147_483_647 / 100) &&
    Number.isSafeInteger(pageSize) &&
    pageSize >= 1 &&
    pageSize <= 100;
  const from = (page - 1) * pageSize;

  return {
    enabled: params.has('page') || params.has('pageSize'),
    valid,
    page,
    pageSize,
    from,
    to: from + pageSize - 1,
  };
}

export function listPageMetadata(
  { page, pageSize }: ReturnType<typeof readListPagination>,
  total: number
) {
  return { page, pageSize, total, totalPages: Math.ceil(total / pageSize) };
}
