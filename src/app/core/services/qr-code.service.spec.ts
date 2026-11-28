import { TestBed } from '@angular/core/testing';
import { QrCodeService } from './qr-code.service';

describe('QrCodeService (Offline QR DataURL & SVG Generation)', () => {
  let service: QrCodeService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [QrCodeService] });
    service = TestBed.inject(QrCodeService);
  });

  it('should return empty string for empty input in generateDataUrl and generateSvg', async () => {
    expect(await service.generateDataUrl('')).toBe('');
    expect(await service.generateSvg('')).toBe('');
  });

  it('should generate PNG data URL and SVG markup for valid input and custom options', async () => {
    const dataUrl = await service.generateDataUrl('upi://pay?pa=cafe@upi&am=100.00', {
      width: 180,
      margin: 2,
      darkColor: '#111111',
      lightColor: '#FFFFFF'
    });
    expect(dataUrl).toContain('data:image/png;base64,');

    const svg = await service.generateSvg('https://example.com/menu', { width: 160, margin: 0 });
    expect(svg).toContain('<svg');
  });
});
