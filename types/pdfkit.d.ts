declare module "pdfkit" {
  import { EventEmitter } from "events";

  interface PDFDocumentOptions {
    margin?: number;
    size?: string;
  }

  class PDFDocument extends EventEmitter {
    constructor(options?: PDFDocumentOptions);
    x: number;
    y: number;
    fontSize(size: number): this;
    font(name: string): this;
    fillColor(color: string): this;
    text(
      text: string,
      x?: number | { underline?: boolean; width?: number; continued?: boolean; ellipsis?: boolean },
      y?: number,
      options?: { underline?: boolean; width?: number; continued?: boolean; ellipsis?: boolean },
    ): this;
    moveDown(n?: number): this;
    addPage(): this;
    end(): void;
  }

  export default PDFDocument;
}
