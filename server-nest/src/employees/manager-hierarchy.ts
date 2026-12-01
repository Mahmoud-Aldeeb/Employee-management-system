export const MAX_MANAGER_LEVELS = 5;

export type ManagerLinks = ReadonlyMap<string, string | null>;

export interface ManagerRef {
  employeeId: string;
  userId: string;
  name: string;
  position: string;
}

export function managersAbove(links: ManagerLinks, employeeId: string) {
  const chain: string[] = [];
  const seen = new Set([employeeId]);
  let current = links.get(employeeId) ?? null;

  while (current !== null && !seen.has(current)) {
    chain.push(current);
    seen.add(current);
    current = links.get(current) ?? null;
  }

  return chain;
}

export function subtreeHeight(links: ManagerLinks, employeeId: string) {
  const reports = new Map<string, string[]>();
  for (const [id, managerId] of links) {
    if (managerId === null) continue;
    reports.set(managerId, [...(reports.get(managerId) ?? []), id]);
  }

  const seen = new Set([employeeId]);
  let level = reports.get(employeeId) ?? [];
  let height = 0;

  while (level.length > 0) {
    height += 1;
    const next: string[] = [];
    for (const id of level) {
      if (seen.has(id)) continue;
      seen.add(id);
      next.push(...(reports.get(id) ?? []));
    }
    level = next;
  }

  return height;
}

export function findHierarchyProblem(
  links: ManagerLinks,
  employeeId: string | null,
  managerId: string,
) {
  if (managerId === employeeId) {
    return 'An employee cannot be their own manager';
  }

  const above = managersAbove(links, managerId);
  if (employeeId !== null && above.includes(employeeId)) {
    return 'This would create a reporting loop';
  }

  const employeeLevel = above.length + 1;
  const below = employeeId === null ? 0 : subtreeHeight(links, employeeId);
  if (employeeLevel + below > MAX_MANAGER_LEVELS) {
    return `The reporting chain cannot be longer than ${MAX_MANAGER_LEVELS} levels`;
  }

  return null;
}
