import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';
import { ToastComponent } from './toast.component';
import { ToastService } from '../../../core/services/toast.service';
import { Toast } from '../../../core/models/toast.model';

describe('ToastComponent', () => {
  let component: ToastComponent;
  let fixture: ComponentFixture<ToastComponent>;
  let toasts$: BehaviorSubject<Toast[]>;
  let toastServiceSpy: jasmine.SpyObj<ToastService>;

  beforeEach(async () => {
    toasts$ = new BehaviorSubject<Toast[]>([]);
    toastServiceSpy = jasmine.createSpyObj('ToastService', ['dismiss'], {
      toasts$: toasts$.asObservable()
    });

    await TestBed.configureTestingModule({
      declarations: [ToastComponent],
      providers: [{ provide: ToastService, useValue: toastServiceSpy }]
    }).compileComponents();

    fixture = TestBed.createComponent(ToastComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
  });

  it('should create and render zero toasts when stream is empty (-ve)', () => {
    expect(component).toBeTruthy();
    const items = fixture.nativeElement.querySelectorAll('.toast-item');
    expect(items.length).toBe(0);
  });

  it('should render toasts with optional title and message (+ve)', () => {
    toasts$.next([
      { id: 't1', type: 'success', title: 'Saved', message: 'Order confirmed', durationMs: 3000 },
      { id: 't2', type: 'error', message: 'Network unavailable', durationMs: 5000 }
    ]);
    fixture.detectChanges();

    const items = fixture.nativeElement.querySelectorAll('.toast-item');
    expect(items.length).toBe(2);
    expect(items[0].classList).toContain('toast-success');
    expect(items[0].querySelector('.toast-title')?.textContent).toContain('Saved');
    expect(items[0].querySelector('.toast-message')?.textContent).toContain('Order confirmed');

    expect(items[1].classList).toContain('toast-error');
    expect(items[1].querySelector('.toast-title')).toBeNull();
    expect(items[1].querySelector('.toast-message')?.textContent).toContain('Network unavailable');
  });

  it('should map toast types to Remix icons and default to info icon for unknown types', () => {
    expect(component.getIcon('success')).toBe('ri-checkbox-circle-fill');
    expect(component.getIcon('error')).toBe('ri-error-warning-fill');
    expect(component.getIcon('warning')).toBe('ri-alert-fill');
    expect(component.getIcon('info')).toBe('ri-information-fill');
    expect(component.getIcon('unknown-type')).toBe('ri-information-fill');
  });

  it('should dismiss toast via component method, item click, and close button without double firing', () => {
    const toast: Toast = { id: 't-dismiss', type: 'warning', message: 'Low stock', durationMs: 3000 };
    toasts$.next([toast]);
    fixture.detectChanges();

    // Close button click stops propagation so dismiss is called once
    const closeBtn = fixture.nativeElement.querySelector('.toast-close-btn') as HTMLButtonElement;
    expect(closeBtn).toBeTruthy();
    closeBtn.click();
    expect(toastServiceSpy.dismiss).toHaveBeenCalledTimes(1);
    expect(toastServiceSpy.dismiss).toHaveBeenCalledWith('t-dismiss');

    // Direct item click
    const item = fixture.nativeElement.querySelector('.toast-item') as HTMLElement;
    item.click();
    expect(toastServiceSpy.dismiss).toHaveBeenCalledTimes(2);
  });
});
