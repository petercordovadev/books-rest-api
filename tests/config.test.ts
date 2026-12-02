import path from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_MAX_BOOKS, loadConfig, MAX_TIMEOUT_MS } from "../src/config.js";

describe("loadConfig", () => {
  const root = "/tmp/books-api-test";

  it("loads default values when environment variables are omitted", () => {
    const loaded = loadConfig({}, root);

    expect(loaded).toEqual({
      nodeEnv: "development",
      port: 3000,
      dbPath: path.resolve(root, "data/db.json"),
      seedPath: path.resolve(root, "data/books.seed.json"),
      rateLimitWindowMs: 15 * 60 * 1000,
      rateLimitMax: 100,
      maxBooks: DEFAULT_MAX_BOOKS,
      trustProxy: false,
    });
  });

  it("parses valid custom values within bounds", () => {
    const loaded = loadConfig(
      {
        NODE_ENV: "production",
        PORT: "8080",
        DB_PATH: "custom/db.json",
        SEED_PATH: "custom/seed.json",
        RATE_LIMIT_WINDOW_MS: String(MAX_TIMEOUT_MS),
        RATE_LIMIT_MAX: "250",
        MAX_BOOKS: "500",
        TRUST_PROXY: "true",
      },
      root,
    );

    expect(loaded).toEqual({
      nodeEnv: "production",
      port: 8080,
      dbPath: path.resolve(root, "custom/db.json"),
      seedPath: path.resolve(root, "custom/seed.json"),
      rateLimitWindowMs: MAX_TIMEOUT_MS,
      rateLimitMax: 250,
      maxBooks: 500,
      trustProxy: true,
    });
  });

  it("rejects out-of-range or non-integer PORT values", () => {
    for (const invalidPort of ["0", "65536", "-1", "3000.5", "1e3", "abc", " 3000"]) {
      expect(() => loadConfig({ PORT: invalidPort }, root)).toThrow(/Invalid PORT/);
    }
  });

  it("rejects out-of-range or non-integer RATE_LIMIT_WINDOW_MS values", () => {
    for (const invalidWindow of ["0", "-100", String(MAX_TIMEOUT_MS + 1), "100.5", "Infinity"]) {
      expect(() => loadConfig({ RATE_LIMIT_WINDOW_MS: invalidWindow }, root)).toThrow(
        /Invalid RATE_LIMIT_WINDOW_MS/,
      );
    }
  });

  it("rejects out-of-range or non-integer RATE_LIMIT_MAX values", () => {
    for (const invalidMax of ["0", "-5", String(MAX_TIMEOUT_MS + 1), "10.2", "NaN"]) {
      expect(() => loadConfig({ RATE_LIMIT_MAX: invalidMax }, root)).toThrow(
        /Invalid RATE_LIMIT_MAX/,
      );
    }
  });

  it("rejects out-of-range or non-integer MAX_BOOKS values", () => {
    for (const invalidMaxBooks of ["0", "-1", String(MAX_TIMEOUT_MS + 1), "50.5", "many"]) {
      expect(() => loadConfig({ MAX_BOOKS: invalidMaxBooks }, root)).toThrow(/Invalid MAX_BOOKS/);
    }
  });
});
