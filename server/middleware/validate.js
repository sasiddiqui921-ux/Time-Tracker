import { z } from "zod";
import mongoose from "mongoose";

/** Parse req.body / req.query with zod schemas; replaces them with the parsed values. */
export function validate({ body, query } = {}) {
  return (req, _res, next) => {
    if (body) req.body = body.parse(req.body ?? {});
    if (query) req.validatedQuery = query.parse(req.query ?? {});
    next();
  };
}

export const objectId = z.string().refine((v) => mongoose.isValidObjectId(v), "Invalid id");
export const nullableId = objectId.nullable().optional();
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
export const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a #RRGGBB color");
