import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import type { JwtPayload } from '../auth/strategies/jwt.strategy.js';
import { EmployeesService } from '../employees/employees.service.js';
import { SalariesService } from '../salaries/salaries.service.js';
import { UpdateProfileDto } from './dto/update-profile.dto.js';

@ApiTags('Profile')
@ApiCookieAuth()
@Controller('profile')
@UseGuards(JwtAuthGuard)
export class ProfileController {
  constructor(
    private readonly employees: EmployeesService,
    private readonly salaries: SalariesService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Current user profile' })
  async getProfile(@CurrentUser() user: JwtPayload) {
    const employee = await this.employees.findByUserId(user.id);
    if (!employee) {
      return { firstName: 'Admin', lastName: '', email: user.email };
    }
    return {
      ...employee.toObject(),
      // The employee reads their own number, so a record that predates the
      // numbering gets one the first time they open the page.
      staffNumber: await this.employees.ensureStaffNumber(String(employee._id)),
    };
  }

  @Post()
  @ApiOperation({ summary: 'Update the bio of the current employee' })
  updateProfile(
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.employees.updateBio(user.id, dto.bio ?? '');
  }

  @Get('salary')
  @ApiOperation({ summary: 'Current salary of the signed-in employee' })
  async getSalary(@CurrentUser() user: JwtPayload) {
    const employee = await this.employees.findByUserId(user.id);
    if (!employee) throw new NotFoundException('Employee not found');
    return this.salaries.getForEmployee(employee._id);
  }
}
