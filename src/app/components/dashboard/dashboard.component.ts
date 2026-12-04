import { Component, OnInit } from '@angular/core';
import { AuthService } from '../../services/auth.service';
import { DashboardService, OwnerDashboardDto, EmployeeDashboardDto } from '../../services/dashboard.service';
import { SalaryService } from '../../services/salary.service';

@Component({
  selector: 'app-dashboard',
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.scss']
})
export class DashboardComponent implements OnInit {

  isLoading: boolean = false;
  errorMessage: string = '';
  today: Date = new Date();

  ownerData: OwnerDashboardDto | null = null;
  employeeData: EmployeeDashboardDto | null = null;
  isDownloadingSlip: boolean = false;

  constructor(
    public authService: AuthService,
    private dashboardService: DashboardService,
    private salaryService: SalaryService
  ) {}

  ngOnInit(): void {
    this.loadDashboard();
  }

  loadDashboard(): void {
    this.isLoading = true;
    this.errorMessage = '';

    if (this.authService.isOwner()) {
      this.dashboardService.getOwnerDashboard().subscribe({
        next: (data) => {
          this.ownerData = data;
          this.isLoading = false;
        },
        error: (err) => {
          this.errorMessage = err?.message || 'Failed to load dashboard overview.';
          this.isLoading = false;
        }
      });
    } else {
      this.dashboardService.getEmployeeDashboard().subscribe({
        next: (data) => {
          this.employeeData = data;
          this.isLoading = false;
        },
        error: (err) => {
          this.errorMessage = err?.message || 'Failed to load your dashboard.';
          this.isLoading = false;
        }
      });
    }
  }

  // Owner Attendance Percentage Helpers
  get ownerPresentTotal(): number {
    if (!this.ownerData) return 0;
    return this.ownerData.onTimeToday + this.ownerData.lateToday + this.ownerData.halfDayToday;
  }

  getPercent(count: number, total: number): number {
    if (!total || total <= 0) return 0;
    return Math.min(100, Math.round((count / total) * 100));
  }

  // Employee Monthly Progress Percentage
  get employeeAttendancePercent(): number {
    if (!this.employeeData || !this.employeeData.targetWorkingDays) return 0;
    return Math.min(100, Math.round((this.employeeData.presentDaysThisMonth / this.employeeData.targetWorkingDays) * 100));
  }

  // Employee: Open Latest A4 PDF Payslip directly from Dashboard
  openLatestPayslip(): void {
    if (!this.employeeData?.latestPayslipId) return;
    this.isDownloadingSlip = true;

    this.salaryService.downloadPayslipPdf(this.employeeData.latestPayslipId).subscribe({
      next: (blob: Blob) => {
        this.isDownloadingSlip = false;
        const url = window.URL.createObjectURL(blob);
        window.open(url, '_blank');
      },
      error: (err) => {
        this.isDownloadingSlip = false;
        this.errorMessage = err?.message || 'Failed to open payslip PDF.';
      }
    });
  }

  formatLeaveType(type: string): string {
    if (type === 'MONTHLY_OFF') return 'Monthly Off';
    if (type === 'CASUAL') return 'Casual';
    if (type === 'MEDICAL') return 'Medical';
    if (type === 'NO_PAY') return 'No-Pay';
    return type;
  }

  formatDesignation(val: string): string {
    return val ? val.replace(/_/g, ' ') : '';
  }
}