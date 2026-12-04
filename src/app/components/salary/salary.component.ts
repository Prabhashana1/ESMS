import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { AuthService } from '../../services/auth.service';
import {
  SalaryService,
  SalaryStructureDto,
  SalaryAdvanceDto,
  SalaryAdvanceSummaryDto,
  SalaryAdvanceRequestDto,
  OwnerSalaryAdvanceCreateDto,
  PayrollRecordDto,
  PayrollAllowanceUpdateDto
} from '../../services/salary.service';
import { UserService, UserDto } from '../../services/user.service';

@Component({
  selector: 'app-salary',
  templateUrl: './salary.component.html',
  styleUrls: ['./salary.component.scss']
})
export class SalaryComponent implements OnInit {

  activeTab: string = 'structures'; // 'structures' | 'advances' | 'payroll'
  isLoading: boolean = false;
  isSaving: boolean = false;
  successMessage: string = '';
  errorMessage: string = '';
  formError: string = '';

  // --- Salary Structures State ---
  users: UserDto[] = [];
  structures: SalaryStructureDto[] = [];
  myStructure: SalaryStructureDto | null = null;
  showSetupModal: boolean = false;
  selectedUser: UserDto | null = null;
  structureForm!: FormGroup;

  // --- Shared Month/Year Constants ---
  currentYear: number = new Date().getFullYear();
  currentMonth: number = new Date().getMonth() + 1;
  months = [
    { value: 1, name: 'January' },
    { value: 2, name: 'February' },
    { value: 3, name: 'March' },
    { value: 4, name: 'April' },
    { value: 5, name: 'May' },
    { value: 6, name: 'June' },
    { value: 7, name: 'July' },
    { value: 8, name: 'August' },
    { value: 9, name: 'September' },
    { value: 10, name: 'October' },
    { value: 11, name: 'November' },
    { value: 12, name: 'December' }
  ];

  // --- Salary Advances State ---
  allAdvances: SalaryAdvanceDto[] = [];
  advanceStatusFilter: 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED' = 'ALL';
  showOwnerAdvanceModal: boolean = false;
  ownerAdvanceForm!: FormGroup;
  ownerAdvanceError: string = '';
  ownerSelectedUserSummary: SalaryAdvanceSummaryDto | null = null;

  showReviewAdvanceModal: boolean = false;
  selectedAdvanceForReview: SalaryAdvanceDto | null = null;
  reviewAdvanceAction: 'APPROVED' | 'REJECTED' = 'APPROVED';
  reviewEmployeeSummary: SalaryAdvanceSummaryDto | null = null;
  isReviewingAdvance: boolean = false;

  myAdvances: SalaryAdvanceDto[] = [];
  myAdvanceSummary: SalaryAdvanceSummaryDto | null = null;
  showRequestAdvanceModal: boolean = false;
  requestAdvanceForm!: FormGroup;
  requestAdvanceError: string = '';

  // --- Monthly Payroll & Payslips State ---
  payrollYear: number = new Date().getFullYear();
  payrollMonth: number = new Date().getMonth() + 1;
  payrollStatusFilter: 'ALL' | 'DRAFT' | 'CONFIRMED' | 'PAID' = 'ALL';
  payrollRecords: PayrollRecordDto[] = [];
  isPayrollLoading: boolean = false;
  isGeneratingPayroll: boolean = false;

  // Employee Payslips Month-wise Filter (0 = All Months)
  myPayslipFilterYear: number = new Date().getFullYear();
  myPayslipFilterMonth: number = 0;
  myPayslips: PayrollRecordDto[] = [];

  // Edit Allowances Modal (Owner - DRAFT only)
  showAllowanceModal: boolean = false;
  selectedPayrollForEdit: PayrollRecordDto | null = null;
  allowanceForm!: FormGroup;
  allowanceError: string = '';

  // PDF Download Loading Indicator
  downloadingPayslipId: number | null = null;

  constructor(
    public authService: AuthService,
    private salaryService: SalaryService,
    private userService: UserService,
    private fb: FormBuilder
  ) {}

