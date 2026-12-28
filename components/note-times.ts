import { Extension } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet, type EditorView } from "@tiptap/pm/view";
import { isLine, isList } from "@/lib/note-stamps";

type Times = { labels: Array<string | null>; set: DecorationSet };
const KEY = new PluginKey<Times>("note-times");

/** Places the lines of the open note in the same order as `linesOf` in lib/note-stamps.ts. */
function places(doc: Node): Array<{ from: number; to: number }> {
  const found: Array<{ from: number; to: number }> = [];
  const walk = (node: Node, pos: number) => {
    if (isList(node.type.name)) {
      node.forEach((item, offset) => {
        const from = pos + 1 + offset;
        found.push({ from, to: from + item.nodeSize });
        item.forEach((child, inner) => { if (isList(child.type.name)) walk(child, from + 1 + inner); });
      });
    } else if (isLine(node.type.name)) found.push({ from: pos, to: pos + node.nodeSize });
  };
  doc.forEach((node, offset) => walk(node, offset));
  return found;
}

function draw(doc: Node, labels: Array<string | null>): DecorationSet {
  return DecorationSet.create(doc, places(doc).flatMap((place, index) => (labels[index] ? [Decoration.node(place.from, place.to, { "data-time": labels[index]! })] : [])));
}

/** Shows times beside the lines. They are drawn over the note and are never part of its text. */
export const NoteTimes = Extension.create({
  name: "note-times",
  addProseMirrorPlugins() {
    return [new Plugin<Times>({
      key: KEY,
      state: {
        init: () => ({ labels: [], set: DecorationSet.empty }),
        apply(tr, value) {
          const labels = tr.getMeta(KEY) as Array<string | null> | undefined;
          if (labels) return { labels, set: draw(tr.doc, labels) };
          return tr.docChanged ? { labels: value.labels, set: value.set.map(tr.mapping, tr.doc) } : value;
        },
      },
      props: { decorations: (state) => KEY.getState(state)?.set },
    })];
  },
});

export function showTimes(view: EditorView, labels: Array<string | null>) {
  // An accent or a suggestion in progress on a phone keyboard must not be interrupted.
  if (view.isDestroyed || view.composing) return;
  view.dispatch(view.state.tr.setMeta(KEY, labels).setMeta("addToHistory", false));
}
