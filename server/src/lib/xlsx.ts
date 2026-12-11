import ExcelJS from 'exceljs';

export type SheetSpec = {
  name: string;
  title?: string;
  columns: { header: string; key: string; width?: number; money?: boolean }[];
  rows: Record<string, unknown>[];
};

/** Workbook Excel rapi: judul, header tebal berwarna, format Rupiah, kolom beku. */
export async function buildWorkbook(sheets: SheetSpec[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Rupialog';
  wb.created = new Date();
  for (const s of sheets) {
    const ws = wb.addWorksheet(s.name.slice(0, 31));
    let headerRow = 1;
    if (s.title) {
      ws.addRow([s.title]).font = { bold: true, size: 14 };
      ws.addRow([]);
      headerRow = 3;
    }
    ws.addRow(s.columns.map((c) => c.header));
    const h = ws.getRow(headerRow);
    h.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    h.eachCell((c) => {
      c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2D4BFF' } };
      c.alignment = { vertical: 'middle' };
    });
    for (const r of s.rows) ws.addRow(s.columns.map((c) => r[c.key] ?? ''));
    s.columns.forEach((c, i) => {
      const col = ws.getColumn(i + 1);
      col.width = c.width ?? Math.min(45, Math.max(12, c.header.length + 4));
      if (c.money) col.numFmt = '"Rp"#,##0;[Red]-"Rp"#,##0';
    });
    ws.views = [{ state: 'frozen', ySplit: headerRow }];
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}
