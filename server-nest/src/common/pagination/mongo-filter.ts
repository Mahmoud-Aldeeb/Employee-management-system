export type MongoFilter = Record<string, any>;

export function allOf(
  ...parts: Array<MongoFilter | null | undefined>
): MongoFilter {
  const present = parts.filter(
    (part): part is MongoFilter =>
      part !== null && part !== undefined && Object.keys(part).length > 0,
  );

  if (present.length === 0) return {};
  if (present.length === 1) return present[0];
  return { $and: present };
}
