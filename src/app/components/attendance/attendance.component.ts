import { Component, OnInit, OnDestroy } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { AuthService } from '../../services/auth.service';
import {
  AttendanceService,
  AttendanceDto,
  ManualAttendanceRequestDto,
  ShopLocationDto,
  ShopLocationRequestDto,
  ShopHolidayRequestDto
} from '../../services/attendance.service';
import { UserService, UserDto } from '../../services/user.service';

@Component({
  selector: 'app-attendance',
  templateUrl: './attendance.component.html',
  styleUrls: ['./attendance.component.scss']
})
export class AttendanceComponent implements OnInit, OnDestroy {

  // Current live clock
  currentTime: Date = new Date();
  private clockTimer: any;

  // Active Tab for Owner: 'my' | 'daily' | 'monthly' | 'location'
  activeTab: string = 'my';

  // Loading & Messages
  isLoading: boolean = false;
  isLoadingMonthly: boolean = false;
  isActionLoading: boolean = false;
  isSavingManual: boolean = false;
  successMessage: string = '';
  errorMessage: string = '';

  // Employee: Today's record & monthly history
  todayAttendance: AttendanceDto | null = null;
  myHistory: AttendanceDto[] = [];
  selectedYear: number = new Date().getFullYear();
  selectedMonth: number = new Date().getMonth() + 1;

  // Owner: Daily sheet & Users
  selectedDailyDate: string = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().substring(0, 10);
  dailyAttendances: AttendanceDto[] = [];
  allUsers: UserDto[] = [];   // All users (for historical monthly lookup)
  users: UserDto[] = [];      // Active users only (for Manual Entry modal)

  // Owner: Selected Employee Monthly History Sheet
  selectedMonthlyUserId: number | null = null;
  selectedMonthlyYear: number = new Date().getFullYear();
  selectedMonthlyMonth: number = new Date().getMonth() + 1;
  employeeMonthlyHistory: AttendanceDto[] = [];

  // Today's local YYYY-MM-DD string (for Missing Check-Out detection)
  readonly todayDateStr: string = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().substring(0, 10);

  // Shop Holiday Modal
  showHolidayModal: boolean = false;
  isSavingHoliday: boolean = false;
  holidayForm!: FormGroup;

  // Manual Mark Modal
  showManualModal: boolean = false;
  manualForm!: FormGroup;

  // --- GPS & Shop Geo-Fence State ---
  shopLocation: ShopLocationDto | null = null;
  locationForm!: FormGroup;
  isSavingLocation: boolean = false;
  isDetectingGps: boolean = false;

  currentLat: number | null = null;
  currentLng: number | null = null;
  distanceFromShopMeters: number | null = null;
  gpsError: string = '';

  readonly radiusPresets: number[] = [50, 100, 200, 500, 1000];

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

  constructor(
    public authService: AuthService,
    private attendanceService: AttendanceService,
    private userService: UserService,
    private fb: FormBuilder
  ) { }

  ngOnInit(): void {
    this.clockTimer = setInterval(() => {
      this.currentTime = new Date();
    }, 1000);

    this.initManualForm();
    this.initHolidayForm();
    this.initLocationForm();
    this.loadShopLocation();
    this.loadTodayAttendance();
    this.loadMyHistory();

    if (this.authService.isOwner()) {
      this.loadUsers();
      this.loadDailyAttendance();
    }
  }

  ngOnDestroy(): void {
    if (this.clockTimer) {
      clearInterval(this.clockTimer);
    }
  }

  private initManualForm(): void {
    this.manualForm = this.fb.group({
      userId: ['', Validators.required],
      date: [this.selectedDailyDate, Validators.required],
      status: ['ON_TIME', Validators.required],
      checkInTime: ['08:30'],
      checkOutTime: ['17:00']
    });

    this.manualForm.get('status')?.valueChanges.subscribe(status => {
      if (status === 'ABSENT' || status === 'ON_LEAVE' || status === 'HOLIDAY') {
        this.manualForm.get('checkInTime')?.disable();
        this.manualForm.get('checkOutTime')?.disable();
      } else {
        this.manualForm.get('checkInTime')?.enable();
        this.manualForm.get('checkOutTime')?.enable();
      }
    });
  }

  private initHolidayForm(): void {
    this.holidayForm = this.fb.group({
      startDate: [this.todayDateStr, Validators.required],
      endDate: [this.todayDateStr, Validators.required]
    });
  }

