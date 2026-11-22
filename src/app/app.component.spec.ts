import { TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { AppComponent } from './app.component';
import { RealtimeSyncService } from './core/services/realtime-sync.service';
import { SecurityService } from './core/services/security.service';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { of } from 'rxjs';

describe('AppComponent', () => {
  beforeEach(async () => {
    const mockRealtimeSync = {
      initRealtimeListeners: jasmine.createSpy('initRealtimeListeners')
    };

    const mockSecurityService = {
      activeApprovalRequest$: of(null),
      verifyPin: jasmine.createSpy('verifyPin').and.returnValue(true)
    };

    await TestBed.configureTestingModule({
      imports: [RouterTestingModule],
      declarations: [AppComponent],
      providers: [
        { provide: RealtimeSyncService, useValue: mockRealtimeSync },
        { provide: SecurityService, useValue: mockSecurityService }
      ],
      schemas: [NO_ERRORS_SCHEMA]
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it(`should have valid app title`, () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app.title).toContain('POS');
  });
});
