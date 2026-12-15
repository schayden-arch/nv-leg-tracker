"use client";

import { useState } from "react";
import { createList, setStanceField, setWatch } from "@/lib/actions";

const POSITIONS = ["Support", "Oppose", "Watch", "Neutral", "Undecided"];
const PRIORITIES = ["High", "Medium", "Low"];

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

  async function choose(field: "position" | "priority", current: string, value: string) {
    const next = current === value ? "" : value;
    if (field === "position") setPos(next);
    else setPri(next);
    await setStanceField(billId, field, next || null);
  }

  async function toggle(list: List) {
    const next = !list.on_list;
    setItems((current) => current.map((item) => (item.id === list.id ? { ...item, on_list: next } : item)));
    await setWatch(billId, list.id, next);
  }

  async function addList() {
    const name = draft.trim();
    if (!name) return;
    const id = await createList(name, billId);
    if (!id) return;
    setItems((current) => current.some((item) => item.id === id) ? current.map((item) => item.id === id ? { ...item, on_list: true } : item) : [...current, { id, name, on_list: true }]);
    setDraft("");
  }

  return (
    <div className="bill-controls">
      <div className="segmented" role="group" aria-label="Position">
        {POSITIONS.map((value) => (
          <button key={value} type="button" className={pos === value ? "on" : ""} onClick={() => choose("position", pos, value)}>{value}</button>
        ))}
      </div>
      <div className="segmented" role="group" aria-label="Priority">
        {PRIORITIES.map((value) => (
          <button key={value} type="button" className={pri === value ? "on" : ""} onClick={() => choose("priority", pri, value)}>{value}</button>
        ))}
      </div>
      <div className="row wrap">
        {items.filter((list) => list.on_list).map((list) => (
          <button key={list.id} type="button" className="chip on" onClick={() => toggle(list)}>{list.name}</button>
        ))}
        <button type="button" className="btn btn-sm" onClick={() => setOpen((value) => !value)}>Add to list</button>
      </div>
      {open ? (
        <div className="popover glass-strong list-picker" role="dialog" aria-label="Add to list">
          {items.map((list) => (
            <label key={list.id} className="menu-item"><input type="checkbox" checked={list.on_list} onChange={() => toggle(list)} /> {list.name}</label>
          ))}
          <form className="row" onSubmit={(event) => { event.preventDefault(); void addList(); }}>
            <input className="input" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="New list" aria-label="New list" />
            <button className="btn btn-sm" type="submit">Create</button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
