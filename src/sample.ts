// A synthetic statement that adds up, so the workflow can be tried without real data.
export async function sampleStatement(): Promise<File> {
  const c = document.createElement('canvas');
  c.width = 1200;
  c.height = 1300;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#111';
  g.strokeStyle = '#999';
  const say = (text: string, x: number, y: number, size = 26, bold = false) => {
    g.font = `${bold ? 'bold ' : ''}${size}px Arial`;
    g.fillText(text, x, y);
  };
  say('Northfield Bank (sample)', 70, 90, 40, true);
  say('Account statement, 1 April 2026 to 30 April 2026', 70, 135);
  say('Beginning balance: $4,200.00', 70, 200);
  say('Ending balance: $5,531.25', 70, 240);
  const table = (title: string, rows: string[][], y: number) => {
    say(title, 70, y, 32, true);
    [['Date', 'Description', 'Amount'], ...rows].forEach((cells, i) => {
      const top = y + 20 + i * 56;
      [[70, 210], [280, 620], [900, 230]].forEach(([x, w], j) => {
        g.strokeRect(x, top, w, 56);
        say(cells[j], x + 14, top + 37, 26, i === 0);
      });
    });
    return y + 20 + (rows.length + 1) * 56 + 80;
  };
  const next = table('Deposits and other credits', [
    ['04/03/26', 'Client payment, invoice 1042', '1,850.00'],
    ['04/11/26', 'Card settlement', '640.50'],
    ['04/24/26', 'Refund from supplier', '275.00'],
  ], 320);
  table('Withdrawals and other debits', [
    ['04/05/26', 'Office rent', '-1,200.00'],
    ['04/14/26', 'Electricity bill', '-89.25'],
    ['04/27/26', 'Software subscription', '-145.00'],
  ], next);
  const blob = await new Promise<Blob>((done) => c.toBlob((b) => done(b!), 'image/png'));
  return new File([blob], 'sample-statement.png', { type: 'image/png' });
}

// Synthetic documents for the other types, so each can be tried without real data.
type Cols = [number, 'l' | 'r'][];

function sheet(width = 1240, height = 1100) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, width, height);
  g.fillStyle = '#111';
  g.strokeStyle = '#999';
  const say = (t: string, x: number, y: number, size = 24, bold = false) => { g.font = `${bold ? 'bold ' : ''}${size}px Arial`; g.fillText(t, x, y); };
  const grid = (x: number, y: number, cols: Cols, rows: string[][]) => rows.forEach((cells, i) => {
    let cx = x;
    cols.forEach(([w, align], j) => {
      g.strokeRect(cx, y + i * 46, w, 46);
      g.font = `${i === 0 ? 'bold ' : ''}21px Arial`;
      g.fillText(cells[j] ?? '', align === 'l' ? cx + 8 : cx + w - 8 - g.measureText(cells[j] ?? '').width, y + i * 46 + 31);
      cx += w;
    });
  });
  const done = (name: string) => new Promise<File>((resolve) => c.toBlob((b) => resolve(new File([b!], name, { type: 'image/png' })), 'image/png'));
  return { say, grid, done };
}

export async function sampleLab(): Promise<File> {
  const { say, grid, done } = sheet(1240, 760);
  say('Meridian Diagnostics (sample)', 60, 60, 34, true);
  say('Patient: Rahul Verma     Patient ID: MD-88213     Age/Sex: 42 Y / Male', 60, 105, 22);
  say('Collected: 12/03/2026     Reported: 13/03/2026     Referred by: Dr. A. Rao', 60, 140, 22);
  say('COMPLETE BLOOD COUNT AND CHEMISTRY', 60, 195, 24, true);
  grid(60, 215, [[360, 'l'], [130, 'r'], [150, 'l'], [240, 'l'], [90, 'l']], [
    ['Test', 'Result', 'Unit', 'Reference Range', 'Flag'],
    ['Hemoglobin', '11.2', 'g/dL', '13.0 - 17.0', 'L'], ['Total WBC Count', '12.5', '10^3/uL', '4.0 - 11.0', ''],
    ['Platelet Count', '250', '10^3/uL', '150 - 410', ''], ['Glucose Fasting', '85', 'mg/dL', '70 - 99', 'H'],
    ['Total Cholesterol', '210', 'mg/dL', '< 200', 'H'], ['Creatinine', '0.9', 'mg/dL', '0.7 - 1.3', ''],
  ]);
  return done('sample-lab-report.png');
}

