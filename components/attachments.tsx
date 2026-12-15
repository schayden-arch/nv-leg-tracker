"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Download, FileText, Trash2, Upload } from "lucide-react";
import { deleteAttachment } from "@/lib/workspace-actions";

export type AttachmentItem = { id: string; filename: string; contentType: string; byteSize: number; createdAt: string };

function size(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function Attachments({ ownerType, ownerId, files }: { ownerType: string; ownerId: string; files: AttachmentItem[] }) {
  const router = useRouter();
  const [items, setItems] = useState(files);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);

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
      {error ? <p className="flag warn" style={{ marginTop: 8 }}>{error}</p> : null}
      <ul className="list" style={{ marginTop: 10 }}>
        {items.map((file) => {
          const image = file.contentType.startsWith("image/");
          const pdf = file.contentType === "application/pdf";
          return (
            <li key={file.id} className="file-row">
              {image ? <img src={`/api/files/${file.id}`} alt="" className="file-preview" /> : pdf ? <iframe title={file.filename} src={`/api/files/${file.id}`} className="file-frame" /> : <FileText size={16} />}
              <span className="main-text"><strong className="truncate">{file.filename}</strong><small>{size(file.byteSize)} · {file.contentType}</small></span>
              <a className="btn btn-ghost btn-sm" href={`/api/files/${file.id}?download=1`}><Download />Download</a>
              <button type="button" className="btn btn-ghost btn-sm" onClick={async () => { await deleteAttachment(file.id); setItems((current) => current.filter((item) => item.id !== file.id)); }}><Trash2 /></button>
            </li>
          );
        })}
      </ul>
      {items.length === 0 ? <p className="muted" style={{ marginTop: 8, fontSize: 12.5 }}>Nothing attached yet.</p> : null}
    </div>
  );
}
