import { TestBed } from '@angular/core/testing';
import { UiService } from './ui.service';

describe('UiService (Sidebar Drawer State)', () => {
  let service: UiService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [UiService] });
    service = TestBed.inject(UiService);
  });

  it('should initialize with sidebar closed', () => {
    expect(service).toBeTruthy();
    expect(service.isSidebarOpen).toBeFalse();
  });

  it('should open, close, and toggle sidebar state and emit via sidebarOpen$', () => {
    const emissions: boolean[] = [];
    const sub = service.sidebarOpen$.subscribe(val => emissions.push(val));

    service.openSidebar();
    expect(service.isSidebarOpen).toBeTrue();

    // Idempotent open/close
    service.openSidebar();
    expect(service.isSidebarOpen).toBeTrue();

    service.closeSidebar();
    expect(service.isSidebarOpen).toBeFalse();

    service.toggleSidebar();
    expect(service.isSidebarOpen).toBeTrue();
    service.toggleSidebar();
    expect(service.isSidebarOpen).toBeFalse();

    expect(emissions).toEqual([false, true, true, false, true, false]);
    sub.unsubscribe();
  });
});
