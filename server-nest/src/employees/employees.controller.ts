import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../auth/decorators/permissions.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { PermissionsGuard } from '../auth/guards/permissions.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { AdminPermission } from '../common/enums/admin-permission.enum.js';
import { Role } from '../common/enums/role.enum.js';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe.js';
import { CreateEmployeeDto } from './dto/create-employee.dto.js';
import { ListEmployeesQueryDto } from './dto/list-employees-query.dto.js';
import { UpdateEmployeeDto } from './dto/update-employee.dto.js';
import { EmployeesService } from './employees.service.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import type { JwtPayload } from '../auth/strategies/jwt.strategy.js';

@ApiTags('Employees')
@ApiCookieAuth()
@Controller('employees')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Roles(Role.ADMIN)
export class EmployeesController {
  constructor(private readonly employees: EmployeesService) {}

  @Get()
  @ApiOperation({
    summary:
      'A page of employees, newest first; the salary fields are included only for admins allowed to view salaries (admin)',
  })
  findPage(
    @Query() query: ListEmployeesQueryDto,
    @CurrentUser() actor: JwtPayload,
  ): Promise<object> {
    return this.employees.findPage(query, actor);
  }

  @Get('directory')
  @ApiOperation({
    summary:
      'Every employee with just the fields a dropdown needs, without salaries (admin)',
  })
  directory(@CurrentUser() actor: JwtPayload) {
    return this.employees.directory(actor);
  }

  @Get(':id/salary')
  @RequirePermissions(AdminPermission.VIEW_SALARIES)
  @ApiOperation({
    summary:
      'The current salary of one employee (admin with the view salaries permission)',
  })
  salary(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() actor: JwtPayload,
  ) {
    return this.employees.salaryOf(id, actor);
  }

  @Post()
  @ApiOperation({
    summary:
      'Create an employee; without a password the employee receives an invitation email (admin)',
  })
  async create(
    @Body() dto: CreateEmployeeDto,
    @CurrentUser() actor: JwtPayload,
  ) {
    const { employee, invite } = await this.employees.create(dto, actor);
    return { success: true, employee, invite };
  }

  @Post(':id/invite')
  @HttpCode(200)
  @ApiOperation({
    summary:
      'Send the invitation again to an employee who has not set a password yet (admin)',
  })
  resendInvite(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() actor: JwtPayload,
  ) {
    return this.employees.resendInvite(id, actor);
  }

  @Put(':id')
  @ApiOperation({
    summary: 'Update an employee, their account or their salary (admin)',
  })
  update(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateEmployeeDto,
    @CurrentUser() actor: JwtPayload,
  ) {
    return this.employees.update(id, dto, actor);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Deactivate an employee (soft delete, admin)' })
  remove(
    @Param('id', ParseObjectIdPipe) id: string,
    @CurrentUser() actor: JwtPayload,
  ) {
    return this.employees.remove(id, actor);
  }
}
