import { AppError } from "../lib/AppError.js";
import {
  DEFAULT_PAGE_LIMIT,
  type Book,
  type BookInput,
  type BookListQuery,
  type BookSortField,
  type BookUpdate,
} from "./books.schema.js";
import type { BooksStore } from "./books.store.js";

export interface BookListResult {
  items: Book[];
  total: number;
  page?: number;
  limit?: number;
  totalPages?: number;
}

function compareBooks(left: Book, right: Book, field: BookSortField): number {
  if (field === "id" || field === "year") {
    return left[field] - right[field];
  }

  return left[field].localeCompare(right[field], undefined, { sensitivity: "base" });
}

export class BooksService {
  constructor(private readonly store: BooksStore) {}

  list(query: BookListQuery = {}): BookListResult {
    let books = this.store.list();

    if (query.author !== undefined) {
      const authorFilter = query.author.toLowerCase();
      books = books.filter((book) => book.author.toLowerCase().includes(authorFilter));
    }

    if (query.search !== undefined) {
      const searchTerm = query.search.toLowerCase();
      books = books.filter(
        (book) =>
          book.title.toLowerCase().includes(searchTerm) ||
          book.author.toLowerCase().includes(searchTerm),
      );
    }

    if (query.sort !== undefined || query.order !== undefined) {
      const sortField = query.sort ?? "id";
      const direction = query.order === "desc" ? -1 : 1;

      books = [...books].sort((left, right) => {
        const comparison = compareBooks(left, right, sortField);
        if (comparison !== 0) {
          return comparison * direction;
        }
        return left.id - right.id;
      });
    }

    const total = books.length;

    if (query.page !== undefined || query.limit !== undefined) {
      const page = query.page ?? 1;
      const limit = query.limit ?? DEFAULT_PAGE_LIMIT;
      const totalPages = total === 0 ? 0 : Math.ceil(total / limit);
      const start = (page - 1) * limit;

      return {
        items: books.slice(start, start + limit),
        total,
        page,
        limit,
        totalPages,
      };
    }

    return {
      items: books,
      total,
    };
  }

  getById(id: number): Book {
    const book = this.store.findById(id);

    if (!book) {
      throw this.notFound(id);
    }

    return book;
  }

  create(input: BookInput): Promise<Book> {
    return this.store.create(input);
  }

  async replace(id: number, input: BookInput): Promise<Book> {
    const book = await this.store.replace(id, input);

    if (!book) {
      throw this.notFound(id);
    }

    return book;
  }

  async update(id: number, input: BookUpdate): Promise<Book> {
    const book = await this.store.update(id, input);

    if (!book) {
      throw this.notFound(id);
    }

    return book;
  }

  async remove(id: number): Promise<void> {
    const book = await this.store.remove(id);

    if (!book) {
      throw this.notFound(id);
    }
  }

  private notFound(id: number): AppError {
    return new AppError(404, "BOOK_NOT_FOUND", `Book with id ${id} was not found`);
  }
}