export async function sampleInvoice(): Promise<File> {
  const { say, grid, done } = sheet(1240, 760);
  say('INVOICE', 60, 70, 44, true);
  say('Northwind Office Supplies (sample)', 60, 120, 26, true);
  say('Invoice No: INV-20481      Date: 2026-03-15      Due: 2026-04-14', 60, 160, 22);
  say('Bill To: Contoso Clinic, 14 Park Road', 60, 195, 22);
  grid(60, 230, [[480, 'l'], [110, 'r'], [160, 'r'], [170, 'r']], [
    ['Description', 'Qty', 'Unit Price', 'Amount'], ['A4 Paper, box of 5 reams', '20', '24.00', '480.00'],
    ['Toner cartridge black', '3', '85.17', '255.51'], ['Stapler heavy duty', '4', '12.50', '50.00'],
  ]);
  [['Subtotal', '785.51'], ['Tax (8%)', '62.84'], ['Total Due', '848.35']].forEach(([l, v], i) => {
    say(l, 650, 510 + i * 38, 22, l === 'Total Due');
    say(v, 1000, 510 + i * 38, 22, l === 'Total Due');
  });
  return done('sample-invoice.png');
}

export async function sampleReceipt(): Promise<File> {
  const { say, done } = sheet(600, 560);
  say('HARBOR PHARMACY (sample)', 90, 50, 26, true);
  say('12 Harbor St  |  2026-11-30 14:22', 110, 90, 18);
  [['Vitamin D3 1000IU', '12.40'], ['Bandages x2', '8.20'], ['Hand cream', '6.99'], ['Cough syrup', '10.45']].forEach(([n, p], i) => {
    say(n, 50, 150 + i * 40, 22);
    say(p, 470, 150 + i * 40, 22);
  });
  [['Subtotal', '38.04'], ['Tax', '3.04'], ['Total', '41.08'], ['Paid by VISA', '41.08']].forEach(([l, v], i) => {
    say(l, 50, 350 + i * 38, 22, l === 'Total');
    say(v, 470, 350 + i * 38, 22, l === 'Total');
  });
  return done('sample-receipt-shop.png');
}

export async function samplePayslip(): Promise<File> {
  const { say, grid, done } = sheet(1240, 900);
  say('Aurora Technologies Ltd - Payslip (sample)', 60, 60, 32, true);
  say('Employee: Priya Nair     Employee ID: E-4471     Pay period: March 2026', 60, 110, 22);
  say('EARNINGS', 60, 170, 24, true);
  grid(60, 190, [[480, 'l'], [200, 'r']], [['Description', 'Amount'], ['Basic Salary', '4,500.00'], ['House Rent Allowance', '1,800.00'], ['Performance Bonus', '700.00']]);
  say('Gross Pay: 7,000.00', 60, 420, 24, true);
  say('DEDUCTIONS', 60, 480, 24, true);
  grid(60, 500, [[480, 'l'], [200, 'r']], [['Description', 'Amount'], ['Income Tax', '820.00'], ['Provident Fund', '540.00'], ['Professional Tax', '200.00']]);
  say('Total Deductions: 1,560.00', 60, 730, 24, true);
  say('Net Pay: 5,440.00', 60, 780, 30, true);
  return done('sample-payslip.png');
}

export const samples: Record<string, () => Promise<File>> = {
  lab_report: sampleLab, invoice: sampleInvoice, receipt: sampleReceipt, payslip: samplePayslip,
};
