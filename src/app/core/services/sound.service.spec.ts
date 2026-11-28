import { TestBed } from '@angular/core/testing';
import { SoundService } from './sound.service';

describe('SoundService (Web Audio API Chimes & Autoplay Guards)', () => {
  let service: SoundService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [SoundService] });
    service = TestBed.inject(SoundService);
  });

  it('should synthesize KOT chime, Call Waiter alert, and Payment Success bell when AudioContext exists', () => {
    const oscMock = {
      type: 'sine',
      frequency: {
        setValueAtTime: jasmine.createSpy('setValueAtTime'),
        exponentialRampToValueAtTime: jasmine.createSpy('exponentialRampToValueAtTime')
      },
      connect: jasmine.createSpy('connect'),
      start: jasmine.createSpy('start'),
      stop: jasmine.createSpy('stop')
    };
    const gainMock = {
      gain: {
        setValueAtTime: jasmine.createSpy('setValueAtTime'),
        exponentialRampToValueAtTime: jasmine.createSpy('exponentialRampToValueAtTime')
      },
      connect: jasmine.createSpy('connect')
    };
    const ctxMock: any = {
      state: 'suspended',
      currentTime: 10,
      destination: {},
      resume: jasmine.createSpy('resume'),
      createOscillator: jasmine.createSpy('createOscillator').and.returnValue(oscMock),
      createGain: jasmine.createSpy('createGain').and.returnValue(gainMock)
    };
    (service as any).audioCtx = ctxMock;

    service.playNewKotChime();
    expect(ctxMock.resume).toHaveBeenCalled();
    expect(oscMock.start).toHaveBeenCalledTimes(1);

    service.playCallWaiterAlert();
    expect(oscMock.start).toHaveBeenCalledTimes(4); // +3 tones

    service.playOrderReadyAlert();
    expect(oscMock.start).toHaveBeenCalledTimes(7); // +3 tones (G4, C5, E5 order-ready chime)

    service.playPaymentSuccess();
    expect(oscMock.start).toHaveBeenCalledTimes(8);
  });

  it('should fail silently without throwing when AudioContext is unavailable or throws', () => {
    const origAudioCtx = (window as any).AudioContext;
    const origWebkitCtx = (window as any).webkitAudioContext;

    (window as any).AudioContext = undefined;
    (window as any).webkitAudioContext = undefined;
    (service as any).audioCtx = null;

    expect(() => service.playNewKotChime()).not.toThrow();
    expect(() => service.playCallWaiterAlert()).not.toThrow();
    expect(() => service.playPaymentSuccess()).not.toThrow();
    expect(() => service.playOrderReadyAlert()).not.toThrow();

    // Throwing AudioContext
    (service as any).audioCtx = {
      state: 'running',
      createOscillator: () => { throw new Error('Audio policy blocked'); }
    };
    expect(() => service.playNewKotChime()).not.toThrow();
    expect(() => service.playCallWaiterAlert()).not.toThrow();
    expect(() => service.playPaymentSuccess()).not.toThrow();
    expect(() => service.playOrderReadyAlert()).not.toThrow();

    (window as any).AudioContext = origAudioCtx;
    (window as any).webkitAudioContext = origWebkitCtx;
  });
});
