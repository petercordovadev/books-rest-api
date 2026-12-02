import { z } from "zod";
import { AppError } from "../lib/AppError.js";
import { formatZodIssues } from "../lib/formatZodIssues.js";

export const DEFAULT_PAGE_LIMIT = 20;
export const MAX_PAGE_LIMIT = 100;

export const bookSortFields = ["id", "title", "author", "year"] as const;
export const sortOrders = ["asc", "desc"] as const;

export const bookSchema = z
  .object({
    id: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
    title: z.string().trim().min(1, "Title is required").max(200, "Title is too long"),
    author: z.string().trim().min(1, "Author is required").max(120, "Author is too long"),
    year: z
      .number()
      .int("Year must be an integer")
      .min(0, "Year cannot be negative")
      .refine((year) => year <= new Date().getFullYear(), {
        message: "Year cannot be in the future",
      }),
  })
  .strict();

export const bookInputSchema = bookSchema.omit({ id: true });

export const bookUpdateSchema = bookInputSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, "At least one field must be provided");

const bookIdSchema = z
  .string()
  .regex(/^[1-9]\d*$/, "Book id must be a positive integer")
  .transform((value) => Number(value))
  .pipe(z.number().int().positive().max(Number.MAX_SAFE_INTEGER));

const pageQuerySchema = z
  .string()
  .regex(/^[1-9]\d*$/, "Page must be a positive integer")
  .transform((value) => Number(value))
  .pipe(z.number().int().positive().max(Number.MAX_SAFE_INTEGER));

const limitQuerySchema = z
  .string()
  .regex(/^[1-9]\d*$/, "Limit must be a positive integer")
  .transform((value) => Number(value))
  .pipe(
    z
      .number()
      .int()
      .min(1, "Limit must be at least 1")
      .max(MAX_PAGE_LIMIT, `Limit cannot exceed ${MAX_PAGE_LIMIT}`),
  );

export const bookListQuerySchema = z
  .object({
    page: pageQuerySchema.optional(),
    limit: limitQuerySchema.optional(),
    author: z
      .string()
      .trim()
      .min(1, "Author filter cannot be empty")
      .max(120, "Author filter is too long")
      .optional(),
    search: z
      .string()
      .trim()
      .min(1, "Search query cannot be empty")
      .max(200, "Search query is too long")
      .optional(),
    sort: z.enum(bookSortFields).optional(),
    order: z.enum(sortOrders).optional(),
  })
  .strict();

export const databaseSchema = z
  .object({
    books: z.array(bookSchema),
  })
  .strict()
  .refine(
    (database) => new Set(database.books.map((book) => book.id)).size === database.books.length,
    "Book ids must be unique",
  );

export type Book = z.infer<typeof bookSchema>;
export type BookInput = z.infer<typeof bookInputSchema>;
export type BookUpdate = z.infer<typeof bookUpdateSchema>;
export type BookSortField = (typeof bookSortFields)[number];
export type SortOrder = (typeof sortOrders)[number];
export type BookListQuery = z.infer<typeof bookListQuerySchema>;

export function parseBookId(raw: unknown): number {
  if (typeof raw === "number") {
    if (Number.isSafeInteger(raw) && raw > 0) {
      return raw;
    }

    throw new AppError(400, "INVALID_BOOK_ID", "Book id must be a positive integer");
  }

  const result = bookIdSchema.safeParse(raw);

  if (!result.success) {
    throw new AppError(400, "INVALID_BOOK_ID", "Book id must be a positive integer");
  }

  return result.data;
}

export function parseBookListQuery(raw: unknown): BookListQuery {
  const result = bookListQuerySchema.safeParse(raw);

  if (!result.success) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Query parameters are invalid",
      formatZodIssues(result.error),
    );
  }

  return result.data;
}
