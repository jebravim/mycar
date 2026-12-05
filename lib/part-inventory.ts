export type PartFilter = "all" | "owned" | "wanted";
export type PartInventory = Record<PartFilter, { count: number; cents: number }>;

export function summarizeParts(parts: readonly { owned?: boolean; price: number }[]): PartInventory {
  const owned = { count: 0, cents: 0 };
  const wanted = { count: 0, cents: 0 };

  for (const part of parts) {
    const group = part.owned ? owned : wanted;
    group.count++;
    group.cents += Math.round((Number(part.price) || 0) * 100);
  }

  return {
    all: { count: owned.count + wanted.count, cents: owned.cents + wanted.cents },
    owned,
    wanted,
  };
}
