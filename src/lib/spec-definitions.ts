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
