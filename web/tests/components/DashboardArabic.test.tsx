import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import DashboardView from '@/components/dashboard/DashboardView';
import { server } from '../msw/server';
import { renderWithClient } from '../utils/render';

const trend = Array.from({ length: 7 }, (_, index) => ({
  date: `2026-11-${String(10 + index).padStart(2, '0')}`,
  checkedIn: 8 + index,
  late: index % 2,
}));

const adminData = {
  role: 'ADMIN',
  totalEmployees: 12,
  totalDepartments: 4,
  newHiresThisMonth: 2,
  todayAttendance: 7,
  absentToday: 2,
  lateToday: 1,
  attendanceRate: 58,
  pendingLeaves: 3,
  monthlyPayroll: 61250,
  attendanceTrend: trend,
  departments: [
    { department: 'Engineering', count: 4 },
    { department: 'Design', count: 2 },
  ],
  pendingRequests: [
    {
      id: 'l1',
      type: 'ANNUAL',
      startDate: '2026-12-01T00:00:00.000Z',
      endDate: '2026-12-03T00:00:00.000Z',
      reason: 'Family trip',
      days: 3,
      employeeName: 'Salma Farouk',
      department: 'Design',
      awaiting: 'Khaled Mansour',
    },
  ],
  whosOut: [
    {
      id: 'o1',
      employeeName: 'Tamer Wahba',
      type: 'CASUAL',
      startDate: '2026-11-19T00:00:00.000Z',
      endDate: '2026-11-19T00:00:00.000Z',
    },
  ],
};

function renderDashboard(locale?: 'ar' | 'en') {
  server.use(http.get('/api/dashboard', () => HttpResponse.json(adminData)));
  return renderWithClient(<DashboardView />, locale);
}

describe('the dashboard in Arabic', () => {
  it('writes the whole admin screen in Arabic', async () => {
    renderDashboard('ar');

    expect(await screen.findByRole('heading', { name: 'الرئيسية' })).toBeVisible();
    expect(screen.getByText('أهلًا بعودتك. هذه نظرة عامة على الشركة.')).toBeVisible();
    expect(screen.getByText('إجمالي الموظفين')).toBeVisible();
    expect(screen.getByText('حضور اليوم')).toBeVisible();
    expect(screen.getByText('إجازات بانتظار الموافقة')).toBeVisible();
    expect(screen.getByText('مرتب الشهر')).toBeVisible();
    expect(screen.getByText('2 انضم هذا الشهر')).toBeVisible();
    expect(screen.getByText('نسبة الحضور 58%، و2 غائب')).toBeVisible();

    expect(screen.getByRole('heading', { name: 'طلبات بانتظار الموافقة' })).toBeVisible();
    expect(screen.getByText('بانتظار Khaled Mansour')).toBeVisible();
    expect(screen.getByText('عرض الكل')).toBeVisible();

    expect(screen.getByRole('heading', { name: 'من في إجازة اليوم' })).toBeVisible();
    expect(screen.getByText('1 في إجازة معتمدة')).toBeVisible();

    expect(screen.getByRole('heading', { name: 'الحضور في آخر 7 أيام' })).toBeVisible();
    expect(screen.getByText('المتأخرون اليوم: 1')).toBeVisible();
    expect(screen.getByText('في الموعد')).toBeVisible();
    expect(screen.getByText('متأخر')).toBeVisible();

    expect(screen.getByRole('heading', { name: 'العدد حسب القسم' })).toBeVisible();
    expect(screen.getByText('الأقسام المستخدمة: 4')).toBeVisible();
  });

  it('keeps Latin digits on the Arabic screen', async () => {
    renderDashboard('ar');

    await screen.findByRole('heading', { name: 'الرئيسية' });
    const shown = document.body.textContent ?? '';
    expect(shown).not.toMatch(/[\u0660-\u0669\u06F0-\u06F9]/);
    expect(shown).toContain('58');
    expect(shown).toContain('12');
  });

  it('leaves the English screen exactly as it was', async () => {
    renderDashboard();

    expect(await screen.findByRole('heading', { name: 'Dashboard' })).toBeVisible();
    expect(
      screen.getByText("Welcome back, Admin - here's your overview"),
    ).toBeVisible();
    expect(screen.getByText('Total Employees')).toBeVisible();
    expect(screen.getByText("Today's Attendance")).toBeVisible();
    expect(screen.getByText('58% attendance rate, 2 absent')).toBeVisible();
    expect(screen.getByText('2 joined this month')).toBeVisible();
    expect(screen.getByRole('heading', { name: "Who's out today" })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Attendance, last 7 days' })).toBeVisible();
    expect(screen.getByText('Waiting for Khaled Mansour')).toBeVisible();
  });
});
