import { z } from "zod";

export const LINES_PER_PAGE = 50; // in every long list, except the one of members

export const pageOf = {
  page: z.number().int(), // 1 is the first page
  pages: z.number().int(),
  total: z.number().int(),
};

// Which page to show. Past the end means the last one.
export function pagesFor(total: number, asked: number, perPage = LINES_PER_PAGE) {
  const pages = Math.max(1, Math.ceil(total / perPage));
  return { page: Math.min(asked, pages), pages, total };
}
