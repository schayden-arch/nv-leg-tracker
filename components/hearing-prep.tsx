"use client";

import { useState } from "react";
import { useSave } from "@/components/toaster";
import { setExpectedVote } from "@/lib/actions";
import { MotionCheck } from "@/components/motion-icons";
import { toggleCheck } from "@/lib/workspace-actions";

export function PrintButton() {
  return <button type="button" className="btn no-print" onClick={() => window.print()}>Print</button>;
}

export function ExpectedVote({ hearingId, billId, legislatorId, value }: { hearingId: string; billId: string; legislatorId: string; value: string | null }) {
  const [current, setCurrent] = useState(value || "");
  const save = useSave();
  return (
    <select
      aria-label="Expected vote"
      value={current}
      onChange={(event) => {
        const next = event.target.value;
        setCurrent(next);
        void save("Expected vote", () => setExpectedVote(hearingId, billId, legislatorId, next));
      }}
    >
      <option value="">Expected</option>
      <option value="yea">Yes</option>
      <option value="nay">No</option>
      <option value="undecided">Undecided</option>
    </select>
  );
}

export function TestimonyList({ taskId, items }: { taskId: string; items: Array<{ text: string; done: boolean }> }) {
  const [list, setList] = useState(items);
  const save = useSave();
  return (
    <ul className="list">
      {list.map((item, index) => (
        <li key={item.text} className="list-row">
          <MotionCheck
            checked={item.done}
            onChange={() => {
              const next = list.map((row, i) => (i === index ? { ...row, done: !row.done } : row));
              setList(next);
              void save("Checklist", () => toggleCheck(taskId, index));
            }}
          >
            {item.text}
          </MotionCheck>
        </li>
      ))}
    </ul>
  );
}
