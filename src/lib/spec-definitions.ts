export function effectiveSpecDefinitions<T extends { key: string; category_id: string | null }>(
  definitions: readonly T[],
  categoryIds: readonly string[],
): T[] {
  const ranks = new Map<string | null, number>(categoryIds.map((id, index) => [id, index]));
  ranks.set(null, categoryIds.length);

  const effective = new Map<string, { definition: T; rank: number }>();
  for (const definition of definitions) {
    const rank = ranks.get(definition.category_id);
    if (rank === undefined) continue;
    const previous = effective.get(definition.key);
    if (!previous || rank < previous.rank) {
      effective.set(definition.key, { definition, rank });
    }
  }

  return definitions.filter((definition) => effective.get(definition.key)?.definition === definition);
}

export function compatibleSpecs(
  specs: Record<string, unknown>,
  types: ReadonlyMap<string, string>,
): Record<string, unknown> {
  return Object.fromEntries(Object.entries(specs).filter(([key, value]) => {
    const type = types.get(key);
    switch (type) {
      case "text": return typeof value === "string";
      case "number": return typeof value === "number" && Number.isFinite(value);
      case "boolean": return typeof value === "boolean";
      case "text_array": return Array.isArray(value) && value.every((item) => typeof item === "string");
      case "number_array": return Array.isArray(value) && value.every((item) => typeof item === "number" && Number.isFinite(item));
      default: return false;
    }
  }));
}
