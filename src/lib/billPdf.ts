import { PDFDocument, StandardFonts, degrees, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { calcBillTotals, calcRowAmount } from './calc';
import type { FrontendBill } from './workspace';

const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;

const NAVY = rgb(0.071, 0.161, 0.29);
const AMBER = rgb(0.91, 0.639, 0.09);
const AMBER_LIGHT = rgb(0.953, 0.741, 0.333);
const INK = rgb(0.106, 0.137, 0.2);
const MUTED = rgb(0.365, 0.4, 0.471);
const LINE = rgb(0.812, 0.835, 0.878);
const TINT = rgb(0.953, 0.965, 0.984);
const WHITE = rgb(1, 1, 1);
const WATERMARK_RED = rgb(0.647, 0.192, 0.192);

const WINANSI_SPECIALS = new Set([
  0x20ac, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030, 0x0160, 0x2039, 0x0152,
  0x017d, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x02dc, 0x2122, 0x0161, 0x203a,
  0x0153, 0x017e, 0x0178
]);

function toWinAnsiSafe(input: unknown): string {
  const raw = String(input ?? '').replace(/\u20B9/g, 'Rs. ');
  let out = '';
  for (const ch of raw) {
    const code = ch.codePointAt(0) ?? 32;
    if ((code >= 0x20 && code <= 0xff) || WINANSI_SPECIALS.has(code)) {
      out += ch;
    } else if (code === 0x09 || code === 0x0a || code === 0x0d) {
      out += ' ';
    } else {
      out += '-';
    }
  }
  return out;
}

function fmtIndianNum(value: number, digits = 2): string {
  return Number(value || 0).toLocaleString('en-IN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  });
}

function fmtRs(value: number, digits = 2): string {
  return `Rs. ${fmtIndianNum(value, digits)}`;
}

function fmtDateShort(iso: string, twoDigitYear = false): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '-';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${twoDigitYear ? y.slice(2) : y}`;
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const safe = toWinAnsiSafe(text).trim();
  if (!safe) return [''];
  const words = safe.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (font.widthOfTextAtSize(word, size) <= maxWidth) {
        current = word;
      } else {
        let slice = '';
        for (const ch of word) {
          if (font.widthOfTextAtSize(slice + ch, size) <= maxWidth) {
            slice += ch;
          } else {
            if (slice) lines.push(slice);
            slice = ch;
          }
        }
        current = slice;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

function fitSingleLine(text: string, font: PDFFont, size: number, maxWidth: number): string {
  const safe = toWinAnsiSafe(text);
  if (font.widthOfTextAtSize(safe, size) <= maxWidth) return safe;
  let out = safe;
  while (out.length > 1 && font.widthOfTextAtSize(`${out}...`, size) > maxWidth) {
    out = out.slice(0, -1);
  }
  return out.length < safe.length ? `${out}...` : out;
}

function drawRightText(
  page: PDFPage,
  text: string,
  rightX: number,
  y: number,
  font: PDFFont,
  size: number,
  color = INK
) {
  const safe = toWinAnsiSafe(text);
  const w = font.widthOfTextAtSize(safe, size);
  page.drawText(safe, { x: rightX - w, y, font, size, color });
}

export async function generateBillPdf(bill: FrontendBill): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontBoldItalic = await pdfDoc.embedFont(StandardFonts.HelveticaBoldOblique);

  const issuer = bill.issuer;
  const totals = calcBillTotals(bill.rows, bill.showGst);

  let signatureImage: Awaited<ReturnType<typeof pdfDoc.embedPng>> | null = null;
  if (issuer.signature && issuer.signature.startsWith('data:image/png;base64,')) {
    try {
      const base64 = issuer.signature.slice('data:image/png;base64,'.length);
      signatureImage = await pdfDoc.embedPng(Buffer.from(base64, 'base64'));
    } catch {
      signatureImage = null;
    }
  }

  const chunks: FrontendBill['rows'][] = [];
  for (let i = 0; i < bill.rows.length; i += 8) {
    chunks.push(bill.rows.slice(i, i + 8));
  }
  if (chunks.length === 0) chunks.push([]);

  const marginX = 24;
  const contentWidth = A4_WIDTH - marginX * 2;

  for (let pageIdx = 0; pageIdx < chunks.length; pageIdx++) {
    const rows = chunks[pageIdx];
    const isLast = pageIdx === chunks.length - 1;
    const page = pdfDoc.addPage([A4_WIDTH, A4_HEIGHT]);

    // 1. Top Navy Header Band
    const headerHeight = 84;
    const headerBottomY = A4_HEIGHT - headerHeight;
    page.drawRectangle({
      x: 0,
      y: headerBottomY,
      width: A4_WIDTH,
      height: headerHeight,
      color: NAVY
    });
    page.drawRectangle({
      x: 0,
      y: headerBottomY - 4,
      width: A4_WIDTH,
      height: 4,
      color: AMBER
    });

    // Amber GS logo square
    page.drawRectangle({
      x: marginX,
      y: A4_HEIGHT - 60,
      width: 36,
      height: 36,
      color: AMBER
    });
    page.drawText('GS', {
      x: marginX + 6,
      y: A4_HEIGHT - 49,
      font: fontBoldItalic,
      size: 17,
      color: NAVY
    });

    const brandX = marginX + 46;
    page.drawText(toWinAnsiSafe(issuer.name.toUpperCase()), {
      x: brandX,
      y: A4_HEIGHT - 34,
      font: fontBold,
      size: 17,
      color: WHITE
    });
    page.drawText(fitSingleLine(issuer.address, fontRegular, 8.5, 290), {
      x: brandX,
      y: A4_HEIGHT - 49,
      font: fontRegular,
      size: 8.5,
      color: WHITE
    });
    page.drawText(fitSingleLine(`${issuer.phones}  ·  ${issuer.email}`, fontRegular, 8.5, 290), {
      x: brandX,
      y: A4_HEIGHT - 62,
      font: fontRegular,
      size: 8.5,
      color: WHITE
    });

    drawRightText(page, 'FREIGHT BILL', A4_WIDTH - marginX, A4_HEIGHT - 36, fontBold, 15, AMBER_LIGHT);
    drawRightText(
      page,
      'Money Receipt cum Freight Bill',
      A4_WIDTH - marginX,
      A4_HEIGHT - 51,
      fontRegular,
      8.5,
      WHITE
    );

    // 2. GSTIN & PAN bar
    const taxBarY = headerBottomY - 26;
    page.drawRectangle({
      x: 0,
      y: taxBarY,
      width: A4_WIDTH,
      height: 22,
      color: TINT
    });
    page.drawText(`GSTIN ${toWinAnsiSafe(issuer.gstin)}`, {
      x: marginX,
      y: taxBarY + 7,
      font: fontBold,
      size: 8.5,
      color: MUTED
    });
    drawRightText(page, `PAN ${toWinAnsiSafe(issuer.pan)}`, A4_WIDTH - marginX, taxBarY + 7, fontBold, 8.5, MUTED);

    // 3. Billed To & Bill Details boxes
    const boxesTopY = taxBarY - 14;
    const boxHeight = 68;
    const boxBottomY = boxesTopY - boxHeight;
    const gap = 14;
    const leftBoxW = contentWidth * 0.58;
    const rightBoxW = contentWidth - leftBoxW - gap;
    const rightBoxX = marginX + leftBoxW + gap;

    page.drawRectangle({
      x: marginX,
      y: boxBottomY,
      width: leftBoxW,
      height: boxHeight,
      borderColor: LINE,
      borderWidth: 1,
      color: WHITE
    });
    page.drawRectangle({
      x: rightBoxX,
      y: boxBottomY,
      width: rightBoxW,
      height: boxHeight,
      borderColor: LINE,
      borderWidth: 1,
      color: WHITE
    });

    page.drawText('BILLED TO (M/S)', {
      x: marginX + 12,
      y: boxesTopY - 16,
      font: fontBold,
      size: 7.5,
      color: MUTED
    });
    page.drawText(fitSingleLine(bill.name || 'Customer name', fontBold, 12, leftBoxW - 24), {
      x: marginX + 12,
      y: boxesTopY - 33,
      font: fontBold,
      size: 12,
      color: INK
    });
    page.drawText(fitSingleLine(bill.city, fontRegular, 9, leftBoxW - 24), {
      x: marginX + 12,
      y: boxesTopY - 47,
      font: fontRegular,
      size: 9,
      color: INK
    });
    page.drawText(fitSingleLine(`Party GST no. ${bill.gst || '-'}`, fontRegular, 9, leftBoxW - 24), {
      x: marginX + 12,
      y: boxesTopY - 60,
      font: fontRegular,
      size: 9,
      color: INK
    });

    page.drawText('BILL DETAILS', {
      x: rightBoxX + 12,
      y: boxesTopY - 16,
      font: fontBold,
      size: 7.5,
      color: MUTED
    });
    page.drawText(`Bill #${bill.id}`, {
      x: rightBoxX + 12,
      y: boxesTopY - 33,
      font: fontBold,
      size: 11,
      color: INK
    });
    page.drawText(`Date · ${fmtDateShort(bill.date)}`, {
      x: rightBoxX + 12,
      y: boxesTopY - 47,
      font: fontRegular,
      size: 9,
      color: INK
    });
    page.drawText(fitSingleLine(`Payment · ${bill.mode}`, fontRegular, 9, rightBoxW - 24), {
      x: rightBoxX + 12,
      y: boxesTopY - 60,
      font: fontRegular,
      size: 9,
      color: INK
    });

    // 4. Consignment Table
    const colWidths = [22, 48, 52, 56, 56, 58, 84, 58, 50, contentWidth - (22 + 48 + 52 + 56 + 56 + 58 + 84 + 58 + 50)];
    const headers = ['#', 'GC Date', 'G.C. Note', 'From', 'To', 'Pkgs', 'Particulars', 'Weight (kg)', 'Rate/Ton', 'Amount (Rs.)'];
    const rightAlignedCols = new Set([7, 8, 9]);

    const tableTopY = boxBottomY - 18;
    const theadH = 22;
    const rowH = 26;
    const visibleRowCount = Math.max(6, rows.length);

    // Table header background
    page.drawRectangle({
      x: marginX,
      y: tableTopY - theadH,
      width: contentWidth,
      height: theadH,
      color: NAVY
    });

    let colX = marginX;
    for (let c = 0; c < headers.length; c++) {
      const w = colWidths[c];
      if (rightAlignedCols.has(c)) {
        drawRightText(page, headers[c], colX + w - 4, tableTopY - 14, fontBold, 7.5, WHITE);
      } else {
        page.drawText(headers[c], {
          x: colX + 4,
          y: tableTopY - 14,
          font: fontBold,
          size: 7.5,
          color: WHITE
        });
      }
      colX += w;
    }

    // Table body rows
    for (let r = 0; r < visibleRowCount; r++) {
      const rowTopY = tableTopY - theadH - r * rowH;
      const rowBottomY = rowTopY - rowH;
      const rowBg = r % 2 === 1 ? TINT : WHITE;

      page.drawRectangle({
        x: marginX,
        y: rowBottomY,
        width: contentWidth,
        height: rowH,
        color: rowBg
      });

      const item = rows[r];
      const cells = item
        ? [
            String(pageIdx * 8 + r + 1),
            fmtDateShort(item.gcDate, true),
            item.gc,
            item.from,
            item.to,
            item.packs,
            item.goods,
            fmtIndianNum(item.weight, 2),
            fmtIndianNum(item.rate, 2),
            fmtIndianNum(calcRowAmount(item.weight, item.rate), 2)
          ]
        : Array(10).fill('');

      colX = marginX;
      for (let c = 0; c < cells.length; c++) {
        const w = colWidths[c];
        page.drawRectangle({
          x: colX,
          y: rowBottomY,
          width: w,
          height: rowH,
          borderColor: LINE,
          borderWidth: 0.6
        });

        const cellText = fitSingleLine(cells[c], fontRegular, 7.5, w - 7);
        if (cellText) {
          if (rightAlignedCols.has(c)) {
            drawRightText(page, cellText, colX + w - 4, rowBottomY + 9, fontRegular, 7.5, INK);
          } else {
            page.drawText(cellText, {
              x: colX + 4,
              y: rowBottomY + 9,
              font: fontRegular,
              size: 7.5,
              color: INK
            });
          }
        }
        colX += w;
      }
    }

    const tableBottomY = tableTopY - theadH - visibleRowCount * rowH;

    // 5. Totals + Bank + Signature (on final page) OR Continued notice
    const footerH = 26;
    if (isLast) {
      const sumsTopY = tableBottomY - 16;
      const sumsH = bill.showGst ? 96 : 74;
      const sumsBottomY = sumsTopY - sumsH;

      // Left: Amount in words + GST note
      page.drawRectangle({
        x: marginX,
        y: sumsBottomY,
        width: leftBoxW,
        height: sumsH,
        color: TINT
      });
      page.drawText('AMOUNT IN WORDS', {
        x: marginX + 12,
        y: sumsTopY - 15,
        font: fontBold,
        size: 7.5,
        color: MUTED
      });

      const wordLines = wrapText(totals.amountInWords, fontRegular, 8.8, leftBoxW - 24).slice(0, 2);
      wordLines.forEach((line, idx) => {
        page.drawText(line, {
          x: marginX + 12,
          y: sumsTopY - 29 - idx * 12,
          font: fontRegular,
          size: 8.8,
          color: INK
        });
      });

      const noteY = sumsBottomY + 14;
      page.drawRectangle({
        x: marginX + 12,
        y: noteY - 2,
        width: 2.5,
        height: 12,
        color: AMBER
      });
      page.drawText(fitSingleLine(issuer.note, fontRegular, 8, leftBoxW - 32), {
        x: marginX + 19,
        y: noteY + 1,
        font: fontRegular,
        size: 8,
        color: INK
      });

      // Right: Totals summary rows
      const sumRows: Array<[string, string, boolean]> = [
        ['Total weight', `${fmtIndianNum(totals.totalWeightKg, 2)} kg`, false],
        ['Total freight', fmtRs(totals.totalFreight, 2), false]
      ];
      if (bill.showGst) {
        sumRows.push(['GST (5%)', fmtRs(totals.gstAmount, 2), false]);
      }
      sumRows.push(['Total payable', fmtRs(totals.totalPayable, 2), true]);

      const sumRowH = sumsH / sumRows.length;
      sumRows.forEach(([label, val, isDark], idx) => {
        const y = sumsTopY - (idx + 1) * sumRowH;
        page.drawRectangle({
          x: rightBoxX,
          y,
          width: rightBoxW,
          height: sumRowH,
          color: isDark ? NAVY : WHITE,
          borderColor: LINE,
          borderWidth: 0.6
        });
        page.drawText(label, {
          x: rightBoxX + 10,
          y: y + sumRowH / 2 - 3.5,
          font: isDark ? fontBold : fontRegular,
          size: 8.8,
          color: isDark ? WHITE : INK
        });
        drawRightText(
          page,
          val,
          rightBoxX + rightBoxW - 10,
          y + sumRowH / 2 - 3.5,
          fontBold,
          8.8,
          isDark ? WHITE : INK
        );
      });

      // Bank details & Signature boxes pinned above footer
      const footH = 78;
      const footBottomY = footerH + 14;
      const footTopY = footBottomY + footH;

      page.drawRectangle({
        x: marginX,
        y: footBottomY,
        width: leftBoxW,
        height: footH,
        borderColor: LINE,
        borderWidth: 1,
        color: WHITE
      });
      page.drawRectangle({
        x: rightBoxX,
        y: footBottomY,
        width: rightBoxW,
        height: footH,
        borderColor: LINE,
        borderWidth: 1,
        color: WHITE
      });

      page.drawText('BANK DETAILS', {
        x: marginX + 12,
        y: footTopY - 16,
        font: fontBold,
        size: 7.5,
        color: MUTED
      });
      page.drawText(fitSingleLine(issuer.bank, fontRegular, 8.8, leftBoxW - 24), {
        x: marginX + 12,
        y: footTopY - 34,
        font: fontRegular,
        size: 8.8,
        color: INK
      });
      page.drawText(
        fitSingleLine(`A/c no. ${issuer.account}  ·  IFSC ${issuer.ifsc}`, fontRegular, 8.8, leftBoxW - 24),
        {
          x: marginX + 12,
          y: footTopY - 50,
          font: fontRegular,
          size: 8.8,
          color: INK
        }
      );

      const forText = fitSingleLine(`For ${issuer.name}`, fontBold, 9, rightBoxW - 20);
      const forW = fontBold.widthOfTextAtSize(forText, 9);
      page.drawText(forText, {
        x: rightBoxX + (rightBoxW - forW) / 2,
        y: footTopY - 18,
        font: fontBold,
        size: 9,
        color: INK
      });

      if (signatureImage) {
        const dims = signatureImage.scale(1);
        const maxSigW = 90;
        const maxSigH = 32;
        const scale = Math.min(maxSigW / dims.width, maxSigH / dims.height, 1);
        const drawW = dims.width * scale;
        const drawH = dims.height * scale;
        page.drawImage(signatureImage, {
          x: rightBoxX + (rightBoxW - drawW) / 2,
          y: footBottomY + 21,
          width: drawW,
          height: drawH
        });
      }

      const authText = 'Authorised Signature';
      const authW = fontRegular.widthOfTextAtSize(authText, 8.5);
      page.drawText(authText, {
        x: rightBoxX + (rightBoxW - authW) / 2,
        y: footBottomY + 10,
        font: fontRegular,
        size: 8.5,
        color: INK
      });
    } else {
      page.drawText('Continued on next page', {
        x: marginX,
        y: tableBottomY - 20,
        font: fontRegular,
        size: 9,
        color: MUTED
      });
    }

    // 6. Legal Footer Strip
    page.drawRectangle({
      x: 0,
      y: 0,
      width: A4_WIDTH,
      height: footerH,
      color: TINT
    });
    page.drawText('Subject to Sivakasi jurisdiction.', {
      x: marginX,
      y: 9,
      font: fontRegular,
      size: 8,
      color: MUTED
    });
    drawRightText(
      page,
      `This is a computer-generated bill.  ·  ${pageIdx + 1} / ${chunks.length}`,
      A4_WIDTH - marginX,
      9,
      fontRegular,
      8,
      MUTED
    );

    // 7. Diagonal CANCELLED Watermark
    if (bill.status === 'Cancelled') {
      page.drawText('CANCELLED', {
        x: 105,
        y: 320,
        font: fontBold,
        size: 72,
        color: WATERMARK_RED,
        opacity: 0.16,
        rotate: degrees(34)
      });
    }
  }

  return pdfDoc.save();
}
