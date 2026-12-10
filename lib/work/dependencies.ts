/**
 * Returns true if adding edge taskId -> dependsOnTaskId would create a cycle.
 * existing: map of taskId -> list of dependsOnTaskIds.
 */
export function wouldCreateCycle(
  existing: Map<string, string[]>,
  taskId: string,
  dependsOnTaskId: string,
): boolean {
  if (taskId === dependsOnTaskId) return true;
  const visited = new Set<string>();
  const stack = [dependsOnTaskId];
  while (stack.length) {
    const cur = stack.pop()!;
    if (cur === taskId) return true;
    if (visited.has(cur)) continue;
    visited.add(cur);
    for (const next of existing.get(cur) ?? []) stack.push(next);
  }
  return false;
}
