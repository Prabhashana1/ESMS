import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { AuthService } from '../../services/auth.service';
import {
  LeaveService,
  LeaveRequestDto,
  LeaveBalanceDto,
  LeaveRequestCreateDto,
  LeaveReviewDto
} from '../../services/leave.service';

@Component({
  selector: 'app-leave',
  templateUrl: './leave.component.html',
  styleUrls: ['./leave.component.scss']
})
export class LeaveComponent implements OnInit {

  activeTab: 'manage' | 'my' = 'my';

  isLoading: boolean = false;
  isSubmitting: boolean = false;
  isReviewing: boolean = false;
  successMessage: string = '';
  errorMessage: string = '';

  // Current Year & Month for Balance Display
  currentYear: number = new Date().getFullYear();
  currentMonth: number = new Date().getMonth() + 1;
  currentMonthName: string = new Date().toLocaleString('en-US', { month: 'short' });

  myBalance: LeaveBalanceDto | null = null;
  myLeaves: LeaveRequestDto[] = [];

  // Owner Manage Requests
  allLeaves: LeaveRequestDto[] = [];
  statusFilter: 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED' = 'ALL';

  // Apply Leave Modal
  showApplyModal: boolean = false;
  applyForm!: FormGroup;
  applyFormError: string = '';

  // Owner Review Modal
  showReviewModal: boolean = false;
  selectedLeave: LeaveRequestDto | null = null;
  selectedEmployeeBalance: LeaveBalanceDto | null = null;
  reviewAction: 'APPROVED' | 'REJECTED' = 'APPROVED';
  reviewRemarks: string = '';

  constructor(
    public authService: AuthService,
    private leaveService: LeaveService,
    private fb: FormBuilder
  ) {}

  ngOnInit(): void {
    this.activeTab = this.authService.isOwner() ? 'manage' : 'my';
    this.initApplyForm();
    this.loadMyData();

    if (this.authService.isOwner()) {
      this.loadAllLeaves();
    }
  }

