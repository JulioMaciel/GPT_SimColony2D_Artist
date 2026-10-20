import type { Annotation } from "../shared/types";

export type HighlightGuideContextMode = "full-guide" | "targeted" | "protected-only";

export interface HighlightGuideContext {
  mode: HighlightGuideContextMode;
  text: string;
  fullGuideCharacters: number;
  sentGuideCharacters: number;
  omittedGuideCharacters: number;
}

const STOP_WORDS = new Set(`a about after again all also an and any are as at be because before being both but by can could did do does doing down during each few for from further had has have he her here hers herself him himself his how i if in into is it its itself just more most my myself no nor not of off on once only or other our ours ourselves out over own same she should so some such than that the their theirs them themselves then there these they this those through to too under until up us very was we were what when where which while who whom why will with would you your yours yourself yourselves`.split(" "));

function words(text: string) {
  return text.toLowerCase().match(/[\p{L}\p{N}]+/gu)?.filter((word) => word.length > 2 && !STOP_WORDS.has(word)) || [];
}

function explicitlyReferencesGuide(text: string) {
  return /\b(?:guide|guidelines?|rules?|preferences?|art direction)\b/i.test(text);
}

/**
 * Select only existing style-guide passages that help interpret this feedback.
 * Novelty and conflict checks still receive the complete current guide later.
 */
export function highlightGuideContext(guide: string, annotation: Pick<Annotation, "comment" | "turns">): HighlightGuideContext {
  const feedback = [annotation.comment, ...(annotation.turns || []).filter((turn) => turn.role === "user").map((turn) => turn.text)].join("\n");
  if (explicitlyReferencesGuide(feedback)) return {
    mode: "full-guide", text: guide, fullGuideCharacters: guide.length,
    sentGuideCharacters: guide.length, omittedGuideCharacters: 0,
  };

  const feedbackWords = new Set(words(feedback));
  const candidates: { heading: string; text: string; score: number; index: number }[] = [];
  let heading = "";
  let index = 0;
  for (const raw of guide.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (/^#{1,6}\s/.test(line)) {
      heading = line;
      continue;
    }
    if (line.startsWith("<!--") || line.includes("<!--")) continue;
    const overlap = words(line).filter((word) => feedbackWords.has(word));
    if (overlap.length) candidates.push({ heading, text: line, score: new Set(overlap).size, index: index++ });
  }

  const selected: string[] = [];
  const seen = new Set<string>();
  for (const candidate of candidates.sort((a, b) => b.score - a.score || a.index - b.index)) {
    const entry = [candidate.heading, candidate.text].filter(Boolean).join("\n");
    if (seen.has(entry) || entry.length > 900 || selected.join("\n\n").length + entry.length > 1800) continue;
    seen.add(entry);
    selected.push(entry);
    if (selected.length === 4) break;
  }
  const text = selected.join("\n\n");
  return {
    mode: text ? "targeted" : "protected-only", text,
    fullGuideCharacters: guide.length, sentGuideCharacters: text.length,
    omittedGuideCharacters: Math.max(0, guide.length - text.length),
  };
}
