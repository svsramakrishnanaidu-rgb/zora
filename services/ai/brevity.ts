/**
 * Short reply rule for every Professor Zora surface: providers, languages, streaming
 * and local fallbacks. One useful hint or guiding question at a time.
 */

export const MAX_REPLY_LINES = 4;

export const REPLY_RULES = [
  "Reply length rule for every answer, in every language: use 1 to 3 short lines, never more than 4 lines.",
  "Give one useful hint or one guiding question at a time.",
  "Never reveal a graded answer, a complete solution, the correct quiz option, answer choices, or copy-ready graded code.",
  "Explain the idea and give one actionable next step. If the learner made a mistake, say why it happens in one short line.",
  "Match the wording to the learner's level. Beginners get everyday words; advanced learners may hear the technical term.",
  "Shorten at sentence boundaries when needed. Do not cut a sentence in half.",
].join(" ");

const SENTENCE_END = /(?<=[A-Za-z\u00C0-\u024F\u0900-\u097F\u0C00-\u0C7F)\]"'।.!?])[.!?।](?:["')\]]?)\s+/;

/** Shortens a finished reply to complete sentences, at most `maxLines` lines. */
export function shortReply(text: string, maxLines = MAX_REPLY_LINES): string {
  const clean = text.replace(/\r\n/g, "\n").trim();
  if (!clean) return clean;
  const parts = clean
    .split(/\n+/)
    .flatMap((line) => line.split(SENTENCE_END))
    .map((part) => part.trim())
    .filter(Boolean);
  const out: string[] = [];
  for (const part of parts) {
    if (out.length >= maxLines) break;
    out.push(part);
  }
  return out.join("\n");
}

/**
 * Online limiter for a token stream. Complete sentences are let through up to
 * the line limit. Once the limit is reached the rest of the stream is dropped.
 * The final tail is only kept when the model stopped on its own.
 */
export function createReplyLimiter(maxLines = MAX_REPLY_LINES) {
  let buffer = "";
  let emitted = 0;

  const takeSentences = (): string => {
    let out = "";
    for (;;) {
      if (emitted >= maxLines) {
        buffer = "";
        break;
      }
      const match = SENTENCE_END.exec(buffer);
      if (!match || match.index === undefined) break;
      const end = match.index + match[0].length;
      const sentence = buffer.slice(0, end).trim();
      buffer = buffer.slice(end);
      if (!sentence) continue;
      out += `${sentence}\n`;
      emitted += 1;
    }
    return out;
  };

  return {
    push(delta: string): string {
      if (emitted >= maxLines) return "";
      buffer += delta;
      return takeSentences();
    },
    end(includeTail = true): string {
      let out = takeSentences();
      if (includeTail && emitted < maxLines) {
        const rest = buffer.trim();
        buffer = "";
        if (rest) {
          out += `${rest}\n`;
          emitted += 1;
        }
      }
      buffer = "";
      return out;
    },
  };
}
