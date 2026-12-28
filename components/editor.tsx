"use client";

import { useEffect, useRef, useState } from "react";
import { Extension } from "@tiptap/core";
import Mention from "@tiptap/extension-mention";
import Placeholder from "@tiptap/extension-placeholder";
import { Table } from "@tiptap/extension-table";
import TableCell from "@tiptap/extension-table-cell";
import TableHeader from "@tiptap/extension-table-header";
import TableRow from "@tiptap/extension-table-row";
import TaskItem from "@tiptap/extension-task-item";
import TaskList from "@tiptap/extension-task-list";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { CheckSquare, Heading2, List, ListOrdered, Minus, Table as TableIcon } from "lucide-react";
import { NoteTimes, showTimes } from "@/components/note-times";
import { stampLabel, stampLabels, stampNote, withoutStamps, wordsOnly, type Stamp } from "@/lib/note-stamps";
import { draftKey, noteFingerprint, retryDelay, safeMentionHref } from "@/lib/note-save";
import { onBeforeMove } from "@/lib/pending-saves";
import { useSave } from "@/components/toaster";
import { restoreDocument, saveDocument } from "@/lib/workspace-actions";

type MentionItem = { id: string; label: string; href: string };

const mention = Mention.extend({
  addAttributes() {
    return { ...this.parent?.(), href: { default: null } };
  },
}).configure({
  HTMLAttributes: { class: "mention" },
  suggestion: {
    char: "@",
    items: async ({ query }: { query: string }): Promise<MentionItem[]> => {
      if (!query.trim()) return [];
      const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
      if (!response.ok) return [];
      const data = await response.json();
      return [
        ...(data.bills || []).map((bill: { href: string; number: string; title: string | null }) => ({ id: bill.href, href: bill.href, label: `${bill.number} ${bill.title || ""}`.trim() })),
        ...(data.legislators || []).map((person: { href: string; name: string }) => ({ id: person.href, href: person.href, label: person.name })),
      ].slice(0, 8);
    },
    render: () => {
      let element: HTMLDivElement | null = null;
      let selected = 0;
      const paint = (props: { items: MentionItem[]; command: (item: MentionItem) => void; clientRect?: (() => DOMRect | null) | null }) => {
        if (!element) return;
        selected = Math.min(selected, Math.max(0, props.items.length - 1));
        element.innerHTML = props.items.length ? "" : `<div class="menu-item">No match</div>`;
        props.items.forEach((item, index) => {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "menu-item";
          button.textContent = item.label;
          if (index === selected) button.style.background = "rgba(98,54,255,0.1)";
          button.onmousedown = (event) => {
            event.preventDefault();
            props.command(item);
          };
          element?.appendChild(button);
        });
        const rect = props.clientRect?.();
        if (rect) {
          element.style.left = `${rect.left}px`;
          element.style.top = `${rect.bottom + 6}px`;
        }
      };
      return {
        onStart: (props: { items: MentionItem[]; command: (item: MentionItem) => void; clientRect?: (() => DOMRect | null) | null }) => {
          element = document.createElement("div");
          element.className = "popover glass-strong mention-pop";
          document.body.appendChild(element);
          selected = 0;
          paint(props);
        },
        onUpdate: (props: { items: MentionItem[]; command: (item: MentionItem) => void; clientRect?: (() => DOMRect | null) | null }) => paint(props),
        onKeyDown: (props: { event: KeyboardEvent; items?: MentionItem[]; command?: (item: MentionItem) => void }) => {
          if (props.event.key === "Escape") return true;
          if (props.event.key === "ArrowDown") {
            selected += 1;
            return true;
          }
          if (props.event.key === "ArrowUp") {
            selected = Math.max(0, selected - 1);
            return true;
          }
          if (props.event.key === "Enter" && props.items?.[selected] && props.command) {
            props.command(props.items[selected]);
            return true;
          }
          return false;
        },
        onExit: () => {
          element?.remove();
          element = null;
        },
      };
    },
  },
  renderHTML({ node }) {
    const href = safeMentionHref(node.attrs.href) || safeMentionHref(node.attrs.id);
    const label = `@${node.attrs.label || node.attrs.id}`;
    if (!href) return ["span", { class: "mention", "data-id": node.attrs.id }, label];
    return ["a", { class: "mention", href, "data-id": node.attrs.id }, label];
  },
});

