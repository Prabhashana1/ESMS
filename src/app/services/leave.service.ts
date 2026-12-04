import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface LeaveRequestDto {
  id: number;
  userId: number;
  fullName: string;
  username: string;
  designation: string;
  leaveType: 'MONTHLY_OFF' | 'CASUAL' | 'MEDICAL' | 'NO_PAY' | string;
  startDate: string;
  endDate: string;
  totalDays: number;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | string;
  adminRemarks: string | null;
  requestedAt: string;
}

export interface LeaveRequestCreateDto {
  leaveType: string;
  startDate: string;
  endDate: string;
  halfDay: boolean;
  reason: string;
}

export interface LeaveReviewDto {
  status: 'APPROVED' | 'REJECTED';
  adminRemarks: string;
}

export interface LeaveBalanceDto {
  userId: number;
  fullName: string;
  year: number;
  month: number;
  employmentType: string;
  salaryStructureConfigured: boolean;
  monthlyFreeOffDays: number;
  usedMonthlyOffDays: number;
  pendingMonthlyOffDays: number;
  remainingMonthlyOffDays: number;
  annualCasualQuota: number;
  usedCasualDays: number;
  pendingCasualDays: number;
  remainingCasualDays: number;
  annualMedicalQuota: number;
  usedMedicalDays: number;
  pendingMedicalDays: number;
  remainingMedicalDays: number;
  usedNoPayDays: number;
}

@Injectable({
  providedIn: 'root'
})
export class LeaveService {

  private readonly apiUrl = 'http://localhost:8080/api/v1/leaves';

  constructor(private http: HttpClient) { }

  applyLeave(data: LeaveRequestCreateDto): Observable<LeaveRequestDto> {
    return this.http.post<LeaveRequestDto>(this.apiUrl, data);
  }

  getMyLeaves(): Observable<LeaveRequestDto[]> {
    return this.http.get<LeaveRequestDto[]>(`${this.apiUrl}/my`);
  }

  getMyBalance(year?: number, month?: number): Observable<LeaveBalanceDto> {
    let params = new HttpParams();
    if (year) params = params.set('year', year);
    if (month) params = params.set('month', month);
    return this.http.get<LeaveBalanceDto>(`${this.apiUrl}/my-balance`, { params });
  }

  cancelMyLeave(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }

  getAllLeaves(status?: string): Observable<LeaveRequestDto[]> {
    let params = new HttpParams();
    if (status && status !== 'ALL') {
      params = params.set('status', status);
    }
    return this.http.get<LeaveRequestDto[]>(this.apiUrl, { params });
  }

  getUserBalance(userId: number, year?: number, month?: number): Observable<LeaveBalanceDto> {
    let params = new HttpParams();
    if (year) params = params.set('year', year);
    if (month) params = params.set('month', month);
    return this.http.get<LeaveBalanceDto>(`${this.apiUrl}/balance/${userId}`, { params });
  }

  reviewLeave(id: number, data: LeaveReviewDto): Observable<LeaveRequestDto> {
    return this.http.patch<LeaveRequestDto>(`${this.apiUrl}/${id}/review`, data);
  }
}