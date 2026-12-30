/** Convert between SQLite text storage and PostgreSQL column values. */
export function toPgValue(value: unknown, type: string): unknown {
  if (value === null || value === undefined) return null;
  if (type === "boolean") return value === 1 || value === true || value === "1";
  if (type === "jsonb" || type === "json") {
    return typeof value === "string" ? value : JSON.stringify(value);
  }
  return value;
}

export function fromPgValue(value: unknown, type?: string): unknown {
  if (value === null || value === undefined) return null;
  // pg parses JSONB scalars back to JS values. SQLite stores every *_json
  // column as JSON text, so a stored announcement string must be quoted
  // again; otherwise JSON.parse("hello") fails and settings fall back.
  if (type === "jsonb" || type === "json") return JSON.stringify(value);
  if (typeof value === "boolean") return value ? 1 : 0;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") return JSON.stringify(value);
  return value;
}
