import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { LeaveRequestDto } from './leave.service';
import { SalaryAdvanceDto } from './salary.service';

export interface OwnerDashboardDto {
  totalUsers: number;
  activeEmployees: number;
  unconfiguredSalaryCount: number;

  onTimeToday: number;
  lateToday: number;
  halfDayToday: number;
  onLeaveToday: number;
  absentOrNotMarkedToday: number;

  pendingLeaveCount: number;
  pendingAdvanceCount: number;
  pendingAdvanceAmount: number;

  currentYear: number;
  currentMonth: number;
  currentMonthName: string;
  payrollRecordsCount: number;
  draftPayrollCount: number;
  confirmedPayrollCount: number;
  paidPayrollCount: number;
  totalGrossPayroll: number;
  totalNetPayroll: number;
  totalCompanyStatutory: number;
  totalApprovedAdvancesMonth: number;

  recentLeaveRequests: LeaveRequestDto[];
  recentSalaryAdvances: SalaryAdvanceDto[];
}

export interface EmployeeDashboardDto {
  fullName: string;
  username: string;
  designation: string;
  employmentType: string;
  salaryStructureConfigured: boolean;

  todayStatus: string;
  todayCheckIn: string | null;
  todayCheckOut: string | null;
  todayWorkingHours: number;

  currentYear: number;
  currentMonth: number;
  currentMonthName: string;
  targetWorkingDays: number;
  presentDaysThisMonth: number;
  overtimeHoursThisMonth: number;

  monthlyFreeOffDays: number;
  remainingMonthlyOffDays: number;
  annualCasualQuota: number;
  remainingCasualDays: number;
  annualMedicalQuota: number;
  remainingMedicalDays: number;

  approvedAdvancesThisMonth: number;
  remainingAdvanceLimit: number;
  currentMonthPayrollLocked: boolean;

  latestPayslipId: number | null;
  latestPayslipPeriod: string | null;
  latestNetSalary: number | null;
  latestPayslipStatus: string | null;

  myRecentLeaves: LeaveRequestDto[];
  myRecentAdvances: SalaryAdvanceDto[];
}

@Injectable({
  providedIn: 'root'
})
export class DashboardService {

  private readonly apiUrl = 'http://localhost:8080/api/v1/dashboard';

  constructor(private http: HttpClient) { }

  getOwnerDashboard(): Observable<OwnerDashboardDto> {
    return this.http.get<OwnerDashboardDto>(`${this.apiUrl}/owner`);
  }

  getEmployeeDashboard(): Observable<EmployeeDashboardDto> {
    return this.http.get<EmployeeDashboardDto>(`${this.apiUrl}/employee`);
  }
}