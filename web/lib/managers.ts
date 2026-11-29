import type { Employee } from "@/types";

export interface ManagerOption {
  id: string;
  label: string;
}

function idOf(employee: Employee) {
  return employee.id ?? employee._id;
}

function reportsOf(employees: readonly Employee[], rootId: string) {
  const directReports = new Map<string, string[]>();
  for (const employee of employees) {
    if (!employee.managerId) continue;
    directReports.set(employee.managerId, [
      ...(directReports.get(employee.managerId) ?? []),
      idOf(employee),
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
  employees: readonly Employee[],
  editing?: Employee,
): ManagerOption[] {
  const editingId = editing ? idOf(editing) : null;
  const excluded = editingId
    ? new Set([editingId, ...reportsOf(employees, editingId)])
    : new Set<string>();

  const options = employees
    .filter(
      (employee) =>
        !employee.isDeleted &&
        employee.employmentStatus === "ACTIVE" &&
        employee.user?.role === "EMPLOYEE" &&
        !excluded.has(idOf(employee)),
    )
    .map((employee) => ({
      id: idOf(employee),
      label: `${employee.firstName} ${employee.lastName} · ${employee.position}`,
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
