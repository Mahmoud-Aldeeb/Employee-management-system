import { Injectable } from '@nestjs/common';
import { hasPermission } from '../auth/admin-access.js';
import type { JwtPayload } from '../auth/strategies/jwt.strategy.js';
import { AdminPermission } from '../common/enums/admin-permission.enum.js';
import { Role } from '../common/enums/role.enum.js';
import { AdminDashboardService } from './admin-dashboard.service.js';
import { EmployeeDashboardService } from './employee-dashboard.service.js';

@Injectable()
export class DashboardService {
  constructor(
    private readonly admin: AdminDashboardService,
    private readonly employee: EmployeeDashboardService,
  ) {}

  getDashboard(user: JwtPayload) {
    return user.role === Role.ADMIN
      ? this.admin.getDashboard(
          hasPermission(user, AdminPermission.VIEW_SALARIES),
          user.email,
        )
      : this.employee.getDashboard(user.id);
  }
}
