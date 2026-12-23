"use server";

import { revalidatePath } from "next/cache";
import { deleteAnnotation, insertAnnotation, updateAnnotationColor, updateAnnotationNote } from "@/lib/annotations";
import { requirePerson } from "@/lib/auth";
import { billHref } from "@/lib/format";
import { getPool } from "@/lib/db";

function ownerOf(person: { email: string; name: string }): string {
  return person.email || person.name || "desk";
}

async function refresh(billId: string) {
  const bill = await getPool().query<{ bill_number: string | null; bdr_number: string }>(
    "select bill_number, bdr_number from bills where id = $1",
    [billId],
  );
  const row = bill.rows[0];
  if (!row) return;
  revalidatePath(billHref(row));
  revalidatePath(`${billHref(row)}/text`);
}

export async function saveHighlight(input: {
  billId: string;
  versionId: string;
  color: string | null;
  charStart: number;
  charEnd: number;
  note: string | null;
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  try {
    const person = await requirePerson();
    const id = await insertAnnotation({ ...input, owner: ownerOf(person) });
    await refresh(input.billId);
    return { ok: true, id };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "could not save" };
  }
}

export async function saveAnnotationNote(id: string, billId: string, note: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const person = await requirePerson();
    const saved = await updateAnnotationNote(id, ownerOf(person), note);
    if (!saved) return { ok: false, error: "note was not saved" };
    await refresh(billId);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "could not save" };
  }
}

export async function saveAnnotationColor(id: string, billId: string, color: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const person = await requirePerson();
    const saved = await updateAnnotationColor(id, ownerOf(person), color);
    if (!saved) return { ok: false, error: "highlight was not saved" };
    await refresh(billId);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "could not save" };
  }
}

export async function removeAnnotation(id: string, billId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const person = await requirePerson();
    const removed = await deleteAnnotation(id, ownerOf(person));
    if (!removed) return { ok: false, error: "highlight was not removed" };
    await refresh(billId);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "could not remove" };
  }
}
