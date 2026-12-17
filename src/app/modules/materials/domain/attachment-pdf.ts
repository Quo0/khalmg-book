export interface AttachmentDocument {
  pages: number;
  page(number: number): Promise<string>;
  close(): void;
}

export abstract class AttachmentPdf {
  abstract open(file: Blob): Promise<AttachmentDocument>;
}
