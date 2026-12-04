import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface SalaryStructureDto {
  id: number;
  userId: number;
  fullName: string;
  username: string;
  designation: string;
  employmentType: string;
  basicSalary: number;
  dailyRate: number;
  hourlyOvertimeRate: number;
  epfEtfEligible: boolean;
  annualCasualLeaveQuota: number;
  annualMedicalLeaveQuota: number;
  bankName: string;
  bankBranch: string;
  accountNumber: string;
  updatedAt: string;
}

export interface SalaryStructureRequestDto {
  employmentType: string;
  basicSalary: number;
  dailyRate: number;
  hourlyOvertimeRate: number;
  epfEtfEligible: boolean;
  annualCasualLeaveQuota: number;
  annualMedicalLeaveQuota: number;
  bankName: string;
  bankBranch: string;
  accountNumber: string;
}

export interface SalaryAdvanceDto {
  id: number;
  userId: number;
  fullName: string;
  username: string;
  designation: string;
  amount: number;
  advanceDate: string;
  deductionYear: number;
  deductionMonth: number;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | string;
  createdAt: string;
}

export interface SalaryAdvanceRequestDto {
  amount: number;
  deductionYear: number;
  deductionMonth: number;
  reason: string;
}

export interface OwnerSalaryAdvanceCreateDto {
  userId: number;
  amount: number;
  advanceDate?: string;
  deductionYear: number;
  deductionMonth: number;
  reason: string;
}

export interface SalaryAdvanceSummaryDto {
  userId: number;
  fullName: string;
  year: number;
  month: number;
  employmentType: string;
  salaryStructureConfigured: boolean;
  maxMonthlyLimit: number;
  approvedTotal: number;
  pendingTotal: number;
  remainingAvailable: number;
   payrollLocked: boolean;
  payrollStatus: string;
}

export interface PayrollRecordDto {
  id: number;
  userId: number;
  fullName: string;
  username: string;
  designation: string;
  employmentType: string;
  payrollYear: number;
  payrollMonth: number;
  totalWorkingDays: number;
  presentDays: number;
  paidLeaveDays: number;
  noPayDays: number;
  totalOvertimeHours: number;
  basicOrDailyEarnings: number;
  overtimePay: number;
  repairAllowance: number;
  otherAllowances: number;
  grossSalary: number;
  noPayDeduction: number;
  epfLiableSalary: number;
  epfEmployee8: number;
  salaryAdvanceDeduction: number;
  totalDeductions: number;
  epfEmployer12: number;
  etfEmployer3: number;
  netSalary: number;
  status: 'DRAFT' | 'CONFIRMED' | 'PAID' | string;
  generatedAt: string;
}

export interface PayrollAllowanceUpdateDto {
  repairAllowance: number;
  otherAllowances: number;
}

@Injectable({
  providedIn: 'root'
})
export class SalaryService {

  private readonly structureUrl = 'http://localhost:8080/api/v1/salary-structures';
  private readonly advanceUrl = 'http://localhost:8080/api/v1/salary-advances';
  private readonly payrollUrl = 'http://localhost:8080/api/v1/payroll';

  constructor(private http: HttpClient) { }

  // ================= SALARY STRUCTURES =================

  getAllSalaryStructures(): Observable<SalaryStructureDto[]> {
    return this.http.get<SalaryStructureDto[]>(this.structureUrl);
  }

  saveOrUpdateSalaryStructure(userId: number, data: SalaryStructureRequestDto): Observable<SalaryStructureDto> {
    return this.http.put<SalaryStructureDto>(`${this.structureUrl}/user/${userId}`, data);
  }

  getMySalaryStructure(): Observable<SalaryStructureDto | null> {
    return this.http.get<SalaryStructureDto | null>(`${this.structureUrl}/my`);
  }

  // ================= SALARY ADVANCES =================

