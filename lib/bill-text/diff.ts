export type DiffToken = { op: "same" | "add" | "del"; text: string };

function lcs<T>(before: T[], after: T[], same: (a: T, b: T) => boolean): Array<{ op: "same" | "add" | "del"; value: T }> {
  const width = after.length + 1;
  if (before.length * width > 500_000) {
    return [...before.map((value) => ({ op: "del" as const, value })), ...after.map((value) => ({ op: "add" as const, value }))];
  }
  const score = new Uint32Array((before.length + 1) * width);
  const at = (row: number, column: number) => row * width + column;
  for (let row = before.length - 1; row >= 0; row -= 1) {
    for (let column = after.length - 1; column >= 0; column -= 1) {
      score[at(row, column)] = same(before[row], after[column])
        ? score[at(row + 1, column + 1)] + 1
        : Math.max(score[at(row + 1, column)], score[at(row, column + 1)]);
    }
  }
  const out: Array<{ op: "same" | "add" | "del"; value: T }> = [];
  let row = 0;
  let column = 0;
  while (row < before.length && column < after.length) {
    if (same(before[row], after[column])) {
      out.push({ op: "same", value: before[row] });
      row += 1;
      column += 1;
    } else if (score[at(row + 1, column)] >= score[at(row, column + 1)]) {
      out.push({ op: "del", value: before[row] });
      row += 1;
    } else {
      out.push({ op: "add", value: after[column] });
      column += 1;
    }
  }
  while (row < before.length) out.push({ op: "del", value: before[row++] });
  while (column < after.length) out.push({ op: "add", value: after[column++] });
  return out;
}

function wordDiffLine(before: string, after: string): DiffToken[] {
  const tokenize = (value: string) => value.split(/(\s+)/).filter((part) => part.length > 0);
  return lcs(tokenize(before), tokenize(after), (a, b) => a === b).map((token) => ({ op: token.op, text: token.value }));
}

function uniqueAnchors(left: string[], right: string[]): Array<[number, number]> {
  const count = (lines: string[]) => {
    const map = new Map<string, number>();
    for (const line of lines) map.set(line, (map.get(line) || 0) + 1);
    return map;
  };
  const leftCount = count(left);
  const rightCount = count(right);
  const rightAt = new Map<string, number>();
  right.forEach((line, index) => {
    if (leftCount.get(line) === 1 && rightCount.get(line) === 1) rightAt.set(line, index);
  });
  const pairs: Array<[number, number]> = [];
  let last = -1;
  left.forEach((line, index) => {
    const at = rightAt.get(line);
    if (at != null && at > last) {
      pairs.push([index, at]);
      last = at;
    }
  });
  return pairs;
}

function emitLines(lines: Array<{ op: "same" | "add" | "del"; value: string }>): DiffToken[] {
  const out: DiffToken[] = [];
  for (let index = 0; index < lines.length; index += 1) {
    const token = lines[index];
    const next = lines[index + 1];
    if (token.op === "del" && next?.op === "add") {
      out.push(...wordDiffLine(token.value, next.value));
      out.push({ op: "same", text: "\n" });
      index += 1;
      continue;
    }
    out.push({ op: token.op, text: token.value });
    out.push({ op: "same", text: "\n" });
  }
  return out;
}

function diffGap(left: string[], right: string[]): DiffToken[] {
  if (!left.length && !right.length) return [];
  if (left.length * (right.length + 1) > 500_000) {
    if (left.length === right.length) {
      return left.flatMap((line, index) => [...wordDiffLine(line, right[index]), { op: "same" as const, text: "\n" }]);
    }
    return emitLines([
      ...left.map((value) => ({ op: "del" as const, value })),
      ...right.map((value) => ({ op: "add" as const, value })),
    ]);
  }
  return emitLines(lcs(left, right, (a, b) => a === b));
}

export function wordDiff(before: string, after: string): DiffToken[] {
  const left = before.replace(/\s+$/g, "").split("\n");
  const right = after.replace(/\s+$/g, "").split("\n");
  const anchors = uniqueAnchors(left, right);
  const out: DiffToken[] = [];
  let leftAt = 0;
  let rightAt = 0;
  for (const [nextLeft, nextRight] of [...anchors, [left.length, right.length] as [number, number]]) {
    out.push(...diffGap(left.slice(leftAt, nextLeft), right.slice(rightAt, nextRight)));
    if (nextLeft < left.length) {
      out.push({ op: "same", text: left[nextLeft] }, { op: "same", text: "\n" });
      leftAt = nextLeft + 1;
      rightAt = nextRight + 1;
    }
  }
  return out.filter((token, index) => token.text !== "\n" || index < out.length - 1);
}
