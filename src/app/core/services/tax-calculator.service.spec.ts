import { TestBed } from '@angular/core/testing';
import { TaxCalculatorService } from './tax-calculator.service';

describe('TaxCalculatorService (Financial & Tax Math Engine)', () => {
  let service: TaxCalculatorService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [TaxCalculatorService]
    });
    service = TestBed.inject(TaxCalculatorService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('GST Tax Calculation (Exclusive 5% GST: 2.5% CGST + 2.5% SGST)', () => {
    it('should compute exact 5% GST and rounding on clean amount', () => {
      const result = service.calculateTax(1000, 0, 2.5, 2.5, false);

      expect(result.subtotal).toBe(1000);
      expect(result.discountAmount).toBe(0);
      expect(result.taxableAmount).toBe(1000);
      expect(result.cgstAmount).toBe(25);
      expect(result.sgstAmount).toBe(25);
      expect(result.totalTax).toBe(50);
      expect(result.grandTotal).toBe(1050);
      expect(result.roundOff).toBe(0);
    });

    it('should apply discount before computing taxes', () => {
      const result = service.calculateTax(1000, 10, 2.5, 2.5, false);

      expect(result.subtotal).toBe(1000);
      expect(result.discountAmount).toBe(100);
      expect(result.taxableAmount).toBe(900);
      expect(result.cgstAmount).toBe(22.5);
      expect(result.sgstAmount).toBe(22.5);
      expect(result.totalTax).toBe(45);
      expect(result.grandTotal).toBe(945);
    });

    it('should correctly handle rounding off for fractional paisa totals', () => {
      const result = service.calculateTax(333, 0, 2.5, 2.5, false);

      expect(result.grandTotal).toBe(350);
      expect(result.roundOff).toBe(0.36);
    });

    it('should handle zero subtotal, 100% discount, over-100% discount clamp, and 0% tax edge cases', () => {
      const zeroRes = service.calculateTax(0, 10, 2.5, 2.5, false);
      expect(zeroRes.taxableAmount).toBe(0);
      expect(zeroRes.grandTotal).toBe(0);

      const fullDisc = service.calculateTax(500, 150, 2.5, 2.5, false);
      expect(fullDisc.taxableAmount).toBe(0);
      expect(fullDisc.totalTax).toBe(0);
      expect(fullDisc.grandTotal).toBe(0);

      const noTax = service.calculateTax(200, 0, 0, 0, false);
      expect(noTax.totalTax).toBe(0);
      expect(noTax.grandTotal).toBe(200);
    });
  });

  describe('Inclusive Tax Calculation', () => {
    it('should extract back-calculated taxes accurately when prices include GST', () => {
      const result = service.calculateTax(105, 0, 2.5, 2.5, true);

      expect(result.taxableAmount).toBe(100);
      expect(result.cgstAmount).toBe(2.5);
      expect(result.sgstAmount).toBe(2.5);
      expect(result.grandTotal).toBe(105);
    });

    it('should handle inclusive calculation with discount and custom composite rate', () => {
      const result = service.calculateTax(210, 50, 5, 0, true);
      expect(result.discountAmount).toBe(105);
      expect(result.taxableAmount).toBe(100);
      expect(result.cgstAmount).toBe(5);
      expect(result.sgstAmount).toBe(0);
      expect(result.grandTotal).toBe(105);
    });
  });

  describe('UPI Intent String Generator', () => {
    it('should generate valid NPCI UPI intent URI formatted for Dynamic QR codes and trim whitespace', () => {
      const upiUri = service.generateUpiIntentString('  cafe@upi  ', '  Urban Cafe  ', 450.5, 'ORD-101');

      expect(upiUri).toContain('upi://pay?');
      expect(upiUri).toContain('pa=cafe%40upi');
      expect(upiUri).toContain('pn=Urban%20Cafe');
      expect(upiUri).toContain('am=450.50');
      expect(upiUri).toContain('cu=INR');
      expect(upiUri).toContain('tn=Order%20ORD-101');
    });
  });
});