  requestAdvance(data: SalaryAdvanceRequestDto): Observable<SalaryAdvanceDto> {
    return this.http.post<SalaryAdvanceDto>(this.advanceUrl, data);
  }

  getMyAdvances(): Observable<SalaryAdvanceDto[]> {
    return this.http.get<SalaryAdvanceDto[]>(`${this.advanceUrl}/my`);
  }

  getMyAdvanceSummary(year?: number, month?: number): Observable<SalaryAdvanceSummaryDto> {
    let params = new HttpParams();
    if (year) params = params.set('year', year);
    if (month) params = params.set('month', month);
    return this.http.get<SalaryAdvanceSummaryDto>(`${this.advanceUrl}/my-summary`, { params });
  }

  cancelMyAdvance(id: number): Observable<void> {
    return this.http.delete<void>(`${this.advanceUrl}/${id}`);
  }

  getAllAdvances(status?: string): Observable<SalaryAdvanceDto[]> {
    let params = new HttpParams();
    if (status && status !== 'ALL') {
      params = params.set('status', status);
    }
    return this.http.get<SalaryAdvanceDto[]>(this.advanceUrl, { params });
  }

  getUserAdvanceSummary(userId: number, year?: number, month?: number): Observable<SalaryAdvanceSummaryDto> {
    let params = new HttpParams();
    if (year) params = params.set('year', year);
    if (month) params = params.set('month', month);
    return this.http.get<SalaryAdvanceSummaryDto>(`${this.advanceUrl}/summary/${userId}`, { params });
  }

  createAdvanceByOwner(data: OwnerSalaryAdvanceCreateDto): Observable<SalaryAdvanceDto> {
    return this.http.post<SalaryAdvanceDto>(`${this.advanceUrl}/owner-create`, data);
  }

  reviewAdvance(id: number, status: 'APPROVED' | 'REJECTED'): Observable<SalaryAdvanceDto> {
    return this.http.patch<SalaryAdvanceDto>(`${this.advanceUrl}/${id}/review`, { status });
  }

  // ================= MONTHLY PAYROLL & JASPER PDF PAYSLIPS =================

  generateMonthlyPayroll(year: number, month: number): Observable<PayrollRecordDto[]> {
    return this.http.post<PayrollRecordDto[]>(`${this.payrollUrl}/generate`, { year, month });
  }

  getMonthlyPayroll(year: number, month: number, status?: string): Observable<PayrollRecordDto[]> {
    let params = new HttpParams().set('year', year).set('month', month);
    if (status && status !== 'ALL') {
      params = params.set('status', status);
    }
    return this.http.get<PayrollRecordDto[]>(this.payrollUrl, { params });
  }

  updatePayrollAllowances(id: number, data: PayrollAllowanceUpdateDto): Observable<PayrollRecordDto> {
    return this.http.put<PayrollRecordDto>(`${this.payrollUrl}/${id}/allowances`, data);
  }

  updatePayrollStatus(id: number, status: 'CONFIRMED' | 'PAID'): Observable<PayrollRecordDto> {
    return this.http.patch<PayrollRecordDto>(`${this.payrollUrl}/${id}/status`, { status });
  }

  confirmAllDraftPayrolls(year: number, month: number): Observable<PayrollRecordDto[]> {
    const params = new HttpParams().set('year', year).set('month', month);
    return this.http.patch<PayrollRecordDto[]>(`${this.payrollUrl}/confirm-all`, {}, { params });
  }

  getMyPayslips(year?: number | null, month?: number | null): Observable<PayrollRecordDto[]> {
    let params = new HttpParams();
    if (year) params = params.set('year', year);
    if (month && month > 0) params = params.set('month', month);
    return this.http.get<PayrollRecordDto[]>(`${this.payrollUrl}/my`, { params });
  }

  downloadPayslipPdf(payrollId: number): Observable<Blob> {
    return this.http.get(`${this.payrollUrl}/${payrollId}/payslip`, { responseType: 'blob' });
  }
}