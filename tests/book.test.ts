import { test } from "node:test";
import assert from "node:assert/strict";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { toHtml } from "hast-util-to-html";
import type { Root } from "mdast";
import { calloutGlyph, parseCallout } from "../src/code/callouts.ts";
import { prepareSnippet, highlightSnippet } from "../src/code/snippets.server.ts";
import remarkCode from "../src/code/markdown.server.ts";
import remarkAdmonitions from "../src/blog/admonitions.server.ts";
import { chapters, readingMinutes } from "../src/blog/chapters.ts";

function render(markdown: string) {
  const processor = unified().use(remarkParse).use(remarkCode).use(remarkAdmonitions).use(remarkRehype);
  return toHtml(processor.runSync(processor.parse(markdown) as Root) as never);
}

test("callout comments become numbered marks and leave copied code clean", () => {
  assert.deepEqual(parseCallout("const a = 1; // <1>"), { text: "const a = 1;", callout: 1 });
  assert.deepEqual(parseCallout("x = 1  # <12>"), { text: "x = 1", callout: 12 });
  assert.deepEqual(parseCallout("<p>hi</p> <!-- <3> -->"), { text: "<p>hi</p>", callout: 3 });
  assert.deepEqual(parseCallout("const list: Array<1> = [];"), { text: "const list: Array<1> = [];" });
  const snippet = prepareSnippet("a(); // <1>\nb();", "");
  assert.equal(snippet.copy, "a();\nb();");
  assert.equal(snippet.lines[0].callout, 1);
  assert.equal(calloutGlyph(1), "❶");
  assert.equal(calloutGlyph(10), "❿");
  assert.equal(calloutGlyph(11), "(11)");
});

test("captions come from fence meta", () => {
  assert.equal(highlightSnippet({ source: "x", language: "ts", meta: 'caption="Bounds"' }).caption, "Bounds");
  assert.equal(highlightSnippet({ source: "x", language: "ts" }).caption, undefined);
});

test("an ordered list after a fence with callouts explains them", () => {
  assert.match(render("```ts\na(); // <1>\n```\n\n1. Why"), /<ol class="code-callouts">/);
  assert.doesNotMatch(render("```ts\na();\n```\n\n1. Why"), /code-callouts/);
});

test("GitHub-style alerts become labelled admonitions; other quotes stay quotes", () => {
  const note = render("> [!NOTE]\n> Mind the gap.");
  assert.match(note, /<aside class="admonition admonition-note" aria-label="Note">/);
  assert.match(note, /<p class="admonition-label">Note<\/p>/);
  assert.match(note, /Mind the gap\./);
  assert.doesNotMatch(note, /\[!NOTE\]/);
  assert.match(render("> [!warning] Inline."), /admonition-warning[\s\S]*Inline\./);
  assert.match(render("> Just a quote."), /<blockquote>/);
});

test("chapters number posts oldest first and link neighbours", () => {
  const post = (id: string, day: number) => ({
    id, body: "word ".repeat(460), data: { title: id, createdDate: new Date(2026, 0, day) },
  });
  const book = chapters([post("c", 3), post("a", 1), post("b", 2)]);
  assert.equal(book.get("a")?.number, 1);
  assert.equal(book.get("b")?.previous?.href, "/blog/a/");
  assert.equal(book.get("b")?.next?.number, 3);
  assert.equal(book.get("c")?.next, undefined);
  assert.equal(book.get("a")?.readingMinutes, 2);
  assert.equal(readingMinutes(""), 1);
});
