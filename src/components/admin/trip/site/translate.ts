import { adminFetch } from "../../../../lib/admin-fetch";
import { looksLikeHtml } from "../../../../lib/rich-text";
import { lines } from "./draft";

const plain = (words: string) =>
  words
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");

/** Portuguese to English, in the same order. Lists go one item at a time. */
export async function translate(
  sources: { source: string; list?: boolean }[],
): Promise<string[]> {
  const pieces = sources.map(({ source, list }) =>
    list ? lines(source) : [source],
  );
  const all = pieces.flat();
  const done: string[] = [];
  // The translation service takes at most 50 texts at a time.
  for (let i = 0; i < all.length; i += 25) {
    const texts = all.slice(i, i + 25);
    const { translated } = await adminFetch<{ translated: string[] }>(
      "/api/admin/translate",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texts }),
      },
    );
    if (translated?.length !== texts.length)
      throw new Error("A tradução veio incompleta. Tente outra vez.");
    done.push(
      ...translated.map((words, k) =>
        looksLikeHtml(texts[k]) ? words : plain(words),
      ),
    );
  }
  let at = 0;
  return pieces.map((piece) =>
    done.slice(at, (at += piece.length)).join("\n"),
  );
}
