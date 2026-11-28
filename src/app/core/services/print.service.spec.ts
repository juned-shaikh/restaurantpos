import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { PrintService } from './print.service';
import { QrCodeService } from './qr-code.service';
import { Order } from '../models/order.model';
import { KotTicket } from '../models/kds.model';
import { Branch } from '../models/tenant.model';

describe('PrintService (80mm/58mm Thermal Printing, Tent Cards & Bluetooth ESC/POS)', () => {
  let service: PrintService;
  let mockQrCodeService: any;

  const mockBranch: Branch = {
    id: 'br-1',
    organization_id: 'org-1',
    name: 'Royal Bistro',
    code: 'RB-01',
    address: 'MG Road',
    city: 'Mumbai',
    state: 'MH',
    postal_code: '400001',
    phone: '9820012345',
    email: 'bistro@test.com',
    gstin: '27AAAAA0000A1Z5',
    tax_regime: 'INDIA_GST',
    is_tax_inclusive: false,
    default_cgst_pct: 2.5,
    default_sgst_pct: 2.5,
    upi_vpa: 'royal@upi',
    upi_payee_name: 'Royal Bistro',
    currency: 'INR',
    currency_symbol: '₹',
    timezone: 'Asia/Kolkata',
    feature_flags: {
      enable_tables: true,
      enable_kds: true,
      enable_inventory: true,
      enable_staff: true,
      enable_crm: true,
      enable_qr: true,
      enable_accounting: true
    },
    is_active: true,
    created_at: '2026-01-01T00:00:00Z'
  };

  const mockOrder: Order = {
    id: 'ord-1',
    organization_id: 'org-1',
    branch_id: 'br-1',
    order_number: 'ORD-101',
    order_type: 'DINE_IN',
    table_number: 'T-05',
    status: 'IN_KITCHEN',
    items: [
      {
        menu_item_id: 'm-1',
        name: 'Espresso',
        quantity: 2,
        unit_price: 120,
        total_price: 240,
        modifiers: [{ name: 'Extra Shot', price_adjustment: 40 }],
        notes: 'Hot'
      }
    ],
    subtotal: 240,
    discount_pct: 10,
    discount_amount: 24,
    taxable_amount: 216,
    cgst_amount: 5.4,
    sgst_amount: 5.4,
    round_off: 0.2,
    total_amount: 227,
    is_settled: false,
    created_at: '2026-06-15T12:00:00Z'
  };

  beforeEach(() => {
    const existing = document.getElementById('pos-silent-thermal-printer-frame');
    if (existing) existing.remove();

    mockQrCodeService = {
      generateDataUrl: jasmine.createSpy('generateDataUrl').and.returnValue(Promise.resolve('data:image/png;base64,PRINTQR'))
    };

    TestBed.configureTestingModule({
      providers: [
        PrintService,
        { provide: QrCodeService, useValue: mockQrCodeService }
      ]
    });
    service = TestBed.inject(PrintService);
  });

  afterEach(() => {
    const existing = document.getElementById('pos-silent-thermal-printer-frame');
    if (existing) existing.remove();
  });

  it('should render proforma and tax invoice HTML into hidden iframe and trigger print', async () => {
    await service.printOrderReceipt(mockOrder, mockBranch, true, 58);

    const iframe = document.getElementById('pos-silent-thermal-printer-frame') as HTMLIFrameElement;
    expect(iframe).toBeTruthy();
    const html = iframe.contentWindow?.document.body.innerHTML || '';
    expect(html).toContain('ESTIMATE / RUNNING BILL');
    expect(html).toContain('ORD-101');
    expect(html).toContain('data:image/png;base64,PRINTQR');

    // QR error falls back cleanly without rejecting
    mockQrCodeService.generateDataUrl.and.returnValue(Promise.reject(new Error('QR error')));
    await service.printOrderReceipt({ ...mockOrder, is_settled: true, payments: [{ order_id: 'ord-1', payment_mode: 'UPI', amount: 227 }] }, mockBranch, false, 80);
    const settledHtml = iframe.contentWindow?.document.body.innerHTML || '';
    expect(settledHtml).toContain('TAX INVOICE');
    expect(settledHtml).toContain('PAYMENT RECEIVED IN FULL');
  });

  it('should print KOT ticket with reprint banner when isReprint=true', fakeAsync(() => {
    const kot: KotTicket = {
      id: 'kot-1',
      organization_id: 'org-1',
      branch_id: 'br-1',
      order_id: 'ord-1',
      order_number: 'ORD-101',
      kot_number: 'KOT-101',
      kitchen_station_name: 'Coffee Bar',
      table_number: 'T-05',
      order_type: 'DINE_IN',
      status: 'PENDING',
      items: [
        { id: 'ki-1', kot_ticket_id: 'kot-1', order_item_id: 'oi-1', menu_item_id: 'm-1', name: 'Latte', quantity: 1, modifiers_summary: 'Oat Milk', notes: 'Extra hot', is_struck_through: false, created_at: '2026-06-15T12:00:00Z' }
      ],
      created_at: '2026-06-15T12:00:00Z'
    };

    service.printKotTicket(kot, true);
    const iframe = document.getElementById('pos-silent-thermal-printer-frame') as HTMLIFrameElement;
    const printSpy = spyOn(iframe.contentWindow!, 'print');
    tick(200);

    expect(iframe.contentWindow?.document.body.innerHTML).toContain('DUPLICATE / REPRINT');
    expect(iframe.contentWindow?.document.body.innerHTML).toContain('CHEF NOTE: Extra hot');
    expect(printSpy).toHaveBeenCalled();
  }));

  it('should print table tent card and convert non-data URLs via QrCodeService', async () => {
    await service.printTableTentCard('T-09', 'https://pos.app/qr-order?table=T-09', 'Royal Bistro');
    expect(mockQrCodeService.generateDataUrl).toHaveBeenCalledWith('https://pos.app/qr-order?table=T-09', { width: 250, margin: 1 });

    const iframe = document.getElementById('pos-silent-thermal-printer-frame') as HTMLIFrameElement;
    expect(iframe.contentWindow?.document.body.innerHTML).toContain('Table T-09');
  });

  it('should handle Web Bluetooth ESC/POS printing when characteristic is bound and recover on write errors', async () => {
    const writeSpy = jasmine.createSpy('writeValueWithoutResponse').and.returnValue(Promise.resolve());
    (service as any).bluetoothCharacteristic = { writeValueWithoutResponse: writeSpy };
    service.connectedPrinterName = 'Thermal-58';

    const ok = await service.printOrderViaBluetooth(mockOrder, mockBranch);
    expect(ok.success).toBeTrue();
    expect(writeSpy).toHaveBeenCalled();

    // Write failure clears characteristic and returns error
    writeSpy.and.returnValue(Promise.reject(new Error('Disconnected')));
    const fail = await service.printOrderViaBluetooth(mockOrder, mockBranch);
    expect(fail.success).toBeFalse();
    expect(fail.message).toContain('Disconnected');
    expect((service as any).bluetoothCharacteristic).toBeNull();
  });

  it('should return error when Web Bluetooth is unsupported during pairing', async () => {
    spyOn(service, 'isWebBluetoothSupported').and.returnValue(false);
    const res = await service.pairBluetoothThermalPrinter();
    expect(res.success).toBeFalse();
    expect(res.error).toContain('Web Bluetooth is not supported');
  });
});
