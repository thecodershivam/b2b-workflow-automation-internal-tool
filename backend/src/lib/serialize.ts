// Helpers to serialize Prisma rows to JSON-safe objects (Date -> string)

type Serialized<T> = {
  [K in keyof T]: T[K] extends Date
    ? string
    : T[K] extends Date | null
    ? string | null
    : T[K] extends Date | undefined
    ? string | undefined
    : T[K] extends object | null | undefined
    ? Serialized<NonNullable<T[K]>> | (null extends T[K] ? null : never) | (undefined extends T[K] ? undefined : never)
    : T[K];
};

export function serialize<T>(value: T): Serialized<T> {
  if (value instanceof Date) return value.toISOString() as any;
  if (Array.isArray(value)) return value.map(serialize) as any;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = serialize(v as any);
    }
    return out as any;
  }
  return value as any;
}

export function arrayFromJson(s: string | null | undefined): string[] {
  if (!s) return [];
  try {
    const parsed = JSON.parse(s);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function arrayToJson(arr: string[] | undefined | null): string | null {
  if (!arr || arr.length === 0) return null;
  return JSON.stringify(arr);
}
