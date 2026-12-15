import { getPool } from "@/lib/db";
import { ownerColumn } from "@/lib/owners";

export const MAX_FILE_BYTES = 25 * 1024 * 1024;

const ALLOWED = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "text/plain",
]);

export type StoredFile = {
  id: string;
  filename: string;
  contentType: string;
  byteSize: number;
  storage: "postgres";
  createdAt: Date;
};

export type FileStore = {
  name: "postgres";
  put(input: { ownerType: string; ownerId: string; filename: string; contentType: string; bytes: Buffer }): Promise<StoredFile>;
  get(id: string): Promise<(StoredFile & { bytes: Buffer; ownerType: string; ownerId: string }) | null>;
  remove(id: string): Promise<boolean>;
  list(ownerType: string, ownerId: string): Promise<StoredFile[]>;
};

function cleanName(name: string): string {
  const base = name.split(/[/\\]/).pop() || "file";
  const cleaned = base.replace(/[\u0000-\u001f\u007f"\\]/g, "_").slice(0, 180).trim();
  return cleaned || "file";
}

function sniff(bytes: Buffer, claimed: string): string {
  if (bytes.length >= 5 && bytes.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (bytes.length >= 12 && bytes.subarray(0, 4).toString("latin1") === "RIFF" && bytes.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  if (bytes.length >= 6 && (bytes.subarray(0, 6).toString("latin1") === "GIF87a" || bytes.subarray(0, 6).toString("latin1") === "GIF89a")) return "image/gif";
  if (claimed === "text/plain") {
    try {
      new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      throw new Error("That file is not valid text.");
    }
    return "text/plain";
  }
  return claimed;
}

// The Apps platform includes Postgres and documents no file-storage add-on.
// Bytes live in attachments.bytes. A paid blob product is not enabled.
const postgresStore: FileStore = {
  name: "postgres",
  async put(input) {
    if (input.bytes.length === 0) throw new Error("The file is empty.");
    if (input.bytes.length > MAX_FILE_BYTES) throw new Error("Files are limited to 25 MB.");
    const contentType = sniff(input.bytes, input.contentType);
    if (!ALLOWED.has(contentType)) throw new Error("Upload a PDF, an image, or a text file.");
    const filename = cleanName(input.filename);
    const column = ownerColumn(input.ownerType);
    const result = await getPool().query(
      `insert into attachments (${column}, filename, content_type, byte_size, storage, bytes)
       values ($1, $2, $3, $4, 'postgres', $5)
       returning id, filename, content_type, byte_size, storage, created_at`,
      [input.ownerId, filename, contentType, input.bytes.length, input.bytes],
    );
    const row = result.rows[0];
    return { id: row.id, filename: row.filename, contentType: row.content_type, byteSize: row.byte_size, storage: "postgres", createdAt: row.created_at };
  },
  async get(id) {
    const result = await getPool().query("select * from attachments where id = $1", [id]);
    const row = result.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      filename: row.filename,
      contentType: row.content_type,
      byteSize: row.byte_size,
      storage: "postgres",
      createdAt: row.created_at,
      bytes: row.bytes as Buffer,
      ownerType: row.bill_id ? "bill" : row.project_id ? "project" : "page",
      ownerId: row.bill_id || row.project_id || row.page_id,
    };
  },
  async remove(id) {
    const result = await getPool().query("delete from attachments where id = $1", [id]);
    return (result.rowCount ?? 0) > 0;
  },
  async list(ownerType, ownerId) {
    const column = ownerColumn(ownerType);
    const result = await getPool().query(
      `select id, filename, content_type, byte_size, storage, created_at
       from attachments where ${column} = $1 order by created_at desc`,
      [ownerId],
    );
    return result.rows.map((row) => ({
      id: row.id,
      filename: row.filename,
      contentType: row.content_type,
      byteSize: row.byte_size,
      storage: "postgres" as const,
      createdAt: row.created_at,
    }));
  },
};

const SAFE_UPLOAD_ERRORS = new Set([
  "The file is empty.",
  "Files are limited to 25 MB.",
  "Upload a PDF, an image, or a text file.",
  "That file is not valid text.",
]);

export function publicUploadError(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  return SAFE_UPLOAD_ERRORS.has(message) ? message : "Upload failed.";
}

export function contentDisposition(filename: string, download: boolean): string {
  const ascii = filename.replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "");
  const star = encodeURIComponent(filename).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
  return `${download ? "attachment" : "inline"}; filename="${ascii}"; filename*=UTF-8''${star}`;
}

export function fileStore(): FileStore {
  return postgresStore;
}
