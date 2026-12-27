/**
 * Group items by key while preserving their order.
 *
 * @typeParam Item - Type of the grouped items.
 * @param items - Items to group.
 * @param getKey - Function returning the group key of one item.
 * @returns Groups in the order in which their keys first occur.
 */
export function groupBy<Item>(items: Item[], getKey: (item: Item) => string): Map<string, Item[]> {
  const groups = new Map<string, Item[]>();
  for (const item of items) {
    const key = getKey(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return groups;
}
