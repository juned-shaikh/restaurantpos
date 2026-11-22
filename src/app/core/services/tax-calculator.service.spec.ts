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
      // Subtotal = 1000, 0% discount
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
      // Subtotal = 1000, 10% discount -> 900 taxable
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
      // Subtotal = 333, 2.5% CGST = 8.325 -> 8.33, SGST = 8.33. Total = 349.66 -> Rounded = 350, roundOff = +0.34
      const result = service.calculateTax(333, 0, 2.5, 2.5, false);

      expect(result.grandTotal).toBe(350);
      expect(result.roundOff).toBe(0.34);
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
  });

  describe('UPI Intent String Generator', () => {
    it('should generate valid NPCI UPI intent URI formatted for Dynamic QR codes', () => {
      const upiUri = service.generateUpiIntentString('cafe@upi', 'Urban Cafe', 450.50, 'ORD-101');

      expect(upiUri).toContain('upi://pay?');
      expect(upiUri).toContain('pa=cafe%40upi');
      expect(upiUri).toContain('pn=Urban%20Cafe');
      expect(upiUri).toContain('am=450.50');
      expect(upiUri).toContain('cu=INR');
      expect(upiUri).toContain('tn=Order%20ORD-101');
    });
  });
});
