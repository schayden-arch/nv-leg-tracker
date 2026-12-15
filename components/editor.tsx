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
import { saveDocument } from "@/lib/workspace-actions";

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
    return ["a", { class: "mention", href: node.attrs.href || node.attrs.id, "data-id": node.attrs.id }, `@${node.attrs.label || node.attrs.id}`];
  },
});

export function NoteEditor({
  ownerType,
  ownerId,
  initial,
  plainText = "",
  updatedAt,
  versions,
}: {
  ownerType: "bill" | "project" | "page";
  ownerId: string;
  initial: unknown;
  plainText?: string;
  updatedAt: string | null;
  versions: Array<{ savedAt: string }>;
}) {
  const [state, setState] = useState<"saved" | "saving" | "idle">(updatedAt ? "saved" : "idle");
  const [when, setWhen] = useState(updatedAt);
  const [history, setHistory] = useState(versions);
  const timer = useRef<number | null>(null);
  const savedText = useRef(plainText);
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
    ],
    content: { type: "doc", content: Array.isArray(initial) && initial.length ? initial : [{ type: "paragraph" }] },
    editorProps: { attributes: { class: "note-body" } },
    onUpdate: ({ editor: current }) => {
      const text = current.getText();
      if (text === savedText.current) return;
      setState("saving");
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(async () => {
        const json = current.getJSON();
        const result = await saveDocument(ownerType, ownerId, json.content || [], text);
        savedText.current = text;
        setWhen(result.updatedAt);
        setHistory((items) => [{ savedAt: result.updatedAt }, ...items].slice(0, 12));
        setState("saved");
      }, 700);
    },
  });

  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);

  return (
    <div className="note-editor">
      <div className="note-toolbar">
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}><Heading2 /></button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => editor?.chain().focus().toggleBulletList().run()}><List /></button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => editor?.chain().focus().toggleOrderedList().run()}><ListOrdered /></button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => editor?.chain().focus().toggleTaskList().run()}><CheckSquare /></button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}><TableIcon /></button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => editor?.chain().focus().setHorizontalRule().run()}><Minus /></button>
        <span className="spacer" />
        <span className="faint" style={{ fontSize: 12 }}>{state === "saving" ? "Saving…" : state === "saved" && when ? `Saved ${new Date(when).toLocaleString()}` : "Autosave"}</span>
      </div>
      <EditorContent editor={editor} />
      {history.length ? (
        <div className="note-versions">
          {history.slice(0, 6).map((version) => (
            <span key={version.savedAt}>{new Date(version.savedAt).toLocaleString()}</span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