type Version = { id?: string; savedAt: string };

export function NoteEditor({
  ownerType,
  ownerId,
  initial,
  updatedAt,
  versions,
}: {
  ownerType: "bill" | "project" | "page" | "hearing";
  ownerId: string;
  initial: unknown;
  plainText?: string;
  updatedAt: string | null;
  versions: Version[];
}) {
  const save = useSave();
  const [state, setState] = useState<"saved" | "saving" | "retrying" | "idle">(updatedAt ? "saved" : "idle");
  const [when, setWhen] = useState(updatedAt);
  const [history, setHistory] = useState(versions);
  const saved = useRef(noteFingerprint(wordsOnly(initial)));
  // The note with the time of each line. The editor itself holds only the words.
  const stamped = useRef<unknown>(initial);
  const gone = useRef(new Map<string, Stamp>());
  const drawTimes = useRef<number | null>(null);
  const timer = useRef<number | null>(null);
  const pending = useRef<{ fingerprint: string; blocks: unknown; text: string } | null>(null);
  const writing = useRef(Promise.resolve());
  const flushRef = useRef<() => Promise<void>>(async () => {});
  const restored = useRef(false);
  const key = draftKey(ownerType, ownerId);

  function remember(payload: { fingerprint: string; blocks: unknown; text: string }) {
    try {
      window.localStorage.setItem(key, JSON.stringify(payload));
    } catch {
      /* a full disk must not block the editor */
    }
  }

  function forget() {
    try {
      window.localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  }

  async function persist(payload: { fingerprint: string; blocks: unknown; text: string }) {
    const result = await save("Note", () => saveDocument(ownerType, ownerId, payload.blocks, payload.text));
    if (!result.ok) throw new Error(result.error);
    saved.current = payload.fingerprint;
    pending.current = pending.current?.fingerprint === payload.fingerprint ? null : pending.current;
    forget();
    setWhen(result.updatedAt);
    if (result.version) setHistory((items) => [result.version as Version, ...items].slice(0, 12));
    setState("saved");
  }

  function drain() {
    const run = async () => {
      while (pending.current && pending.current.fingerprint !== saved.current) {
        const next = pending.current;
        pending.current = null;
        try {
          await persist(next);
        } catch {
          if (!pending.current) pending.current = next;
          remember(next);
          setState("retrying");
          throw new Error("not saved");
        }
      }
    };
    writing.current = writing.current.then(run, run);
    return writing.current;
  }

  function queue(payload: { fingerprint: string; blocks: unknown; text: string }) {
    if (payload.fingerprint === saved.current && !pending.current) return;
    pending.current = payload;
    setState("saving");
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      void drain();
    }, 700);
  }

  async function flush() {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
    try {
      await drain();
    } catch {
      /* the retry loop keeps the draft */
    }
  }

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] } }),
      Placeholder.configure({ placeholder: "Write the note. @ mentions a bill or a member." }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      mention,
      Extension.create({ name: "note-owner" }),
      NoteTimes,
    ],
    content: { type: "doc", content: Array.isArray(initial) && initial.length ? withoutStamps(initial) as object[] : [{ type: "paragraph" }] },
    editorProps: { attributes: { class: "note-body" } },
    onUpdate: ({ editor: current }) => {
      const blocks = withoutStamps(current.getJSON().content || []);
      const fingerprint = noteFingerprint(wordsOnly(blocks));
      stamped.current = stampNote(stamped.current, blocks, new Date(), gone.current);
      paintSoon();
      if (fingerprint === saved.current) return;
      queue({ fingerprint, blocks: stamped.current, text: current.getText() });
    },
  });

  flushRef.current = flush;

  function paint() {
    if (editor && !editor.isDestroyed) showTimes(editor.view, stampLabels(stamped.current));
  }

  // A time appears once you pause, so nothing moves while you type.
  function paintSoon() {
    if (drawTimes.current) window.clearTimeout(drawTimes.current);
    drawTimes.current = window.setTimeout(paint, 900);
  }

  useEffect(() => {
    paint();
    return () => { if (drawTimes.current) window.clearTimeout(drawTimes.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);

  useEffect(() => onBeforeMove(async () => {
    await flushRef.current();
    return !pending.current;
  }), []);

  useEffect(() => {
    const run = () => { void flushRef.current(); };
    const onHide = () => {
      if (document.visibilityState === "hidden") run();
    };
    window.addEventListener("pagehide", run);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("pagehide", run);
      document.removeEventListener("visibilitychange", onHide);
      void flushRef.current();
    };
  }, [ownerType, ownerId]);

  useEffect(() => {
    if (!editor || restored.current) return;
    restored.current = true;
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) return;
      const draft = JSON.parse(raw) as { fingerprint?: string; blocks?: unknown; text?: string };
      if (!draft.fingerprint || draft.fingerprint === saved.current || !Array.isArray(draft.blocks)) return;
      stamped.current = draft.blocks;
      editor.commands.setContent({ type: "doc", content: withoutStamps(draft.blocks) as object[] }, { emitUpdate: false });
      paint();
      queue({ fingerprint: draft.fingerprint, blocks: draft.blocks, text: draft.text || "" });
      setState("retrying");
    } catch {
      /* a broken draft is ignored */
    }
  }, [editor, key]);

  useEffect(() => {
    if (state !== "retrying") return;
    let attempt = 0;
    let stopped = false;
    let handle = 0;
    const tick = () => {
      handle = window.setTimeout(async () => {
        if (stopped) return;
        await flush();
        if (stopped || !pending.current) return;
        attempt += 1;
        tick();
      }, retryDelay(attempt));
    };
    tick();
    return () => {
      stopped = true;
      window.clearTimeout(handle);
    };
  }, [state, ownerType, ownerId]);

  async function restore(id: string) {
    const result = await save("Note", () => restoreDocument(ownerType, ownerId, id));
    if (!result.ok) return;
    const blocks = Array.isArray(result.blocks) ? result.blocks : [];
    stamped.current = blocks;
    gone.current.clear();
    editor?.commands.setContent({ type: "doc", content: withoutStamps(blocks) as object[] }, { emitUpdate: false });
    paint();
    saved.current = noteFingerprint(wordsOnly(blocks));
    pending.current = null;
    forget();
    setWhen(result.updatedAt);
    setHistory((items) => [result.version, ...items].slice(0, 12));
    setState("saved");
  }

  const status = state === "saving" ? "Saving" : state === "retrying" ? "Not saved, retrying" : state === "saved" && when ? `Saved ${stampLabel(when)}` : "Saves as you type";

  return (
    <div className="note-editor">
      <div className="note-toolbar">
        <button type="button" className="btn btn-ghost btn-sm" aria-label="Heading" title="Heading" onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}><Heading2 /></button>
        <button type="button" className="btn btn-ghost btn-sm" aria-label="Bulleted list" title="Bulleted list" onClick={() => editor?.chain().focus().toggleBulletList().run()}><List /></button>
        <button type="button" className="btn btn-ghost btn-sm" aria-label="Numbered list" title="Numbered list" onClick={() => editor?.chain().focus().toggleOrderedList().run()}><ListOrdered /></button>
        <button type="button" className="btn btn-ghost btn-sm" aria-label="Checklist" title="Checklist" onClick={() => editor?.chain().focus().toggleTaskList().run()}><CheckSquare /></button>
        <button type="button" className="btn btn-ghost btn-sm" aria-label="Table" title="Table" onClick={() => editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}><TableIcon /></button>
        <button type="button" className="btn btn-ghost btn-sm" aria-label="Divider" title="Divider" onClick={() => editor?.chain().focus().setHorizontalRule().run()}><Minus /></button>
        <span className="spacer" />
        <span className="faint note-status">{status}</span>
      </div>
      <EditorContent editor={editor} />
      {history.length ? (
        <div className="note-versions">
          {history.slice(0, 6).map((version) => (
            <span key={version.id || version.savedAt}>
              {stampLabel(version.savedAt)}
              {version.id ? (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => void restore(version.id as string)}>Restore</button>
              ) : null}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
