export interface Snippet {
  source: string;
  language?: string;
  meta?: string;
}

export interface HighlightedLine {
  text: string;
  kind: "added" | "removed" | "context";
  highlighted: boolean;
  /** Book-style callout number shown at the end of the line. */
  callout?: number;
  indent: number;
  tokens: { content: string; style: string }[];
}
export interface HighlightedSnippet {
  language: string;
  title: string;
  /** Figure caption, numbered "Example N-M" on post pages. */
  caption?: string;
  copy: string;
  lines: HighlightedLine[];
}
export type CodeExampleProps = { id: string } & (
  | {
      kind: "standalone";
      snippet: HighlightedSnippet;
      snippets?: never;
      label?: never;
      defaultLanguage?: never;
    }
  | {
      kind: "file";
      snippets: HighlightedSnippet[];
      label: string;
      snippet?: never;
      defaultLanguage?: never;
    }
  | {
      kind: "language";
      snippets: HighlightedSnippet[];
      label: string;
      defaultLanguage?: string;
      snippet?: never;
    }
);
