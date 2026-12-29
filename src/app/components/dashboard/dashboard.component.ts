import { Component, OnInit } from '@angular/core';
import { AuthService } from '../../services/auth.service';
import {
  DashboardService,
  OwnerDashboardDto,
  EmployeeDashboardDto,
  OvertimeFatigueAlertDto,
  AiWellbeingAdviceDto
} from '../../services/dashboard.service';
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

  // UC-14: AI Overtime Pattern Detector & Well-being Alerts (Owner Only)
  overtimeAlerts: OvertimeFatigueAlertDto[] = [];
  showAllStaffFatigue: boolean = false;
  aiAdvice: AiWellbeingAdviceDto | null = null;
  isGeneratingAdvice: boolean = false;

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

      this.dashboardService.getOvertimePatterns(false).subscribe({
        next: (alerts) => {
          this.overtimeAlerts = alerts;
        },
        error: () => {
          this.overtimeAlerts = [];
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

  // Generate AI Well-being & Fair Shift Distribution Plan
  onGenerateAiAdvice(): void {
    this.isGeneratingAdvice = true;
    this.dashboardService.generateAiWellbeingAdvice().subscribe({
      next: (res) => {
        this.aiAdvice = res;
        this.isGeneratingAdvice = false;
      },
      error: () => {
        this.isGeneratingAdvice = false;
      }
    });
  }

  get highRiskCount(): number {
    return this.overtimeAlerts.filter(a => a.riskLevel === 'HIGH').length;
  }

  get mediumRiskCount(): number {
    return this.overtimeAlerts.filter(a => a.riskLevel === 'MEDIUM').length;
  }

  get healthyStaffCount(): number {
    return this.overtimeAlerts.filter(a => a.riskLevel === 'LOW').length;
  }

  get teamAverageOt(): number {
    return this.overtimeAlerts.length > 0 ? this.overtimeAlerts[0].teamAverageOvertime : 0;
  }

  get displayedOvertimeAlerts(): OvertimeFatigueAlertDto[] {
    return this.showAllStaffFatigue
      ? this.overtimeAlerts
      : this.overtimeAlerts.filter(a => a.riskLevel !== 'LOW');
  }

  get ownerPresentTotal(): number {
    if (!this.ownerData) return 0;
    return this.ownerData.onTimeToday + this.ownerData.lateToday + this.ownerData.halfDayToday;
  }

  getPercent(count: number, total: number): number {
    if (!total || total <= 0) return 0;
    return Math.min(100, Math.round((count / total) * 100));
  }

  get employeeAttendancePercent(): number {
    if (!this.employeeData || !this.employeeData.targetWorkingDays) return 0;
    return Math.min(100, Math.round((this.employeeData.presentDaysThisMonth / this.employeeData.targetWorkingDays) * 100));
  }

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