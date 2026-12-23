"use client";

import { useRef, useState } from "react";
import { createList, setStanceField, setWatch } from "@/lib/actions";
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

  async function toggle(list: List) {
    const next = !list.on_list;
    setItems((current) => current.map((item) => (item.id === list.id ? { ...item, on_list: next } : item)));
    const result = await save("List", () => setWatch(billId, list.id, next));
    if (!result.ok) setItems((current) => current.map((item) => (item.id === list.id ? { ...item, on_list: list.on_list } : item)));
  }

  async function addList() {
    const name = draft.trim();
    if (!name) return;
    const created = await save("List", () => createList(name, billId));
    if (!created.ok || !created.id) return;
    const id = created.id;
    setItems((current) => current.some((item) => item.id === id) ? current.map((item) => item.id === id ? { ...item, on_list: true } : item) : [...current, { id, name, on_list: true }]);
    setDraft("");
  }

  return (
    <div className="bill-controls">
      <p className="muted" data-position-state>{positionLabel(pos)}</p>
      <div className="segmented" role="group" aria-label="Position" data-tone={pos || undefined}>
        {POSITIONS.map((value) => (
          <button key={value} type="button" className={pos === value ? "on" : ""} onClick={() => choose("position", pos, value)}>{value}</button>
        ))}
      </div>
      <div className="segmented" role="group" aria-label="Priority">
        {PRIORITY_CHOICES.map((value) => (
          <button key={value} type="button" className={pri === value ? "on" : ""} onClick={() => choose("priority", pri, value)}>{value}</button>
        ))}
      </div>
      <div className="row wrap" ref={box}>
        {items.filter((list) => list.on_list).map((list) => (
          <button key={list.id} type="button" className="chip on watch-chip" onClick={() => toggle(list)}><MotionIcon name="star" active />{list.name}</button>
        ))}
        <button type="button" className="btn btn-sm" onClick={() => setOpen((value) => !value)}>Add to list</button>
        <Popover open={open} onClose={() => setOpen(false)} label="Add to list" boundary={box} className="list-picker">
          {items.map((list) => (
            <label key={list.id} className="menu-item"><input type="checkbox" checked={list.on_list} onChange={() => toggle(list)} /> {list.name}</label>
          ))}
          <form className="row" onSubmit={(event) => { event.preventDefault(); void addList(); }}>
            <input className="input" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="New list" aria-label="New list" />
            <button className="btn btn-sm" type="submit">Create</button>
          </form>
        </Popover>
      </div>
    </div>
  );
}
