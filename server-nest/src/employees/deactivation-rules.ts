import { EmploymentStatus } from '../common/enums/employment-status.enum.js';
import type { Employee } from './schemas/employee.schema.js';

/**
 * A deactivated employee keeps the user account, so the account is refused
 * while the employee record is deleted or no longer active.
 */
export function isDeactivated(
  employee: Pick<Employee, 'isDeleted' | 'employmentStatus'>,
): boolean {
  return (
    employee.isDeleted === true ||
    employee.employmentStatus !== EmploymentStatus.ACTIVE
  );
}