  private initLocationForm(): void {
    this.locationForm = this.fb.group({
      shopName: ['Mega Supply (PVT) LTD', [Validators.required, Validators.maxLength(100)]],
      latitude: [null, [Validators.required, Validators.min(-90), Validators.max(90)]],
      longitude: [null, [Validators.required, Validators.min(-180), Validators.max(180)]],
      radiusMeters: [100, [Validators.required, Validators.min(10), Validators.max(5000)]]
    });
  }

  // --- Shop Location & GPS Helpers ---

  loadShopLocation(): void {
    this.attendanceService.getShopLocation().subscribe({
      next: (loc) => {
        this.shopLocation = loc;
        if (loc) {
          this.locationForm.patchValue({
            shopName: loc.shopName,
            latitude: loc.latitude,
            longitude: loc.longitude,
            radiusMeters: loc.radiusMeters
          });
          this.refreshMyGpsPreview();
        }
      },
      error: () => {
        this.shopLocation = null;
      }
    });
  }

  private getCurrentPosition(): Promise<{ latitude: number; longitude: number }> {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject('Your browser does not support GPS location.');
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          resolve({
            latitude: Number(pos.coords.latitude.toFixed(6)),
            longitude: Number(pos.coords.longitude.toFixed(6))
          });
        },
        (err) => {
          if (err.code === err.PERMISSION_DENIED) {
            reject('Location permission denied. Please allow GPS access in your browser settings.');
          } else if (err.code === err.POSITION_UNAVAILABLE) {
            reject('GPS position is currently unavailable. Please try again.');
          } else if (err.code === err.TIMEOUT) {
            reject('GPS request timed out. Please try again.');
          } else {
            reject('Unable to retrieve your GPS location.');
          }
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );
    });
  }

  refreshMyGpsPreview(): void {
    this.gpsError = '';
    this.isDetectingGps = true;

    this.getCurrentPosition()
      .then((coords) => {
        this.currentLat = coords.latitude;
        this.currentLng = coords.longitude;
        this.isDetectingGps = false;
        this.updateDistancePreview();
      })
      .catch((msg: string) => {
        this.gpsError = msg;
        this.distanceFromShopMeters = null;
        this.isDetectingGps = false;
      });
  }

  private updateDistancePreview(): void {
    if (this.shopLocation && this.currentLat !== null && this.currentLng !== null) {
      this.distanceFromShopMeters = Math.round(
        this.calculateHaversineMeters(
          this.shopLocation.latitude,
          this.shopLocation.longitude,
          this.currentLat,
          this.currentLng
        )
      );
    } else {
      this.distanceFromShopMeters = null;
    }
  }

  private calculateHaversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371000;
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  get isWithinAllowedRadius(): boolean {
    if (!this.shopLocation || this.distanceFromShopMeters === null) return false;
    return this.distanceFromShopMeters <= this.shopLocation.radiusMeters;
  }

  useMyCurrentLocationForShop(): void {
    this.clearMessages();
    this.isDetectingGps = true;

    this.getCurrentPosition()
      .then((coords) => {
        this.locationForm.patchValue({
          latitude: coords.latitude,
          longitude: coords.longitude
        });
        this.isDetectingGps = false;
        this.successMessage = 'Current GPS coordinates detected! Click "Save Shop Location" to apply.';
      })
      .catch((msg: string) => {
        this.errorMessage = msg;
        this.isDetectingGps = false;
      });
  }

  setRadiusPreset(meters: number): void {
    this.locationForm.patchValue({ radiusMeters: meters });
  }

  saveShopLocation(): void {
    if (this.locationForm.invalid) return;

    this.clearMessages();
    this.isSavingLocation = true;

    const val = this.locationForm.value;
    const payload: ShopLocationRequestDto = {
      shopName: val.shopName.trim(),
      latitude: Number(val.latitude),
      longitude: Number(val.longitude),
      radiusMeters: Number(val.radiusMeters)
    };

    this.attendanceService.saveShopLocation(payload).subscribe({
      next: (saved) => {
        this.shopLocation = saved;
        this.isSavingLocation = false;
        this.successMessage = `Shop location saved! Allowed boundary: ${saved.radiusMeters}m around ${saved.shopName}.`;
        this.updateDistancePreview();
      },
      error: (err: any) => {
        this.errorMessage = err?.message || 'Failed to save shop location.';
        this.isSavingLocation = false;
      }
    });
  }

  // --- Employee Self-Actions (With Mandatory GPS Check) ---

  loadTodayAttendance(): void {
    this.attendanceService.getTodayAttendance().subscribe({
      next: (data: AttendanceDto | null) => {
        this.todayAttendance = data;
      },
      error: () => {
        this.todayAttendance = null;
      }
    });
  }

  loadMyHistory(): void {
    this.isLoading = true;
    this.attendanceService.getMyMonthlyHistory(this.selectedYear, this.selectedMonth).subscribe({
      next: (data: AttendanceDto[]) => {
        this.myHistory = data;
        this.isLoading = false;
      },
      error: (err: any) => {
        this.errorMessage = err?.message || 'Failed to load attendance history.';
        this.isLoading = false;
      }
    });
  }

  onCheckIn(): void {
    this.clearMessages();
    this.isActionLoading = true;

    this.getCurrentPosition()
      .then((coords) => {
        this.currentLat = coords.latitude;
        this.currentLng = coords.longitude;
        this.updateDistancePreview();

        this.attendanceService.checkIn(coords).subscribe({
          next: (data: AttendanceDto) => {
            this.todayAttendance = data;
            this.successMessage = 'GPS Verified! Check-in successful. Have a productive day.';
            this.isActionLoading = false;
            this.loadMyHistory();
            if (this.authService.isOwner()) {
              this.loadDailyAttendance();
              this.loadEmployeeMonthlyHistory();
            }
          },
          error: (err: any) => {
            this.errorMessage = err?.message || 'Check-in failed.';
            this.isActionLoading = false;
          }
        });
      })
      .catch((gpsErr: string) => {
        this.errorMessage = gpsErr;
        this.isActionLoading = false;
      });
  }

  onCheckOut(): void {
    this.clearMessages();
    this.isActionLoading = true;

    this.getCurrentPosition()
      .then((coords) => {
        this.currentLat = coords.latitude;
        this.currentLng = coords.longitude;
        this.updateDistancePreview();

        this.attendanceService.checkOut(coords).subscribe({
          next: (data: AttendanceDto) => {
            this.todayAttendance = data;
            this.successMessage = `GPS Verified! Check-out successful. Total hours worked: ${data.workingHours} hrs.`;
            this.isActionLoading = false;
            this.loadMyHistory();
            if (this.authService.isOwner()) {
              this.loadDailyAttendance();
              this.loadEmployeeMonthlyHistory();
            }
          },
          error: (err: any) => {
            this.errorMessage = err?.message || 'Check-out failed.';
            this.isActionLoading = false;
          }
        });
      })
      .catch((gpsErr: string) => {
        this.errorMessage = gpsErr;
        this.isActionLoading = false;
      });
  }

  // --- Owner Daily Sheet, Employee Monthly Sheet & Manual Override ---

  loadDailyAttendance(): void {
    this.isLoading = true;
    this.attendanceService.getDailyAttendance(this.selectedDailyDate).subscribe({
      next: (data: AttendanceDto[]) => {
        this.dailyAttendances = data;
        this.isLoading = false;
      },
      error: (err: any) => {
        this.errorMessage = err?.message || 'Failed to load daily sheet.';
        this.isLoading = false;
      }
    });
  }

  loadUsers(): void {
    this.userService.getAllUsers().subscribe({
      next: (data: UserDto[]) => {
        // Sort active employees first for clean dropdown UX
        this.allUsers = [...data].sort((a, b) => {
          if (a.role !== b.role) return a.role === 'EMPLOYEE' ? -1 : 1;
          if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
          return a.fullName.localeCompare(b.fullName);
        });
        this.users = this.allUsers.filter(u => u.isActive);

        // Auto-select first active employee for the Employee Monthly Sheet tab
        if (!this.selectedMonthlyUserId && this.allUsers.length > 0) {
          const firstEmployee = this.allUsers.find(u => u.isActive && u.role === 'EMPLOYEE') || this.allUsers[0];
          this.selectedMonthlyUserId = firstEmployee.id;
          this.loadEmployeeMonthlyHistory();
        }
      },
      error: () => {
        this.allUsers = [];
        this.users = [];
      }
    });
  }

  loadEmployeeMonthlyHistory(): void {
    if (!this.selectedMonthlyUserId || !this.selectedMonthlyYear || this.selectedMonthlyYear < 2020) {
      this.employeeMonthlyHistory = [];
      return;
    }

    this.isLoadingMonthly = true;
    this.attendanceService
      .getUserMonthlyHistory(Number(this.selectedMonthlyUserId), Number(this.selectedMonthlyYear), Number(this.selectedMonthlyMonth))
      .subscribe({
        next: (data: AttendanceDto[]) => {
          this.employeeMonthlyHistory = data;
          this.isLoadingMonthly = false;
        },
        error: (err: any) => {
          this.errorMessage = err?.message || 'Failed to load employee monthly attendance.';
          this.employeeMonthlyHistory = [];
          this.isLoadingMonthly = false;
        }
      });
  }

  // Quick drill-down from Daily Attendance Sheet -> Employee Monthly Sheet
  viewEmployeeMonthly(userId: number): void {
    this.selectedMonthlyUserId = userId;
    if (this.selectedDailyDate && this.selectedDailyDate.length >= 7) {
      this.selectedMonthlyYear = Number(this.selectedDailyDate.substring(0, 4));
      this.selectedMonthlyMonth = Number(this.selectedDailyDate.substring(5, 7));
    }
    this.activeTab = 'monthly';
    this.loadEmployeeMonthlyHistory();
  }

  get selectedMonthlyUser(): UserDto | null {
    if (!this.selectedMonthlyUserId) return null;
    return this.allUsers.find(u => u.id === Number(this.selectedMonthlyUserId)) || null;
  }

  get selectedMonthlyMonthName(): string {
    const found = this.months.find(m => m.value === Number(this.selectedMonthlyMonth));
    return found ? found.name : String(this.selectedMonthlyMonth);
  }

  // Employee Monthly Sheet Summary Counters (Matches PayrollServiceImpl logic)
  get monthlyEffectivePresentDays(): number {
    return this.employeeMonthlyHistory.reduce((sum, r) => {
      if (r.status === 'ON_TIME' || r.status === 'LATE') return sum + 1.0;
      if (r.status === 'HALF_DAY') return sum + 0.5;
      return sum;
    }, 0);
  }

  get monthlyLateCount(): number {
    return this.employeeMonthlyHistory.filter(r => r.status === 'LATE').length;
  }

  get monthlyHalfDayCount(): number {
    return this.employeeMonthlyHistory.filter(r => r.status === 'HALF_DAY').length;
  }

  get monthlyOnLeaveCount(): number {
    return this.employeeMonthlyHistory.filter(r => r.status === 'ON_LEAVE').length;
  }

  get monthlyAbsentCount(): number {
    return this.employeeMonthlyHistory.filter(r => r.status === 'ABSENT').length;
  }

  get monthlyTotalWorkHours(): number {
    const total = this.employeeMonthlyHistory.reduce((sum, r) => sum + Number(r.workingHours || 0), 0);
    return Math.round(total * 100) / 100;
  }

  get monthlyTotalOtHours(): number {
    const total = this.employeeMonthlyHistory.reduce((sum, r) => sum + Number(r.overtimeHours || 0), 0);
    return Math.round(total * 100) / 100;
  }

  get monthlyGpsVerifiedCount(): number {
    return this.employeeMonthlyHistory.filter(r => r.locationValid).length;
  }

  onDailyDateChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input) {
      this.selectedDailyDate = input.value;
      this.loadDailyAttendance();
    }
  }

  openManualModal(defaultUserId?: number | null): void {
    this.clearMessages();
    const targetUserId = defaultUserId ?? (this.users.length > 0 ? this.users[0].id : '');
    this.manualForm.patchValue({
      userId: targetUserId,
      date: this.selectedDailyDate,
      status: 'ON_TIME',
      checkInTime: '08:30',
      checkOutTime: '17:00'
    });
    this.showManualModal = true;
  }

  openEditRecordModal(record: AttendanceDto): void {
    this.clearMessages();
    this.manualForm.patchValue({
      userId: record.userId,
      date: record.date,
      status: record.status || 'ON_TIME',
      checkInTime: record.checkInTime ? record.checkInTime.substring(0, 5) : '08:30',
      checkOutTime: record.checkOutTime ? record.checkOutTime.substring(0, 5) : '17:00'
    });
    this.showManualModal = true;
  }

  closeManualModal(): void {
    this.showManualModal = false;
  }

  submitManualMark(): void {
    if (this.manualForm.invalid) return;

    this.isSavingManual = true;
    this.clearMessages();

    const formVal = this.manualForm.getRawValue();
    const payload: ManualAttendanceRequestDto = {
      userId: Number(formVal.userId),
      date: formVal.date,
      status: formVal.status,
      checkInTime: (formVal.status !== 'ABSENT' && formVal.status !== 'ON_LEAVE' && formVal.status !== 'HOLIDAY' && formVal.checkInTime)
        ? (formVal.checkInTime.length === 5 ? `${formVal.checkInTime}:00` : formVal.checkInTime)
        : null,
      checkOutTime: (formVal.status !== 'ABSENT' && formVal.status !== 'ON_LEAVE' && formVal.status !== 'HOLIDAY' && formVal.checkOutTime)
        ? (formVal.checkOutTime.length === 5 ? `${formVal.checkOutTime}:00` : formVal.checkOutTime)
        : null
    };

    this.attendanceService.manualMark(payload).subscribe({
      next: () => {
        this.successMessage = 'Attendance saved successfully!';
        this.isSavingManual = false;
        this.closeManualModal();
        this.loadDailyAttendance();
        this.loadTodayAttendance();
        this.loadMyHistory();
        if (this.selectedMonthlyUserId) {
          this.loadEmployeeMonthlyHistory();
        }
      },
      error: (err: any) => {
        this.errorMessage = err?.message || 'Failed to save attendance.';
        this.isSavingManual = false;
      }
    });
  }

  // Summary counters for Owner Daily Sheet
  get presentCount(): number {
    return this.dailyAttendances.filter(a => a.status === 'ON_TIME' || a.status === 'LATE').length;
  }

  get lateCount(): number {
    return this.dailyAttendances.filter(a => a.status === 'LATE').length;
  }

  get halfDayCount(): number {
    return this.dailyAttendances.filter(a => a.status === 'HALF_DAY').length;
  }

  get absentCount(): number {
    return this.dailyAttendances.filter(a => a.status === 'ABSENT' || a.status === 'ON_LEAVE' || a.status === 'HOLIDAY').length;
  }

    // --- Missing Check-Out & Shop Holiday Helpers ---

  isMissingCheckOut(record: AttendanceDto): boolean {
    return !!record.checkInTime && !record.checkOutTime && record.date < this.todayDateStr;
  }

  isWorkingNow(record: AttendanceDto): boolean {
    return !!record.checkInTime && !record.checkOutTime && record.date === this.todayDateStr;
  }

  get dailyMissingCheckOutCount(): number {
    return this.dailyAttendances.filter(a => this.isMissingCheckOut(a)).length;
  }

  get monthlyMissingCheckOutCount(): number {
    return this.employeeMonthlyHistory.filter(a => this.isMissingCheckOut(a)).length;
  }

  get monthlyHolidayCount(): number {
    return this.employeeMonthlyHistory.filter(r => r.status === 'HOLIDAY').length;
  }

  openHolidayModal(): void {
    this.clearMessages();
    this.holidayForm.reset({
      startDate: this.selectedDailyDate || this.todayDateStr,
      endDate: this.selectedDailyDate || this.todayDateStr
    });
    this.showHolidayModal = true;
  }

  closeHolidayModal(): void {
    this.showHolidayModal = false;
  }

  submitShopHoliday(): void {
    if (this.holidayForm.invalid) return;

    const val = this.holidayForm.value;
    if (val.endDate < val.startDate) {
      this.errorMessage = 'End date cannot be earlier than start date.';
      return;
    }

    this.clearMessages();
    this.isSavingHoliday = true;

    const payload: ShopHolidayRequestDto = {
      startDate: val.startDate,
      endDate: val.endDate
    };

    this.attendanceService.markShopHoliday(payload).subscribe({
      next: (res) => {
        this.isSavingHoliday = false;
        this.closeHolidayModal();
        this.successMessage = res.message || 'Paid Shop Holiday marked successfully!';
        this.loadDailyAttendance();
        this.loadTodayAttendance();
        this.loadMyHistory();
        if (this.selectedMonthlyUserId) {
          this.loadEmployeeMonthlyHistory();
        }
      },
      error: (err: any) => {
        this.errorMessage = err?.message || 'Failed to mark shop holiday.';
        this.isSavingHoliday = false;
      }
    });
  }

  clearMessages(): void {
    this.successMessage = '';
    this.errorMessage = '';
  }
}