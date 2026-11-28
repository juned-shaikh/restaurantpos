import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ToastService } from './toast.service';
import { Toast } from '../models/toast.model';

describe('ToastService (Notification Queue & Auto-Dismiss)', () => {
  let service: ToastService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [ToastService] });
    service = TestBed.inject(ToastService);
  });

  it('should ignore empty messages and show success/error/warning/info toasts with defaults', () => {
    let list: Toast[] = [];
    service.toasts$.subscribe(t => list = t);

    service.show('');
    expect(list.length).toBe(0);

    service.success('Saved');
    service.error('Failed');
    service.warning('Careful');
    service.info('Heads up');

    expect(list.length).toBe(4);
    expect(list.map(t => t.type)).toEqual(['success', 'error', 'warning', 'info']);
    expect(list[0].title).toBe('Success');
    expect(list[1].title).toBe('Notice');
  });

  it('should cap visible toasts at 5 and support manual dismiss and clearAll', () => {
    let list: Toast[] = [];
    service.toasts$.subscribe(t => list = t);

    for (let i = 1; i <= 7; i++) {
      service.show(`Msg ${i}`, 'info', 'Title', 0); // duration 0 disables auto-dismiss
    }

    expect(list.length).toBe(5);
    expect(list[0].message).toBe('Msg 3');
    expect(list[4].message).toBe('Msg 7');

    // Dismiss specific toast
    service.dismiss(list[0].id);
    expect(list.length).toBe(4);
    expect(list.some(t => t.message === 'Msg 3')).toBeFalse();

    // Dismiss non-existent id is safe no-op
    service.dismiss('non-existent-id');
    expect(list.length).toBe(4);

    service.clearAll();
    expect(list.length).toBe(0);
  });

  it('should auto-dismiss toast after durationMs expires', fakeAsync(() => {
    let list: Toast[] = [];
    service.toasts$.subscribe(t => list = t);

    service.show('Auto vanish', 'info', 'Info', 1500);
    expect(list.length).toBe(1);

    tick(1499);
    expect(list.length).toBe(1);

    tick(1);
    expect(list.length).toBe(0);
  }));
});
