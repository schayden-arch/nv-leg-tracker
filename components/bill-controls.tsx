"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, BellRing } from "lucide-react";
import { createList, setStanceField, setTracked, setWatch } from "@/lib/actions";
import { TRACKED } from "@/components/tag-filter";
import { Popover } from "@/components/popover";
import { useSave } from "@/components/toaster";
import { POSITIONS, PRIORITIES } from "@/lib/constants";
import { positionLabel } from "@/lib/mobile";
import { MotionIcon } from "@/components/motion-icons";

const PRIORITY_CHOICES = PRIORITIES.filter((value) => value !== "None");

type List = { id: string; name: string; on_list: boolean };

export function BillControls({
  billId,
  position,
  priority,
  lists,
}: {
  billId: string;
  position: string | null;
  priority: string | null;
  lists: List[];
}) {
  const [pos, setPos] = useState(position || "");
  const [pri, setPri] = useState(priority || "");
  const [items, setItems] = useState(lists);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const save = useSave();
  const router = useRouter();
  useEffect(() => { setItems(lists); }, [lists]);

  async function choose(field: "position" | "priority", current: string, value: string) {
    const next = current === value ? "" : value;
    if (field === "position") setPos(next);
    else setPri(next);
    const result = await save(field === "position" ? "Position" : "Priority", () => setStanceField(billId, field, next || null));
    if (!result.ok) {
      if (field === "position") setPos(current);
      else setPri(current);
    }
  }

  const tracked = items.some((item) => item.on_list);
  const tags = items.filter((item) => item.name !== TRACKED);

  async function toggle(list: List) {
    const next = !list.on_list;
    setItems((current) => current.map((item) => (item.id === list.id || (next && item.name === TRACKED) ? { ...item, on_list: next } : item)));
    const result = await save("Tag", () => setWatch(billId, list.id, next));
    if (!result.ok) setItems(items);
  }

  async function track(on: boolean, restore: string[] = []) {
    const before = items;
    setItems((current) => current.map((item) => ({ ...item, on_list: on ? item.on_list || item.name === TRACKED || restore.includes(item.id) : false })));
    const kept = before.filter((item) => item.on_list).map((item) => item.id);
    const result = await save("Tracking", () => setTracked(billId, on, restore), on ? undefined : () => void track(true, kept));
    if (!result.ok) setItems(before);
    else router.refresh();
  }

  async function addList() {
    const name = draft.trim();
    if (!name) return;
    const created = await save("Tag", () => createList(name, billId));
    if (!created.ok || !created.id) return;
    const id = created.id;
    setItems((current) => current.some((item) => item.id === id) ? current.map((item) => item.id === id ? { ...item, on_list: true } : item) : [...current, { id, name, on_list: true }]);
    router.refresh();
    setDraft("");
  }

  return (
    <div className="bill-controls">
      <div className="control">
      <span className="control-name" data-position-state>Position<span className="sr-only">{positionLabel(pos).replace("Position", "")}</span></span>
      <div className="segmented" role="group" aria-label="Position" data-tone={pos || undefined}>
        {POSITIONS.map((value) => (
          <button key={value} type="button" className={pos === value ? "on" : ""} onClick={() => choose("position", pos, value)}>{value}</button>
        ))}
      </div>
      </div>
      <div className="control">
      <span className="control-name">Priority</span>
      <div className="segmented" role="group" aria-label="Priority">
        {PRIORITY_CHOICES.map((value) => (
          <button key={value} type="button" className={pri === value ? "on" : ""} onClick={() => choose("priority", pri, value)}>{value}</button>
        ))}
      </div>
      </div>
      <div className="control">
      <span className="control-name">Tracking and tags</span>
      <div className="row wrap" ref={box}>
        <button type="button" className={tracked ? "btn track-btn on" : "btn btn-primary track-btn"} aria-pressed={tracked} title={tracked ? "Updates on this bill go to your Inbox and What changed" : "Get every update on this bill"} onClick={() => void track(!tracked)}><span className="swap"><span aria-hidden={tracked} data-off={tracked ? "" : undefined}><Bell />Track</span><span aria-hidden={!tracked} data-off={tracked ? undefined : ""}><BellRing />Tracking</span></span></button>
        {tags.filter((list) => list.on_list).map((list) => (
          <button key={list.id} type="button" className="chip on watch-chip" aria-label={`Remove the tag ${list.name}`} title="Remove this tag" onClick={() => toggle(list)}><MotionIcon name="star" active />{list.name}</button>
        ))}
        <button type="button" className="btn btn-sm" aria-expanded={open} onClick={() => setOpen((value) => !value)}>Add tag</button>
        <Popover open={open} onClose={() => setOpen(false)} label="Tags" boundary={box} className="list-picker">
          {tags.map((list) => (
            <label key={list.id} className="menu-item"><input type="checkbox" checked={list.on_list} onChange={() => toggle(list)} /> {list.name}</label>
          ))}
          <form className="row" onSubmit={(event) => { event.preventDefault(); void addList(); }}>
            <input className="input" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="New tag" aria-label="New tag" />
            <button className="btn btn-sm" type="submit">Create</button>
          </form>
        </Popover>
      </div>
      </div>
    </div>
  );
}
