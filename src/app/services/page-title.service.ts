import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class PageTitleService {
  // Set the default page title to 'Dashboard'
  public title = new BehaviorSubject<string>('Dashboard');
  
  constructor() { }
  
  setTitle(newTitle: string) {
    this.title.next(newTitle);
  }
}