  private getTodayDateString(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private initApplyForm(): void {
    const today = this.getTodayDateString();
    this.applyForm = this.fb.group({
      leaveType: ['MONTHLY_OFF', Validators.required],
      startDate: [today, Validators.required],
      endDate: [today, Validators.required],
      halfDay: [false],
      reason: ['', [Validators.required, Validators.maxLength(500)]]
    });

    this.applyForm.get('halfDay')?.valueChanges.subscribe((isHalf: boolean) => {
      const endDateControl = this.applyForm.get('endDate');
      const startVal = this.applyForm.get('startDate')?.value;
      if (isHalf) {
        endDateControl?.setValue(startVal);
        endDateControl?.disable();
      } else {
        endDateControl?.enable();
      }
    });

    this.applyForm.get('startDate')?.valueChanges.subscribe((startVal: string) => {
      if (this.applyForm.get('halfDay')?.value) {
        this.applyForm.get('endDate')?.setValue(startVal);
      }
    });
  }

  // --- Data Loading ---

  loadMyData(): void {
    this.isLoading = true;
    this.leaveService.getMyBalance(this.currentYear, this.currentMonth).subscribe({
      next: (balance) => {
        this.myBalance = balance;
      },
      error: () => {
        this.myBalance = null;
      }
    });

    this.leaveService.getMyLeaves().subscribe({
      next: (data) => {
        this.myLeaves = data;
        this.isLoading = false;
      },
      error: (err) => {
        this.errorMessage = err?.message || 'Failed to load your leave requests.';
        this.isLoading = false;
      }
    });
  }

  loadAllLeaves(): void {
    this.isLoading = true;
    this.leaveService.getAllLeaves().subscribe({
      next: (data) => {
        this.allLeaves = data;
        this.isLoading = false;
      },
      error: (err) => {
        this.errorMessage = err?.message || 'Failed to load employee leave requests.';
        this.isLoading = false;
      }
    });
  }

  // --- Apply Leave Modal Actions ---

  openApplyModal(): void {
    this.clearMessages();
    this.applyFormError = '';
    const today = this.getTodayDateString();
    this.applyForm.get('endDate')?.enable();

    let defaultType = 'NO_PAY';
    if (this.myBalance?.salaryStructureConfigured) {
      defaultType = this.myBalance.monthlyFreeOffDays > 0 ? 'MONTHLY_OFF' : 'CASUAL';
    }

    this.applyForm.reset({
      leaveType: defaultType,
      startDate: today,
      endDate: today,
      halfDay: false,
      reason: ''
    });
    this.showApplyModal = true;
  }

  closeApplyModal(): void {
    this.showApplyModal = false;
    this.applyFormError = '';
  }

  get calculatedDays(): number {
    const val = this.applyForm.getRawValue();
    if (!val.startDate || !val.endDate) return 0;
    if (val.halfDay) return 0.5;

    const start = new Date(val.startDate);
    const end = new Date(val.endDate);
    if (end < start) return 0;

    const diffMs = end.getTime() - start.getTime();
    return Math.floor(diffMs / (1000 * 60 * 60 * 24)) + 1;
  }

  submitLeaveRequest(): void {
    if (this.applyForm.invalid) return;

    const val = this.applyForm.getRawValue();
    if (val.endDate < val.startDate) {
      this.applyFormError = 'End date cannot be earlier than start date.';
      return;
    }
    if (val.startDate.substring(0, 4) !== val.endDate.substring(0, 4)) {
      this.applyFormError = 'Leave request cannot span across two different years.';
      return;
    }
    if (val.leaveType === 'MONTHLY_OFF' && val.startDate.substring(0, 7) !== val.endDate.substring(0, 7)) {
      this.applyFormError = 'Monthly Off-Day requests cannot span across two different months.';
      return;
    }

    this.applyFormError = '';
    this.isSubmitting = true;

    const payload: LeaveRequestCreateDto = {
      leaveType: val.leaveType,
      startDate: val.startDate,
      endDate: val.halfDay ? val.startDate : val.endDate,
      halfDay: !!val.halfDay,
      reason: val.reason.trim()
    };

    this.leaveService.applyLeave(payload).subscribe({
      next: () => {
        this.isSubmitting = false;
        this.closeApplyModal();
        this.showSuccess('Leave request submitted successfully!');
        this.loadMyData();
        if (this.authService.isOwner()) {
          this.loadAllLeaves();
        }
      },
      error: (err) => {
        this.applyFormError = err?.message || 'Failed to submit leave request.';
        this.isSubmitting = false;
      }
    });
  }

  cancelLeave(leave: LeaveRequestDto): void {
    if (!confirm(`Are you sure you want to cancel your ${this.formatLeaveType(leave.leaveType)} leave request (${leave.startDate})?`)) {
      return;
    }

    this.clearMessages();
    this.leaveService.cancelMyLeave(leave.id).subscribe({
      next: () => {
        this.showSuccess('Leave request cancelled successfully.');
        this.loadMyData();
        if (this.authService.isOwner()) {
          this.loadAllLeaves();
        }
      },
      error: (err) => {
        this.errorMessage = err?.message || 'Failed to cancel leave request.';
      }
    });
  }

  // --- Owner Review Actions ---

  get filteredAllLeaves(): LeaveRequestDto[] {
    if (this.statusFilter === 'ALL') {
      return this.allLeaves;
    }
    return this.allLeaves.filter(l => l.status === this.statusFilter);
  }

  get pendingCount(): number {
    return this.allLeaves.filter(l => l.status === 'PENDING').length;
  }

  get approvedCount(): number {
    return this.allLeaves.filter(l => l.status === 'APPROVED').length;
  }

  get rejectedCount(): number {
    return this.allLeaves.filter(l => l.status === 'REJECTED').length;
  }

  openReviewModal(leave: LeaveRequestDto, action: 'APPROVED' | 'REJECTED'): void {
    this.clearMessages();
    this.selectedLeave = leave;
    this.reviewAction = action;
    this.reviewRemarks = '';
    this.selectedEmployeeBalance = null;
    this.showReviewModal = true;

    const reqYear = Number(leave.startDate.substring(0, 4)) || this.currentYear;
    const reqMonth = Number(leave.startDate.substring(5, 7)) || this.currentMonth;
    this.leaveService.getUserBalance(leave.userId, reqYear, reqMonth).subscribe({
      next: (bal) => {
        this.selectedEmployeeBalance = bal;
      }
    });
  }

  closeReviewModal(): void {
    this.showReviewModal = false;
    this.selectedLeave = null;
    this.selectedEmployeeBalance = null;
    this.reviewRemarks = '';
  }

  submitReview(): void {
    if (!this.selectedLeave) return;

    this.isReviewing = true;
    const payload: LeaveReviewDto = {
      status: this.reviewAction,
      adminRemarks: this.reviewRemarks.trim()
    };

    this.leaveService.reviewLeave(this.selectedLeave.id, payload).subscribe({
      next: () => {
        this.isReviewing = false;
        const label = this.reviewAction === 'APPROVED' ? 'approved' : 'rejected';
        this.closeReviewModal();
        this.showSuccess(`Leave request ${label} successfully!`);
        this.loadAllLeaves();
        this.loadMyData();
      },
      error: (err) => {
        this.errorMessage = err?.message || 'Failed to update leave request.';
        this.isReviewing = false;
        this.closeReviewModal();
      }
    });
  }

  // --- Helpers ---

  formatLeaveType(type: string): string {
    if (type === 'MONTHLY_OFF') return 'Monthly Off';
    if (type === 'CASUAL') return 'Casual';
    if (type === 'MEDICAL') return 'Medical';
    if (type === 'NO_PAY') return 'No-Pay';
    return type;
  }

  clearMessages(): void {
    this.successMessage = '';
    this.errorMessage = '';
  }

  private showSuccess(message: string): void {
    this.successMessage = message;
    setTimeout(() => {
      this.successMessage = '';
    }, 4500);
  }
}