import { Router, type RequestHandler } from "express";
import { validateBody } from "../middleware/validate.js";
import {
  bookInputSchema,
  bookUpdateSchema,
  parseBookId,
  parseBookListQuery,
} from "./books.schema.js";
import type { BooksService } from "./books.service.js";

const validateBookIdParam: RequestHandler = (req, _res, next) => {
  parseBookId(req.params.id);
  next();
};

export function createBooksRouter(service: BooksService): Router {
  const router = Router();

  router.get("/", (req, res) => {
    const query = parseBookListQuery(req.query);
    const result = service.list(query);

    res.setHeader("X-Total-Count", String(result.total));

    if (
      result.page !== undefined &&
      result.limit !== undefined &&
      result.totalPages !== undefined
    ) {
      res.setHeader("X-Page", String(result.page));
      res.setHeader("X-Limit", String(result.limit));
      res.setHeader("X-Total-Pages", String(result.totalPages));
    }

    res.json(result.items);
  });

  router.get("/:id", (req, res) => {
    const id = parseBookId(req.params.id);
    res.json(service.getById(id));
  });

  router.post("/", validateBody(bookInputSchema), async (req, res) => {
    const book = await service.create(req.body);
    res.status(201).location(`/api/v1/books/${book.id}`).json(book);
  });

  router.put("/:id", validateBookIdParam, validateBody(bookInputSchema), async (req, res) => {
    const id = parseBookId(req.params.id);
    const book = await service.replace(id, req.body);
    res.json(book);
  });

  router.patch("/:id", validateBookIdParam, validateBody(bookUpdateSchema), async (req, res) => {
    const id = parseBookId(req.params.id);
    const book = await service.update(id, req.body);
    res.json(book);
  });

  router.delete("/:id", async (req, res) => {
    const id = parseBookId(req.params.id);
    await service.remove(id);
    res.status(204).send();
  });

  return router;
}
