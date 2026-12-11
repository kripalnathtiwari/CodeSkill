const pdfParse = require('pdf-parse');
import mammoth from 'mammoth';

export class PdfParserService {
  /**
   * Parse a PDF buffer and return the extracted text and formatting details.
   */
  static async parsePdf(buffer: Buffer): Promise<{ text: string; hasTables: boolean; hasImages: boolean }> {
    try {
      const data = await pdfParse(buffer);
      const text = typeof data?.text === 'string' ? data.text.replace(/\0/g, '').trim() : '';
      return {
        text,
        hasTables: false,
        hasImages: false,
      };
    } catch (error: any) {
      console.error('Error parsing PDF:', error);
      throw new Error('Failed to parse PDF document: ' + (error.message || String(error)));
    }
  }

  /**
   * Parse a DOCX (or legacy DOC fallback) buffer and return the extracted text.
   */
  static async parseDocx(buffer: Buffer): Promise<{ text: string }> {
    try {
      const result = await mammoth.extractRawText({ buffer });
      return {
        text: (result?.value || '').replace(/\0/g, '').trim(),
      };
    } catch (error) {
      const asciiFallback = buffer
        .toString('latin1')
        .replace(/[^\x20-\x7E\r\n\t]+/g, ' ')
        .replace(/\s{2,}/g, ' ')
        .trim();

      if (asciiFallback.length >= 40) {
        return { text: asciiFallback };
      }

      console.error('Error parsing DOCX:', error);
      throw new Error('Failed to parse DOCX document.');
    }
  }

  /**
   * Parse TXT or JSON resume files safely into plain text.
   */
  static parsePlainOrJson(buffer: Buffer, fileExt?: string): { text: string } {
    const raw = buffer.toString('utf8').replace(/\0/g, '').trim();
    if (fileExt === 'json' || raw.startsWith('{')) {
      try {
        const parsed = JSON.parse(raw);
        const parts: string[] = [];
        const collect = (val: unknown) => {
          if (typeof val === 'string' && val.trim()) parts.push(val.trim());
          else if (Array.isArray(val)) val.forEach(collect);
          else if (val && typeof val === 'object') Object.values(val).forEach(collect);
        };
        collect(parsed);
        return { text: parts.join('\n') || raw };
      } catch {
        return { text: raw };
      }
    }
    return { text: raw };
  }

  /**
   * Unified parser supporting PDF, DOCX, DOC, TXT, and JSON resume files.
   */
  static async parseResumeBuffer(
    buffer: Buffer,
    fileExt?: string
  ): Promise<{ text: string; hasTables: boolean; hasImages: boolean }> {
    const ext = (fileExt || '').toLowerCase();
    if (ext === 'pdf') {
      return this.parsePdf(buffer);
    }
    if (ext === 'docx' || ext === 'doc') {
      const parsed = await this.parseDocx(buffer);
      return { text: parsed.text, hasTables: false, hasImages: false };
    }
    if (ext === 'txt' || ext === 'json') {
      const parsed = this.parsePlainOrJson(buffer, ext);
      return { text: parsed.text, hasTables: false, hasImages: false };
    }
    throw new Error('Unsupported file format. Please upload PDF, DOCX, DOC, TXT, or JSON.');
  }
}
