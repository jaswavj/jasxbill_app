import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import companyLogo from '../../../assets/images/companylogo.png';

const NAVY: [number, number, number] = [15, 76, 129];
const INK: [number, number, number] = [27, 42, 58];
const MUTED: [number, number, number] = [94, 109, 123];
const LINE: [number, number, number] = [210, 220, 228];
const BAND: [number, number, number] = [244, 248, 252];
const LEFT = 12;
const RIGHT = 198;
const PAGE_W = 210;
const PAGE_H = 297;

const nz = (v?: string | null) => {
  const t = String(v || '').trim();
  return !t || t === '-' ? '' : t;
};

const money = (v?: number) =>
  Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const qty = (v?: number) =>
  Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 3 });

const safeName = (v?: string) =>
  String(v || 'bill').replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '') || 'bill';

const loadLogo = async (): Promise<string | null> => {
  try {
    const res = await fetch(companyLogo);
    const blob = await res.blob();
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
};

const drawFooter = (doc: jsPDF, page: number, pages: number) => {
  doc.setDrawColor(...LINE);
  doc.setLineWidth(0.3);
  doc.line(LEFT, PAGE_H - 12, RIGHT, PAGE_H - 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...MUTED);
  doc.text('Powered by JASXBILL  |  Smart Billing Software  |  8667214152', LEFT, PAGE_H - 7);
  doc.text(`Page ${page} of ${pages}`, RIGHT, PAGE_H - 7, { align: 'right' });
};

export async function downloadBillPdf(bill: any) {
  const isTax = Number(bill?.isTaxBill ?? 1) === 1;
  const title = nz(bill?.docTitle) || (isTax ? 'Tax Invoice' : 'Sales Invoice');
  const noLabel = nz(bill?.docNoLabel) || 'Invoice No.';
  const shop = nz(bill?.companyName) || 'Shop';
  const logo = await loadLogo();
  const items: any[] = bill?.items || [];

  const doc = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4' });
  doc.setProperties({
    title: `${title} ${bill?.billDisplay || ''}`.trim(),
    author: shop,
    creator: 'JASXBILL',
  });

  if (logo) {
    doc.addImage(logo, 'PNG', LEFT, 10, 18, 18);
  }

  const textX = logo ? LEFT + 22 : LEFT;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(...NAVY);
  doc.text(shop, textX, 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...INK);
  const addressLines = nz(bill?.companyAddress).split(/\r?\n/).map((s: string) => s.trim()).filter(Boolean);
  let y = 21;
  addressLines.forEach((line: string) => {
    doc.splitTextToSize(line, 110).forEach((wrap: string) => {
      doc.text(wrap, textX, y);
      y += 4;
    });
  });
  if (isTax && nz(bill?.companyGstin)) {
    doc.setFont('helvetica', 'bold');
    doc.text(`GSTIN: ${bill.companyGstin}`, textX, y);
    y += 4;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...NAVY);
  doc.text(title.toUpperCase(), RIGHT, 16, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...INK);
  const meta = [
    `${noLabel}: ${nz(bill?.billDisplay) || '-'}`,
    `Date: ${nz(bill?.date) || '-'}`,
    `Time: ${nz(bill?.time) || '-'}`,
    nz(bill?.billerName) ? `Biller: ${bill.billerName}` : '',
    isTax ? 'Place of Supply: Tamil Nadu' : '',
  ].filter(Boolean);
  meta.forEach((line, i) => doc.text(line, RIGHT, 22 + i * 4.2, { align: 'right' }));

  const headerBottom = Math.max(y, 22 + meta.length * 4.2) + 4;
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.6);
  doc.line(LEFT, headerBottom, RIGHT, headerBottom);

  const boxTop = headerBottom + 4;
  const boxH = 28;
  const mid = (LEFT + RIGHT) / 2;
  doc.setFillColor(...BAND);
  doc.setDrawColor(...LINE);
  doc.setLineWidth(0.3);
  doc.rect(LEFT, boxTop, mid - LEFT - 2, boxH, 'FD');
  doc.rect(mid + 2, boxTop, RIGHT - mid - 2, boxH, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...NAVY);
  doc.text('BILL TO', LEFT + 3, boxTop + 5);
  doc.text('INVOICE DETAILS', mid + 5, boxTop + 5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...INK);
  doc.text(nz(bill?.customerName) || 'Walk-in', LEFT + 3, boxTop + 11);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  const custBits = [
    nz(bill?.customerPhone) ? `Ph: ${bill.customerPhone}` : '',
    nz(bill?.customerAddress),
    isTax && nz(bill?.customerGstin) ? `GSTIN: ${bill.customerGstin}` : '',
  ].filter(Boolean);
  let cy = boxTop + 16;
  custBits.forEach((line) => {
    doc.splitTextToSize(line, mid - LEFT - 8).slice(0, 2).forEach((wrap: string) => {
      if (cy < boxTop + boxH - 2) {
        doc.text(wrap, LEFT + 3, cy);
        cy += 3.6;
      }
    });
  });

  doc.setFontSize(8.5);
  const invBits = [
    `${noLabel}: ${nz(bill?.billDisplay) || '-'}`,
    `Date: ${nz(bill?.date) || '-'}`,
    `Time: ${nz(bill?.time) || '-'}`,
  ];
  invBits.forEach((line, i) => doc.text(line, mid + 5, boxTop + 11 + i * 4.2));

  let taxable = 0;
  let cgst = 0;
  let sgst = 0;
  let qtyTotal = 0;
  let amount = 0;
  let itemDisc = 0;
  const body = items.map((item, i) => {
    const gstPer = Number(item.gst || 0);
    const total = Number(item.total || 0);
    const taxAmt = gstPer > 0 ? total / (1 + gstPer / 100) : total;
    const gstAmt = total - taxAmt;
    const name = item.categoryName ? `${item.categoryName} - ${item.name}` : (item.name || '');
    qtyTotal += Number(item.qty || 0);
    amount += total;
    itemDisc += Number(item.discount || 0);
    taxable += taxAmt;
    cgst += gstAmt / 2;
    sgst += gstAmt / 2;
    if (isTax) {
      return [
        String(i + 1),
        name,
        item.hsn || '',
        money(item.price),
        `${qty(item.qty)}${item.unitName ? ` ${item.unitName}` : ''}`,
        money(taxAmt),
        money(gstAmt / 2),
        money(gstAmt / 2),
        money(total),
      ];
    }
    return [
      String(i + 1),
      name,
      money(item.price),
      `${qty(item.qty)}${item.unitName ? ` ${item.unitName}` : ''}`,
      money(total),
    ];
  });

  const head = isTax
    ? [['#', 'Item name', 'HSN', 'Price', 'Qty', 'Taxable', 'CGST', 'SGST', 'Amount']]
    : [['#', 'Item name', 'Price', 'Qty', 'Amount']];
  const widths = isTax
    ? { 0: 8, 1: 52, 2: 16, 3: 18, 4: 16, 5: 18, 6: 18, 7: 18, 8: 20 }
    : { 0: 10, 1: 96, 2: 26, 3: 22, 4: 32 };

  autoTable(doc, {
    startY: boxTop + boxH + 4,
    head,
    body: body.length
      ? body
      : [isTax ? ['', 'No line items.', '', '', '', '', '', '', ''] : ['', 'No line items.', '', '', '']],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      textColor: INK,
      lineColor: LINE,
      lineWidth: 0.2,
      cellPadding: 1.6,
      valign: 'middle',
    },
    headStyles: {
      fillColor: NAVY,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
    },
    columnStyles: isTax
      ? {
          0: { cellWidth: widths[0], halign: 'center' },
          1: { cellWidth: widths[1], halign: 'left' },
          2: { cellWidth: widths[2], halign: 'center' },
          3: { cellWidth: widths[3], halign: 'right' },
          4: { cellWidth: widths[4], halign: 'center' },
          5: { cellWidth: widths[5], halign: 'right' },
          6: { cellWidth: widths[6], halign: 'right' },
          7: { cellWidth: widths[7], halign: 'right' },
          8: { cellWidth: widths[8], halign: 'right', fontStyle: 'bold' },
        }
      : {
          0: { cellWidth: widths[0], halign: 'center' },
          1: { cellWidth: widths[1] },
          2: { cellWidth: widths[2], halign: 'right' },
          3: { cellWidth: widths[3], halign: 'center' },
          4: { cellWidth: widths[4], halign: 'right', fontStyle: 'bold' },
        },
    margin: { left: LEFT, right: PAGE_W - RIGHT, top: 16, bottom: 16 },
    willDrawPage: (hook) => {
      if (hook.pageNumber < 2) return;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(...NAVY);
      doc.text(`${shop}  •  ${title} ${nz(bill?.billDisplay)}`.trim(), LEFT, 10);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...MUTED);
      doc.text(`${nz(bill?.date)} ${nz(bill?.time)}`.trim(), RIGHT, 10, { align: 'right' });
    },
  });

  const extra = Number(bill?.extraDiscount || 0);
  const exch = Number(bill?.exchangePointUsed || 0);
  const loyaltyUsed = Number(bill?.loyaltyPointUsed || 0);
  const payable = Number(bill?.payable ?? amount - extra - exch - loyaltyUsed);
  const paid = Number(bill?.paid || 0);
  const balance = Number(bill?.balance || 0);
  const oldBalance = Number(bill?.oldBalance || 0);
  const finalBalance = Number(bill?.finalBalance || 0);

  const totals: Array<[string, string, boolean?]> = [
    ['Sub Total', `Rs. ${money(amount + itemDisc)}`],
  ];
  if (itemDisc > 0.001) totals.push(['Item Discount', `- Rs. ${money(itemDisc)}`]);
  if (extra > 0.001) totals.push(['Extra Discount', `- Rs. ${money(extra)}`]);
  if (exch > 0.001) totals.push(['Exchange Point', `- Rs. ${money(exch)}`]);
  if (loyaltyUsed > 0.001) totals.push(['Loyalty', `- Rs. ${money(loyaltyUsed)}`]);
  if (isTax) {
    totals.push(['Taxable', `Rs. ${money(taxable)}`]);
    totals.push(['CGST', `Rs. ${money(cgst)}`]);
    totals.push(['SGST', `Rs. ${money(sgst)}`]);
  }
  totals.push(['Total', `Rs. ${money(payable)}`, true]);
  totals.push(['Paid', `Rs. ${money(paid)}`]);
  totals.push(['Balance', `Rs. ${money(balance)}`, balance > 0.001]);
  if (oldBalance > 0.001 || finalBalance > 0.001) {
    totals.push(['Old Balance', `Rs. ${money(oldBalance)}`]);
    totals.push(['Final Balance', `Rs. ${money(finalBalance)}`, true]);
  }

  const tableEnd = () => {
    const last = (doc as any).lastAutoTable || (doc as any).getLastAutoTable?.();
    return Number(last?.finalY || 0);
  };
  let afterY = (tableEnd() || boxTop + boxH + 10) + 6;
  const totalsH = 8 + totals.length * 5.4 + 6;
  if (afterY + totalsH + 28 > PAGE_H - 16) {
    doc.addPage();
    afterY = 16;
  }

  if (isTax) {
    doc.setFillColor(...BAND);
    doc.rect(LEFT, afterY, 88, 8 + 4 * 5.2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...NAVY);
    doc.text('TAX DETAILS', LEFT + 3, afterY + 5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...INK);
    [
      ['Taxable', money(taxable)],
      ['CGST', money(cgst)],
      ['SGST', money(sgst)],
      ['Total GST', money(cgst + sgst)],
    ].forEach(([k, v], i) => {
      doc.text(k, LEFT + 3, afterY + 11 + i * 5);
      doc.text(`Rs. ${v}`, LEFT + 84, afterY + 11 + i * 5, { align: 'right' });
    });
  }

  const tX = 118;
  const tW = RIGHT - tX;
  doc.setFillColor(...BAND);
  doc.rect(tX, afterY, tW, 6 + totals.length * 5.4, 'F');
  totals.forEach(([label, value, strong], i) => {
    const rowY = afterY + 5.5 + i * 5.4;
    doc.setFont('helvetica', strong ? 'bold' : 'normal');
    doc.setFontSize(strong ? 9 : 8);
    doc.setTextColor(...(strong ? NAVY : INK));
    doc.text(label, tX + 3, rowY);
    doc.text(value, RIGHT - 3, rowY, { align: 'right' });
  });

  afterY += Math.max(isTax ? 32 : 0, 8 + totals.length * 5.4) + 6;

  const words = nz(bill?.amountInWords);
  if (words) {
    if (afterY + 14 > PAGE_H - 16) {
      doc.addPage();
      afterY = 16;
    }
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...NAVY);
    doc.setLineWidth(0.35);
    doc.rect(LEFT, afterY, RIGHT - LEFT, 12, 'S');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...NAVY);
    doc.text('Amount in words', LEFT + 3, afterY + 4.5);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(...INK);
    doc.text(doc.splitTextToSize(words, RIGHT - LEFT - 8)[0], LEFT + 3, afterY + 9.2);
    afterY += 16;
  }

  const payments: any[] = bill?.payments || [];
  if (payments.length) {
    if (afterY + 24 > PAGE_H - 16) {
      doc.addPage();
      afterY = 16;
    }
    autoTable(doc, {
      startY: afterY,
      head: [['Date', 'Mode', 'Method', 'Paid (Rs.)', 'Balance (Rs.)']],
      body: payments.map((p) => [p.date || '', p.mode || '', p.method || '', money(p.paid), money(p.balance)]),
      theme: 'grid',
      styles: { fontSize: 8, textColor: INK, lineColor: LINE, lineWidth: 0.2, cellPadding: 1.5 },
      headStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontStyle: 'bold' },
      columnStyles: {
        3: { halign: 'right' },
        4: { halign: 'right' },
      },
      margin: { left: LEFT, right: PAGE_W - RIGHT, bottom: 16 },
    });
    afterY = (tableEnd() || afterY) + 6;
  }

  const bank = nz(bill?.companyBankDetails);
  if (bank) {
    if (afterY + 20 > PAGE_H - 16) {
      doc.addPage();
      afterY = 16;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...NAVY);
    doc.text('BANK DETAILS', LEFT, afterY);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...INK);
    bank.split(/\r?\n/).filter(Boolean).forEach((line: string, i: number) => {
      doc.text(line, LEFT, afterY + 4.5 + i * 3.8);
    });
  }

  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p += 1) {
    doc.setPage(p);
    drawFooter(doc, p, pages);
  }

  doc.save(`Bill_${safeName(bill?.billDisplay)}_${safeName(bill?.date)}.pdf`);
}
