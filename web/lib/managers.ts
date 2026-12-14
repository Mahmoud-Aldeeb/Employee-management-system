import type { DirectoryEntry, Employee } from "@/types";

export interface ManagerOption {
  id: string;
  label: string;
}

type EditedEmployee = Pick<Employee, "id" | "_id" | "managerId" | "managerName">;

function reportsOf(entries: readonly DirectoryEntry[], rootId: string) {
  const directReports = new Map<string, string[]>();
  for (const entry of entries) {
    if (!entry.managerId) continue;
    directReports.set(entry.managerId, [
      ...(directReports.get(entry.managerId) ?? []),
      entry.id,
    ]);
  }

  const found = new Set<string>();
  let pending = directReports.get(rootId) ?? [];
  while (pending.length > 0) {
    const next: string[] = [];
    for (const id of pending) {
      if (found.has(id)) continue;
      found.add(id);
      next.push(...(directReports.get(id) ?? []));
    }
    pending = next;
  }

  return found;
}

export function buildManagerOptions(
  entries: readonly DirectoryEntry[],
  editing?: EditedEmployee,
): ManagerOption[] {
  const editingId = editing ? (editing.id ?? editing._id) : null;
  const excluded = editingId
    ? new Set([editingId, ...reportsOf(entries, editingId)])
    : new Set<string>();

  const options = entries
    .filter(
      (entry) =>
        !entry.isDeleted &&
        entry.employmentStatus === "ACTIVE" &&
        entry.role === "EMPLOYEE" &&
        !excluded.has(entry.id),
    )
    .map((entry) => ({
      id: entry.id,
      label: `${entry.firstName} ${entry.lastName} · ${entry.position}`,
    }))
    .sort((a, b) => a.label.localeCompare(b.label));

  const currentId = editing?.managerId;
  if (editing && currentId && !options.some((option) => option.id === currentId)) {
    options.unshift({
      id: currentId,
      label: editing.managerName ?? "Current manager",
    });
  }

  return options;
}
