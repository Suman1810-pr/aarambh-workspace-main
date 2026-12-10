import ExcelJS from "exceljs";

export type ExportColumn = { key: string; header: string; width?: number };
export type ExportRow = Record<string, string | number | null | undefined>;

export async function workbookToBuffer(
  sheets: { name: string; columns: ExportColumn[]; rows: ExportRow[] }[],
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "AGPM";
  wb.created = new Date();
  for (const sheet of sheets) {
    const ws = wb.addWorksheet(sheet.name.slice(0, 31));
    ws.columns = sheet.columns.map((c) => ({
      header: c.header,
      key: c.key,
      width: c.width ?? 16,
    }));
    for (const row of sheet.rows) {
      ws.addRow(row);
    }
    ws.getRow(1).font = { bold: true };
  }
  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}
