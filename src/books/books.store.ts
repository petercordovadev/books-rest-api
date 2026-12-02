import { randomUUID } from "node:crypto";
import { copyFile, mkdir, open, readFile, rename, unlink } from "node:fs/promises";
import path from "node:path";
import { DEFAULT_MAX_BOOKS } from "../config.js";
import { AppError } from "../lib/AppError.js";
import { databaseSchema, type Book, type BookInput, type BookUpdate } from "./books.schema.js";

interface BooksStoreOptions {
  dbPath: string;
  seedPath: string;
  maxBooks?: number;
}

export class BooksStore {
  private books: Book[] = [];
  private lastId = 0;
  private initialized = false;
  private readonly dbPath: string;
  private readonly seedPath: string;
  private readonly maxBooks: number;
  private mutationQueue: Promise<unknown> = Promise.resolve();

  constructor({ dbPath, seedPath, maxBooks = DEFAULT_MAX_BOOKS }: BooksStoreOptions) {
    if (!Number.isSafeInteger(maxBooks) || maxBooks < 1) {
      throw new RangeError(`Invalid maxBooks: expected a positive integer, received ${maxBooks}`);
    }

    this.dbPath = dbPath;
    this.seedPath = seedPath;
    this.maxBooks = maxBooks;
  }

  async init(): Promise<void> {
    await mkdir(path.dirname(this.dbPath), { recursive: true });
    await this.ensureDatabaseExists();
    await this.load();
    this.initialized = true;
  }

  flush(): Promise<void> {
    return this.mutationQueue.then(
      () => undefined,
      () => undefined,
    );
  }

  list(): Book[] {
    this.assertInitialized();
    return this.books.map((book) => ({ ...book }));
  }

  findById(id: number): Book | undefined {
    this.assertInitialized();
    const book = this.books.find((item) => item.id === id);
    return book ? { ...book } : undefined;
  }

  create(input: BookInput): Promise<Book> {
    return this.enqueue(async () => {
      if (this.books.length >= this.maxBooks) {
        throw new AppError(
          409,
          "BOOK_LIMIT_REACHED",
          `Catalog capacity limit of ${this.maxBooks} books reached`,
        );
      }

      const nextBookId = this.computeNextId();
      const book: Book = { id: nextBookId, ...input };
      const nextBooks = [...this.books, book];

      await this.persist(nextBooks);
      this.books = nextBooks;
      this.lastId = nextBookId;

      return { ...book };
    });
  }

  replace(id: number, input: BookInput): Promise<Book | undefined> {
    return this.enqueue(async () => {
      const index = this.books.findIndex((book) => book.id === id);
      const previous = this.books[index];

      if (!previous) {
        return undefined;
      }

      const updated: Book = { id, ...input };
      const nextBooks = [...this.books];
      nextBooks[index] = updated;

      await this.persist(nextBooks);
      this.books = nextBooks;

      return { ...updated };
    });
  }

  update(id: number, input: BookUpdate): Promise<Book | undefined> {
    return this.enqueue(async () => {
      const index = this.books.findIndex((book) => book.id === id);
      const current = this.books[index];

      if (!current) {
        return undefined;
      }

      const updated: Book = {
        id: current.id,
        title: input.title ?? current.title,
        author: input.author ?? current.author,
        year: input.year ?? current.year,
      };

      const nextBooks = [...this.books];
      nextBooks[index] = updated;

      await this.persist(nextBooks);
      this.books = nextBooks;

      return { ...updated };
    });
  }

  remove(id: number): Promise<Book | undefined> {
    return this.enqueue(async () => {
      const index = this.books.findIndex((book) => book.id === id);

      if (index === -1) {
        return undefined;
      }

      const removed = this.books[index];

      if (!removed) {
        return undefined;
      }

      const nextBooks = [...this.books.slice(0, index), ...this.books.slice(index + 1)];

      await this.persist(nextBooks);
      this.books = nextBooks;

      return { ...removed };
    });
  }

  private assertInitialized(): void {
    if (!this.initialized) {
      throw new Error("BooksStore must be initialized with init() before use");
    }
  }

  private async ensureDatabaseExists(): Promise<void> {
    try {
      await readFile(this.dbPath, "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        throw error;
      }

      await copyFile(this.seedPath, this.dbPath);
    }
  }

  private async load(): Promise<void> {
    const raw = await readFile(this.dbPath, "utf8");
    let parsed: unknown;

    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error(`Database file is not valid JSON: ${this.dbPath}`);
    }

    const result = databaseSchema.safeParse(parsed);

    if (!result.success) {
      throw new Error(`Database file has an invalid shape: ${this.dbPath}`);
    }

    this.books = result.data.books;
    this.lastId = this.books.reduce((max, book) => Math.max(max, book.id), 0);
  }

  private computeNextId(): number {
    const currentMax = this.books.reduce((max, book) => Math.max(max, book.id), this.lastId);
    if (currentMax >= Number.MAX_SAFE_INTEGER) {
      throw new Error("Maximum book id limit reached");
    }
    return currentMax + 1;
  }

  private async persist(books: Book[]): Promise<void> {
    const temporaryPath = `${this.dbPath}.${process.pid}.${randomUUID()}.tmp`;
    const payload = `${JSON.stringify({ books }, null, 2)}\n`;

    try {
      const handle = await open(temporaryPath, "w", 0o600);
      try {
        await handle.writeFile(payload, "utf8");
        await handle.sync();
      } finally {
        await handle.close();
      }
      await rename(temporaryPath, this.dbPath);
    } catch (error) {
      await unlink(temporaryPath).catch(() => undefined);
      throw error;
    }
  }

  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    this.assertInitialized();
    const run = this.mutationQueue.then(operation, operation);

    this.mutationQueue = run.then(
      () => undefined,
      () => undefined,
    );

    return run;
  }
}
