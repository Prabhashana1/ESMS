import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface AttendanceDto {
  id: number;
  userId: number;
  fullName: string;
  username: string;
  designation: string;
  date: string;
  checkInTime: string | null;
  checkOutTime: string | null;
  checkInLatitude?: number | null;
  checkInLongitude?: number | null;
  checkOutLatitude?: number | null;
  checkOutLongitude?: number | null;
  workingHours: number;
  overtimeHours: number;
  status: 'ON_TIME' | 'LATE' | 'HALF_DAY' | 'ABSENT' | 'ON_LEAVE' | 'HOLIDAY' | string;
  locationValid: boolean;
}

export interface ShopHolidayRequestDto {
  startDate: string;
  endDate: string;
}

export interface AttendancePunchRequestDto {
  latitude: number;
  longitude: number;
}

export interface ManualAttendanceRequestDto {
  userId: number;
  date: string;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  status?: string;
}

export interface ShopLocationDto {
  id: number;
  shopName: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  updatedAt: string;
}

export interface ShopLocationRequestDto {
  shopName: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
}

@Injectable({
  providedIn: 'root'
})
export class AttendanceService {

  private readonly apiUrl = 'http://localhost:8080/api/v1/attendance';
  private readonly shopLocationUrl = 'http://localhost:8080/api/v1/shop-location';

  constructor(private http: HttpClient) { }

  // --- Attendance ---

  checkIn(coords: AttendancePunchRequestDto): Observable<AttendanceDto> {
    return this.http.post<AttendanceDto>(`${this.apiUrl}/check-in`, coords);
  }

  checkOut(coords: AttendancePunchRequestDto): Observable<AttendanceDto> {
    return this.http.post<AttendanceDto>(`${this.apiUrl}/check-out`, coords);
  }

  getTodayAttendance(): Observable<AttendanceDto | null> {
    return this.http.get<AttendanceDto | null>(`${this.apiUrl}/today`);
  }

  getMyMonthlyHistory(year: number, month: number): Observable<AttendanceDto[]> {
    const params = new HttpParams().set('year', year).set('month', month);
    return this.http.get<AttendanceDto[]>(`${this.apiUrl}/my-history`, { params });
  }

  getDailyAttendance(date: string): Observable<AttendanceDto[]> {
    const params = new HttpParams().set('date', date);
    return this.http.get<AttendanceDto[]>(`${this.apiUrl}/daily`, { params });
  }

  getUserMonthlyHistory(userId: number, year: number, month: number): Observable<AttendanceDto[]> {
    const params = new HttpParams().set('year', year).set('month', month);
    return this.http.get<AttendanceDto[]>(`${this.apiUrl}/user/${userId}`, { params });
  }

  manualMark(payload: ManualAttendanceRequestDto): Observable<AttendanceDto> {
    return this.http.post<AttendanceDto>(`${this.apiUrl}/manual`, payload);
  }

  // --- Shop Geo-Fence Location ---

  getShopLocation(): Observable<ShopLocationDto | null> {
    return this.http.get<ShopLocationDto | null>(this.shopLocationUrl);
  }

  saveShopLocation(payload: ShopLocationRequestDto): Observable<ShopLocationDto> {
    return this.http.put<ShopLocationDto>(this.shopLocationUrl, payload);
  }

    markShopHoliday(payload: ShopHolidayRequestDto): Observable<{ message: string; markedRecords: number }> {
    return this.http.post<{ message: string; markedRecords: number }>(`${this.apiUrl}/shop-holiday`, payload);
  }

  
}