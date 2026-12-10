import PDFDocument from "pdfkit";

export type PdfTable = {
  title: string;
  subtitle?: string;
  columns: { key: string; header: string; width?: number }[];
  rows: Record<string, string | number | null | undefined>[];
};

type Doc = InstanceType<typeof PDFDocument>;

function collect(doc: Doc): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer | Uint8Array) =>
      chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c)),
    );
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
}

export async function tablePdf(input: PdfTable): Promise<Buffer> {
  const doc = new PDFDocument({ margin: 40, size: "A4" });
  const done = collect(doc);
  doc.fontSize(16).text(input.title);
  if (input.subtitle) {
    doc.moveDown(0.3);
    doc.fontSize(10).fillColor("#555").text(input.subtitle);
    doc.fillColor("#000");
  }
  doc.moveDown();
  const colW = input.columns.map((c) => c.width ?? 80);
  const startX = doc.x;
  let y = doc.y;
  doc.fontSize(9).font("Helvetica-Bold");
  let x = startX;
  for (let i = 0; i < input.columns.length; i++) {
    doc.text(input.columns[i]!.header, x, y, { width: colW[i] });
    x += colW[i]!;
  }
  y += 16;
  doc.font("Helvetica").fontSize(8);
  for (const row of input.rows.slice(0, 60)) {
    if (y > 750) {
      doc.addPage();
      y = 40;
    }
    x = startX;
    for (let i = 0; i < input.columns.length; i++) {
      const key = input.columns[i]!.key;
      const val = row[key];
      doc.text(val == null ? "" : String(val), x, y, {
        width: colW[i],
        ellipsis: true,
      });
      x += colW[i]!;
    }
    y += 14;
  }
  if (input.rows.length > 60) {
    doc.moveDown();
    doc
      .fontSize(9)
      .text(`… and ${input.rows.length - 60} more rows (see Excel export).`);
  }
  doc.end();
  return done;
}

export async function appraisalPdf(opts: {
  title: string;
  employeeName: string;
  periodMonth: string;
  status: string;
  score: number | null;
  grade: string | null;
  lines: { label: string; value: string }[];
}): Promise<Buffer> {
  const doc = new PDFDocument({ margin: 48, size: "A4" });
  const done = collect(doc);
  doc.fontSize(18).text(opts.title);
  doc.moveDown(0.5);
  doc.fontSize(11).text(`Employee: ${opts.employeeName}`);
  doc.text(`Period: ${opts.periodMonth}`);
  doc.text(`Status: ${opts.status}`);
  if (opts.score != null) doc.text(`Final score: ${opts.score.toFixed(2)}`);
  if (opts.grade) doc.text(`Grade: ${opts.grade}`);
  doc.moveDown();
  for (const line of opts.lines) {
    doc.fontSize(10).text(`${line.label}: ${line.value}`);
  }
  doc.end();
  return done;
}
