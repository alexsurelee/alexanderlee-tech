import type { Root, Blockquote, Paragraph, Text } from "mdast";

const KINDS = {
  NOTE: "Note",
  TIP: "Tip",
  IMPORTANT: "Important",
  WARNING: "Warning",
  CAUTION: "Caution",
} as const;
type Kind = keyof typeof KINDS;
const MARKER = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*(?:\r?\n)?/i;

/**
 * Turn GitHub-style alerts (`> [!NOTE]`) into ruled, book-style admonitions.
 * Any other blockquote is left alone.
 */
export default function remarkAdmonitions() {
  return (tree: Root) => {
    function walk(node: { type: string; children?: unknown[] }) {
      if (node.type === "blockquote") convert(node as Blockquote);
      for (const child of node.children ?? [])
        walk(child as Parameters<typeof walk>[0]);
    }
    walk(tree);
  };
}

function convert(quote: Blockquote) {
  const first = quote.children[0];
  if (first?.type !== "paragraph") return;
  const text = first.children[0];
  if (text?.type !== "text") return;
  const match = MARKER.exec(text.value);
  if (!match) return;
  const kind = match[1].toUpperCase() as Kind;

  text.value = text.value.slice(match[0].length);
  if (!text.value) first.children.shift();
  // A marker on its own line leaves a break or empty paragraph behind.
  if (first.children[0]?.type === "break") first.children.shift();
  if (!first.children.length) quote.children.shift();

  const label: Paragraph = {
    type: "paragraph",
    children: [{ type: "text", value: KINDS[kind] } satisfies Text],
    data: { hProperties: { className: ["admonition-label"] } },
  };
  quote.children.unshift(label);
  quote.data = {
    ...quote.data,
    hName: "aside",
    hProperties: {
      className: ["admonition", `admonition-${kind.toLowerCase()}`],
      "aria-label": KINDS[kind],
    },
  };
}
