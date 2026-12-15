"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Download, FileText, Trash2, Upload, X } from "lucide-react";
import { useToast } from "@/components/toaster";
import { deleteAttachment } from "@/lib/workspace-actions";

export type AttachmentItem = { id: string; filename: string; contentType: string; byteSize: number; createdAt: string };

function size(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function Attachments({ ownerType, ownerId, files }: { ownerType: string; ownerId: string; files: AttachmentItem[] }) {
  const router = useRouter();
  const show = useToast();
  const [items, setItems] = useState(files);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [open, setOpen] = useState<AttachmentItem | null>(null);
  const [toast, setToast] = useState<AttachmentItem | null>(null);
  const pending = useRef<number | null>(null);

  async function upload(list: FileList | File[]) {
    setError("");
    setBusy(true);
    try {
      for (const file of Array.from(list)) {
        const body = new FormData();
        body.set("ownerType", ownerType);
        body.set("ownerId", ownerId);
        body.set("file", file);
        const response = await fetch("/api/files", { method: "POST", body });
        const payload = await response.json();
        if (!response.ok) {
          setError(payload.error || "Upload failed");
          break;
        }
        setItems((current) => [{ ...payload.file, createdAt: new Date().toISOString() }, ...current]);
      }
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  function remove(file: AttachmentItem) {
    if (pending.current) window.clearTimeout(pending.current);
    setItems((current) => current.filter((item) => item.id !== file.id));
    if (open?.id === file.id) setOpen(null);
    setToast(file);
    show({ tone: "pending", text: `Removing ${file.filename}`, undo: () => undoFile(file) });
    pending.current = window.setTimeout(async () => {
      const result = await deleteAttachment(file.id);
      setToast(null);
      pending.current = null;
      show(result.ok ? { tone: "success", text: `Removed ${file.filename}` } : { tone: "failure", text: result.error });
      router.refresh();
    }, 5000);
  }

  function undoFile(file: AttachmentItem = toast!) {
    if (!file) return;
    if (pending.current) window.clearTimeout(pending.current);
    pending.current = null;
    setItems((current) => [file, ...current.filter((item) => item.id !== file.id)]);
    setToast(null);
  }

  return (
    <div>
      <label
        className={`dropzone ${over ? "over" : ""}`}
        onDragOver={(event) => { event.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => { event.preventDefault(); setOver(false); if (event.dataTransfer.files.length) upload(event.dataTransfer.files); }}
      >
        <Upload size={16} />
        <span>{busy ? "Uploading…" : "Drop a PDF, image, or text file, or click to choose"}</span>
        <small>25 MB each. Stored in the app database.</small>
        <input type="file" accept="application/pdf,image/*,text/plain" multiple hidden onChange={(event) => { if (event.target.files) upload(event.target.files); event.target.value = ""; }} />
      </label>
      {error ? <p className="flag warn file-error">{error}</p> : null}
      <ul className="file-list">
        {items.map((file) => {
          const image = file.contentType.startsWith("image/");
          return (
            <li key={file.id}>
              <button type="button" className="file-open" onClick={() => setOpen(file)}>
                {image ? <img src={`/api/files/${file.id}`} alt="" className="file-thumb" /> : <FileText size={18} />}
                <span className="main-text"><strong className="truncate">{file.filename}</strong><small>{size(file.byteSize)} · {file.contentType}</small></span>
              </button>
              <a className="btn btn-ghost btn-sm" href={`/api/files/${file.id}?download=1`}><Download />Download</a>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => remove(file)} aria-label={`Delete ${file.filename}`}><Trash2 /></button>
            </li>
          );
        })}
      </ul>
      {items.length === 0 ? <p className="muted file-empty">Nothing attached yet.</p> : null}
      {open ? (
        <div className="sheet-backdrop" onClick={() => setOpen(null)}>
          <div className="sheet glass-strong" role="dialog" aria-label={open.filename} onClick={(event) => event.stopPropagation()}>
            <header className="row">
              <strong className="truncate">{open.filename}</strong>
              <button type="button" className="btn btn-ghost icon-btn" onClick={() => setOpen(null)} aria-label="Close"><X /></button>
            </header>
            {open.contentType.startsWith("image/") ? <img src={`/api/files/${open.id}`} alt={open.filename} className="file-view" /> : <iframe title={open.filename} src={`/api/files/${open.id}`} className="file-view" />}
          </div>
        </div>
      ) : null}
    </div>
  );
}