  ngOnInit(): void {
    this.initForms();

    if (this.authService.isOwner()) {
      this.loadOwnerData();
      this.loadAllAdvances();
      this.loadMonthlyPayroll();
    } else {
      this.loadEmployeeData();
      this.loadMyAdvancesData();
      this.loadMyPayslips();
    }
  }

  private getTodayDateString(): string {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  private initForms(): void {
    // 1. Salary Structure Form
    this.structureForm = this.fb.group({
      employmentType: ['PERMANENT', Validators.required],
      basicSalary: [0, [Validators.min(0)]],
      dailyRate: [0, [Validators.min(0)]],
      hourlyOvertimeRate: [0, [Validators.min(0)]],
      epfEtfEligible: [true],
      annualCasualLeaveQuota: [7, [Validators.required, Validators.min(0)]],
      annualMedicalLeaveQuota: [7, [Validators.required, Validators.min(0)]],
      bankName: [''],
      bankBranch: [''],
      accountNumber: ['']
    });

    // 2. Employee Request Advance Form
    this.requestAdvanceForm = this.fb.group({
      amount: [null, [Validators.required, Validators.min(1)]],
      deductionYear: [this.currentYear, [Validators.required, Validators.min(2020), Validators.max(2100)]],
      deductionMonth: [this.currentMonth, [Validators.required, Validators.min(1), Validators.max(12)]],
      reason: ['', [Validators.required, Validators.maxLength(255)]]
    });

    // 3. Owner Direct Cash Advance Form
    this.ownerAdvanceForm = this.fb.group({
      userId: ['', Validators.required],
      amount: [null, [Validators.required, Validators.min(1)]],
      advanceDate: [this.getTodayDateString(), Validators.required],
      deductionYear: [this.currentYear, [Validators.required, Validators.min(2020), Validators.max(2100)]],
      deductionMonth: [this.currentMonth, [Validators.required, Validators.min(1), Validators.max(12)]],
      reason: ['', [Validators.required, Validators.maxLength(255)]]
    });

    // 4. Owner Edit Payroll Allowances Form
    this.allowanceForm = this.fb.group({
      repairAllowance: [0, [Validators.required, Validators.min(0)]],
      otherAllowances: [0, [Validators.required, Validators.min(0)]]
    });
  }

  // =========================================================
  // TAB 1: SALARY STRUCTURES METHODS
  // =========================================================

  loadOwnerData(): void {
    this.isLoading = true;

    this.userService.getAllUsers().subscribe({
      next: (userList) => {
        this.users = userList.filter(u => u.isActive);
        this.salaryService.getAllSalaryStructures().subscribe({
          next: (structureList) => {
            this.structures = structureList;
            this.isLoading = false;
          },
          error: () => {
            this.isLoading = false;
          }
        });
      },
      error: () => {
        this.isLoading = false;
      }
    });
  }

  loadEmployeeData(): void {
    this.isLoading = true;
    this.salaryService.getMySalaryStructure().subscribe({
      next: (data) => {
        this.myStructure = data;
        this.isLoading = false;
      },
      error: () => {
        this.isLoading = false;
      }
    });
  }

  getStructureForUser(userId: number): SalaryStructureDto | null {
    for (let s of this.structures) {
      if (s.userId === userId) {
        return s;
      }
    }
    return null;
  }

  openSetupModal(user: UserDto): void {
    this.selectedUser = user;
    this.formError = '';
    const existing = this.getStructureForUser(user.id);

    if (existing) {
      this.structureForm.patchValue({
        employmentType: existing.employmentType,
        basicSalary: existing.basicSalary,
        dailyRate: existing.dailyRate,
        hourlyOvertimeRate: existing.hourlyOvertimeRate,
        epfEtfEligible: existing.epfEtfEligible,
        annualCasualLeaveQuota: existing.annualCasualLeaveQuota,
        annualMedicalLeaveQuota: existing.annualMedicalLeaveQuota,
        bankName: existing.bankName || '',
        bankBranch: existing.bankBranch || '',
        accountNumber: existing.accountNumber || ''
      });
    } else {
      this.structureForm.reset({
        employmentType: 'PERMANENT',
        basicSalary: 0,
        dailyRate: 0,
        hourlyOvertimeRate: 0,
        epfEtfEligible: true,
        annualCasualLeaveQuota: 7,
        annualMedicalLeaveQuota: 7,
        bankName: '',
        bankBranch: '',
        accountNumber: ''
      });
    }

    this.showSetupModal = true;
  }

  closeSetupModal(): void {
    this.showSetupModal = false;
    this.selectedUser = null;
    this.formError = '';
  }

  onEmploymentTypeChange(): void {
    const type = this.structureForm.get('employmentType')?.value;
    this.formError = '';
    if (type === 'PERMANENT') {
      this.structureForm.patchValue({ dailyRate: 0, epfEtfEligible: true });
    } else {
      this.structureForm.patchValue({ basicSalary: 0, epfEtfEligible: false });
    }
  }

  saveStructure(): void {
    if (!this.selectedUser || this.structureForm.invalid) return;

    const val = this.structureForm.value;

    if (val.employmentType === 'PERMANENT' && (!val.basicSalary || val.basicSalary <= 0)) {
      this.formError = 'Basic Salary must be greater than 0 for Permanent employees.';
      return;
    }
    if (val.employmentType === 'DAILY_WAGE' && (!val.dailyRate || val.dailyRate <= 0)) {
      this.formError = 'Daily Rate must be greater than 0 for Daily Wage employees.';
      return;
    }

    this.formError = '';
    this.isSaving = true;
    const empName = this.selectedUser.fullName;

    this.salaryService.saveOrUpdateSalaryStructure(this.selectedUser.id, val).subscribe({
      next: () => {
        this.isSaving = false;
        this.closeSetupModal();
        this.showSuccess(`Salary structure saved for ${empName}!`);
        this.loadOwnerData();
      },
      error: (err) => {
        this.formError = err?.message || 'Failed to save salary structure.';
        this.isSaving = false;
      }
    });
  }

  // =========================================================
  // TAB 2: SALARY ADVANCES METHODS
  // =========================================================

  loadAllAdvances(): void {
    this.salaryService.getAllAdvances().subscribe({
      next: (data) => {
        this.allAdvances = data;
      },
      error: (err) => {
        this.errorMessage = err?.message || 'Failed to load salary advances.';
      }
    });
  }

  loadMyAdvancesData(): void {
    this.salaryService.getMyAdvanceSummary(this.currentYear, this.currentMonth).subscribe({
      next: (summary) => {
        this.myAdvanceSummary = summary;
      },
      error: () => {
        this.myAdvanceSummary = null;
      }
    });

    this.salaryService.getMyAdvances().subscribe({
      next: (data) => {
        this.myAdvances = data;
      },
      error: (err) => {
        this.errorMessage = err?.message || 'Failed to load your salary advances.';
      }
    });
  }

  get filteredAdvances(): SalaryAdvanceDto[] {
    if (this.advanceStatusFilter === 'ALL') {
      return this.allAdvances;
    }
    return this.allAdvances.filter(a => a.status === this.advanceStatusFilter);
  }

  get pendingAdvancesCount(): number {
    return this.allAdvances.filter(a => a.status === 'PENDING').length;
  }

  get pendingAdvancesAmount(): number {
    return this.allAdvances
      .filter(a => a.status === 'PENDING')
      .reduce((sum, a) => sum + Number(a.amount || 0), 0);
  }

  get approvedThisMonthAmount(): number {
    return this.allAdvances
      .filter(a => a.status === 'APPROVED' && a.deductionYear === this.currentYear && a.deductionMonth === this.currentMonth)
      .reduce((sum, a) => sum + Number(a.amount || 0), 0);
  }

  openRequestAdvanceModal(): void {
    this.errorMessage = '';
    this.requestAdvanceError = '';
    this.requestAdvanceForm.reset({
      amount: null,
      deductionYear: this.currentYear,
      deductionMonth: this.currentMonth,
      reason: ''
    });
    this.showRequestAdvanceModal = true;
    this.refreshMyModalSummary();
  }

  closeRequestAdvanceModal(): void {
    this.showRequestAdvanceModal = false;
    this.requestAdvanceError = '';
  }

  refreshMyModalSummary(): void {
    const year = Number(this.requestAdvanceForm.get('deductionYear')?.value) || this.currentYear;
    const month = Number(this.requestAdvanceForm.get('deductionMonth')?.value) || this.currentMonth;
    if (month >= 1 && month <= 12 && year >= 2020) {
      this.salaryService.getMyAdvanceSummary(year, month).subscribe({
        next: (summary) => {
          this.myAdvanceSummary = summary;
        }
      });
    }
  }

  submitEmployeeAdvanceRequest(): void {
    if (this.requestAdvanceForm.invalid) return;

    this.requestAdvanceError = '';
    this.isSaving = true;

    const val = this.requestAdvanceForm.value;
    const payload: SalaryAdvanceRequestDto = {
      amount: Number(val.amount),
      deductionYear: Number(val.deductionYear),
      deductionMonth: Number(val.deductionMonth),
      reason: val.reason.trim()
    };

    this.salaryService.requestAdvance(payload).subscribe({
      next: () => {
        this.isSaving = false;
        this.closeRequestAdvanceModal();
        this.showSuccess('Salary advance request submitted successfully!');
        this.loadMyAdvancesData();
      },
      error: (err) => {
        this.requestAdvanceError = err?.message || 'Failed to submit salary advance request.';
        this.isSaving = false;
      }
    });
  }

  cancelMyAdvance(advance: SalaryAdvanceDto): void {
    if (!confirm(`Cancel your pending advance request of LKR ${advance.amount}?`)) {
      return;
    }

    this.salaryService.cancelMyAdvance(advance.id).subscribe({
      next: () => {
        this.showSuccess('Salary advance request cancelled.');
        this.loadMyAdvancesData();
      },
      error: (err) => {
        this.errorMessage = err?.message || 'Failed to cancel advance request.';
      }
    });
  }

  openOwnerAdvanceModal(): void {
    this.errorMessage = '';
    this.ownerAdvanceError = '';
    this.ownerSelectedUserSummary = null;

    const defaultUserId = this.users.length > 0 ? this.users[0].id : '';
    this.ownerAdvanceForm.reset({
      userId: defaultUserId,
      amount: null,
      advanceDate: this.getTodayDateString(),
      deductionYear: this.currentYear,
      deductionMonth: this.currentMonth,
      reason: ''
    });

    this.showOwnerAdvanceModal = true;
    this.loadOwnerSelectedUserSummary();
  }

  closeOwnerAdvanceModal(): void {
    this.showOwnerAdvanceModal = false;
    this.ownerAdvanceError = '';
    this.ownerSelectedUserSummary = null;
  }

  loadOwnerSelectedUserSummary(): void {
    const userId = Number(this.ownerAdvanceForm.get('userId')?.value);
    const year = Number(this.ownerAdvanceForm.get('deductionYear')?.value) || this.currentYear;
    const month = Number(this.ownerAdvanceForm.get('deductionMonth')?.value) || this.currentMonth;

    if (!userId || month < 1 || month > 12) {
      this.ownerSelectedUserSummary = null;
      return;
    }

    this.salaryService.getUserAdvanceSummary(userId, year, month).subscribe({
      next: (summary) => {
        this.ownerSelectedUserSummary = summary;
      },
      error: () => {
        this.ownerSelectedUserSummary = null;
      }
    });
  }

  submitOwnerAdvance(): void {
    if (this.ownerAdvanceForm.invalid) return;

    this.ownerAdvanceError = '';
    this.isSaving = true;

    const val = this.ownerAdvanceForm.value;
    const payload: OwnerSalaryAdvanceCreateDto = {
      userId: Number(val.userId),
      amount: Number(val.amount),
      advanceDate: val.advanceDate,
      deductionYear: Number(val.deductionYear),
      deductionMonth: Number(val.deductionMonth),
      reason: val.reason.trim()
    };

    this.salaryService.createAdvanceByOwner(payload).subscribe({
      next: () => {
        this.isSaving = false;
        this.closeOwnerAdvanceModal();
        this.showSuccess('Cash advance recorded & approved successfully!');
        this.loadAllAdvances();
      },
      error: (err) => {
        this.ownerAdvanceError = err?.message || 'Failed to record salary advance.';
        this.isSaving = false;
      }
    });
  }

  openReviewAdvanceModal(advance: SalaryAdvanceDto, action: 'APPROVED' | 'REJECTED'): void {
    this.errorMessage = '';
    this.selectedAdvanceForReview = advance;
    this.reviewAdvanceAction = action;
    this.reviewEmployeeSummary = null;
    this.showReviewAdvanceModal = true;

    this.salaryService.getUserAdvanceSummary(advance.userId, advance.deductionYear, advance.deductionMonth).subscribe({
      next: (summary) => {
        this.reviewEmployeeSummary = summary;
      }
    });
  }

  closeReviewAdvanceModal(): void {
    this.showReviewAdvanceModal = false;
    this.selectedAdvanceForReview = null;
    this.reviewEmployeeSummary = null;
  }

  confirmAdvanceReview(): void {
    if (!this.selectedAdvanceForReview) return;

    this.isReviewingAdvance = true;
    this.salaryService.reviewAdvance(this.selectedAdvanceForReview.id, this.reviewAdvanceAction).subscribe({
      next: () => {
        this.isReviewingAdvance = false;
        const label = this.reviewAdvanceAction === 'APPROVED' ? 'approved' : 'rejected';
        this.closeReviewAdvanceModal();
        this.showSuccess(`Salary advance ${label} successfully!`);
        this.loadAllAdvances();
      },
      error: (err) => {
        this.errorMessage = err?.message || 'Failed to review salary advance.';
        this.isReviewingAdvance = false;
        this.closeReviewAdvanceModal();
      }
    });
  }

  // =========================================================
  // TAB 3: MONTHLY PAYROLL & JASPER PDF PAYSLIPS METHODS
  // =========================================================

  loadMonthlyPayroll(): void {
    this.isPayrollLoading = true;
    this.salaryService.getMonthlyPayroll(this.payrollYear, this.payrollMonth, this.payrollStatusFilter).subscribe({
      next: (data) => {
        this.payrollRecords = data;
        this.isPayrollLoading = false;
      },
      error: (err) => {
        this.errorMessage = err?.message || 'Failed to load monthly payroll.';
        this.isPayrollLoading = false;
      }
    });
  }

  generatePayrollForSelectedMonth(): void {
    this.errorMessage = '';
    this.isGeneratingPayroll = true;

    this.salaryService.generateMonthlyPayroll(this.payrollYear, this.payrollMonth).subscribe({
      next: (data) => {
        this.isGeneratingPayroll = false;
        this.payrollStatusFilter = 'ALL';
        this.payrollRecords = data;
        this.showSuccess(`Payroll generated/refreshed for ${this.getMonthName(this.payrollMonth)} ${this.payrollYear}!`);
      },
      error: (err) => {
        this.errorMessage = err?.message || 'Failed to generate monthly payroll.';
        this.isGeneratingPayroll = false;
      }
    });
  }

  confirmAllDraftsForMonth(): void {
    if (!confirm(`Confirm all DRAFT payroll records for ${this.getMonthName(this.payrollMonth)} ${this.payrollYear}? Once confirmed, allowances cannot be edited and payslips become visible to employees.`)) {
      return;
    }

    this.salaryService.confirmAllDraftPayrolls(this.payrollYear, this.payrollMonth).subscribe({
      next: (data) => {
        this.payrollRecords = data;
        this.showSuccess('All draft payroll records confirmed!');
      },
      error: (err) => {
        this.errorMessage = err?.message || 'Failed to confirm drafts.';
      }
    });
  }

  changePayrollStatus(record: PayrollRecordDto, newStatus: 'CONFIRMED' | 'PAID'): void {
    const label = newStatus === 'CONFIRMED' ? 'Confirm' : 'Mark as Paid';
    if (!confirm(`${label} payroll for ${record.fullName} (Net: LKR ${record.netSalary})?`)) {
      return;
    }

    this.salaryService.updatePayrollStatus(record.id, newStatus).subscribe({
      next: () => {
        this.showSuccess(`Payroll for ${record.fullName} updated to ${newStatus}!`);
        this.loadMonthlyPayroll();
      },
      error: (err) => {
        this.errorMessage = err?.message || 'Failed to update payroll status.';
      }
    });
  }

  openAllowanceModal(record: PayrollRecordDto): void {
    this.selectedPayrollForEdit = record;
    this.allowanceError = '';
    this.allowanceForm.reset({
      repairAllowance: record.repairAllowance || 0,
      otherAllowances: record.otherAllowances || 0
    });
    this.showAllowanceModal = true;
  }

  closeAllowanceModal(): void {
    this.showAllowanceModal = false;
    this.selectedPayrollForEdit = null;
    this.allowanceError = '';
  }

  saveAllowances(): void {
    if (!this.selectedPayrollForEdit || this.allowanceForm.invalid) return;

    this.allowanceError = '';
    this.isSaving = true;

    const payload: PayrollAllowanceUpdateDto = {
      repairAllowance: Number(this.allowanceForm.value.repairAllowance || 0),
      otherAllowances: Number(this.allowanceForm.value.otherAllowances || 0)
    };

    const empName = this.selectedPayrollForEdit.fullName;
    this.salaryService.updatePayrollAllowances(this.selectedPayrollForEdit.id, payload).subscribe({
      next: () => {
        this.isSaving = false;
        this.closeAllowanceModal();
        this.showSuccess(`Allowances updated for ${empName}!`);
        this.loadMonthlyPayroll();
      },
      error: (err) => {
        this.allowanceError = err?.message || 'Failed to update allowances.';
        this.isSaving = false;
      }
    });
  }

  // Payroll Summary Totals (Owner)
  get totalPayrollGross(): number {
    return this.payrollRecords.reduce((sum, r) => sum + Number(r.grossSalary || 0), 0);
  }

  get totalPayrollNet(): number {
    return this.payrollRecords.reduce((sum, r) => sum + Number(r.netSalary || 0), 0);
  }

  get totalCompanyStatutory(): number {
    return this.payrollRecords.reduce((sum, r) => sum + Number(r.epfEmployer12 || 0) + Number(r.etfEmployer3 || 0), 0);
  }

  get draftPayrollCount(): number {
    return this.payrollRecords.filter(r => r.status === 'DRAFT').length;
  }

  // Employee: Load My Released Payslips (Month-wise filterable)
  loadMyPayslips(): void {
    this.isPayrollLoading = true;
    this.salaryService.getMyPayslips(this.myPayslipFilterYear, this.myPayslipFilterMonth).subscribe({
      next: (data) => {
        this.myPayslips = data;
        this.isPayrollLoading = false;
      },
      error: (err) => {
        this.errorMessage = err?.message || 'Failed to load your payslips.';
        this.isPayrollLoading = false;
      }
    });
  }

  // JasperReports A4 PDF View / Download (Secure with JWT Blob)
  openPayslipPdf(record: PayrollRecordDto, download: boolean): void {
    this.errorMessage = '';
    this.downloadingPayslipId = record.id;

    this.salaryService.downloadPayslipPdf(record.id).subscribe({
      next: (blob: Blob) => {
        this.downloadingPayslipId = null;
        const fileURL = window.URL.createObjectURL(blob);

        if (download) {
          const link = document.createElement('a');
          link.href = fileURL;
          const m = String(record.payrollMonth).padStart(2, '0');
          link.download = `Payslip_${record.username}_${record.payrollYear}_${m}.pdf`;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          setTimeout(() => window.URL.revokeObjectURL(fileURL), 5000);
        } else {
          window.open(fileURL, '_blank');
        }
      },
      error: (err) => {
        this.downloadingPayslipId = null;
        this.errorMessage = err?.message || 'Failed to generate A4 PDF payslip.';
      }
    });
  }

  // --- Helpers ---

  getMonthName(monthNum: number): string {
    const found = this.months.find(m => m.value === Number(monthNum));
    return found ? found.name.substring(0, 3) : String(monthNum);
  }

  getFullMonthName(monthNum: number): string {
    const found = this.months.find(m => m.value === Number(monthNum));
    return found ? found.name : String(monthNum);
  }

  private showSuccess(message: string): void {
    this.successMessage = message;
    setTimeout(() => {
      this.successMessage = '';
    }, 4500);
  }
}