import type { GuideRule } from "./types";

export const LEARNED_RULES_MARKER = "LEARNED DRAWING PREFERENCES";
export const APPROVED_WALL_GUIDE_RULE = "Walls: keep masonry walls low-profile. Every wall run, vertical or horizontal, shows a narrow continuous cap and two short, readable lateral faces (left and right on vertical runs, north and south on horizontal runs) with visible block courses. Faces stay thin and never grow tall enough to overpower the cap or hide the cell above. Walls follow whole cells and straight cardinal axes, with no diagonal runs.";
export type LearnedRuleSource = GuideRule["source"];
export interface LearnedRuleContribution {
  source: LearnedRuleSource;
  applies_to: string;
  confidence: GuideRule["confidence"];
}
export interface LearnedRule {
  text: string;
  contributors: LearnedRuleContribution[];
}

const collapse = (text: string) => text.replace(/\s+/g, " ").trim();
export const learnedRuleKey = (text: string) => collapse(text).toLowerCase().replace(/[.!?;]+$/, "");
export function assertGuideRulesShareTopic(rules: Pick<GuideRule, "applies_to">[]) {
  const topics = rules.map((rule) => collapse(rule.applies_to).toLowerCase());
  if (topics.length < 2 || !topics[0] || topics.some((topic) => topic !== topics[0]))
    throw Error("Select at least two active guide rules from the same topic to merge.");
}
export function guideRulePieces(text: string) {
  const value = collapse(text.replace(/^[-*]\s+/, ""));
  return (value === APPROVED_WALL_GUIDE_RULE ? [value] : value.split(/(?<=[.!?])\s+(?=[A-Z])/))
    .map(collapse).filter(Boolean);
}
const validKind = (value: unknown): value is LearnedRuleSource["kind"] =>
  ["manual", "seed", "highlight", "reference", "score"].includes(String(value));

function sourceFromMarker(marker: string, id: string): LearnedRuleSource | undefined {
  if (marker === "HIGHLIGHT LEARNING") return { kind: "highlight", id };
  if (marker === "REFERENCE LEARNING") return { kind: "reference", id };
  if (marker === "STYLE PRACTICE LEARNINGS") return { kind: "score", id };
  return undefined;
}

export function learnedSourceForMarker(marker: string): LearnedRuleSource | undefined {
  const match = marker.match(/^(HIGHLIGHT LEARNING|REFERENCE LEARNING|STYLE PRACTICE LEARNINGS)(?:\s+(.*))?$/);
  if (!match) return undefined;
  const kind = match[1] === "HIGHLIGHT LEARNING" ? "highlight" : match[1] === "REFERENCE LEARNING" ? "reference" : "score";
  // The original score marker had no owner ID and represented every score
  // contribution. Keep that wildcard behavior for old readers and removals.
  const id = kind === "score" && !match[2] ? "*" : (match[2] || "").trim();
  return { kind, id };
}

function fallbackContribution(text: string, marker: string, sourceId: string, previous: GuideRule[]) {
  const old = previous.find((rule) => learnedRuleKey(rule.text) === learnedRuleKey(text));
  const source = sourceFromMarker(marker, sourceId) || old?.source || { kind: "seed" as const, id: "" };
  const contributors = old?.contributors?.length ? old.contributors : [{
    source: old?.source || source,
    applies_to: old?.applies_to || "General drawing style",
    confidence: old?.confidence || (source.kind === "score" ? "inferred" as const : "explicit" as const),
  }];
  // Older score blocks used a shared marker without a source ID. Their catalog is
  // the only source of per-rule provenance, so retain every recorded contributor.
  const result = contributors.map((contributor) => ({ ...contributor, source: { ...contributor.source } }));
  if (marker !== "STYLE PRACTICE LEARNINGS" && source && !result.some((item) => item.source.kind === source.kind && item.source.id === source.id))
    result.push({ source, applies_to: old?.applies_to || "General drawing style",
      confidence: source.kind === "score" ? "inferred" : "explicit" });
  return result;
}

function addRule(target: LearnedRule[], text: string, contributors: LearnedRuleContribution[]) {
  const cleaned = collapse(text.replace(/^[-*]\s+/, ""));
  if (!cleaned) return;
  const key = learnedRuleKey(cleaned);
  let rule = target.find((item) => learnedRuleKey(item.text) === key);
  if (!rule) {
    rule = { text: cleaned, contributors: [] };
    target.push(rule);
  }
  for (const contributor of contributors) {
    const normalized: LearnedRuleContribution = {
      source: { ...contributor.source },
      applies_to: collapse(contributor.applies_to) || "General drawing style",
      confidence: contributor.confidence,
    };
    if (!rule.contributors.some((existing) => existing.source.kind === normalized.source.kind &&
        existing.source.id === normalized.source.id && existing.applies_to === normalized.applies_to &&
        existing.confidence === normalized.confidence)) rule.contributors.push(normalized);
  }
}

function parseContributors(value: unknown): LearnedRuleContribution[] | undefined {
  if (!Array.isArray(value) || !value.length) return undefined;
  const parsed: LearnedRuleContribution[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") return undefined;
    const entry = item as Record<string, unknown>;
    const source = entry.source as Record<string, unknown> | undefined;
    if (!source || !validKind(source.kind) || typeof source.id !== "string" ||
        typeof entry.applies_to !== "string" || !["explicit", "inferred"].includes(String(entry.confidence))) return undefined;
    parsed.push({ source: { kind: source.kind, id: source.id }, applies_to: entry.applies_to,
      confidence: entry.confidence as GuideRule["confidence"] });
  }
  return parsed;
}

/** Read both the consolidated representation and legacy per-source marker blocks. */
export function readLearnedRules(text: string, previous: GuideRule[] = []): LearnedRule[] {
  const result: LearnedRule[] = [];
  const lines = text.split(/\r?\n/);
  let marker = "", markerId = "", topic = "General drawing style";
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    const begin = line.match(/^\s*<!-- BEGIN (LEARNED DRAWING PREFERENCES|STYLE PRACTICE LEARNINGS|HIGHLIGHT LEARNING|REFERENCE LEARNING)\s*(.*?) -->\s*$/);
    if (begin) { marker = begin[1]; markerId = begin[2].trim(); topic = "General drawing style"; continue; }
    if (marker && line.includes(`<!-- END ${marker}${markerId ? ` ${markerId}` : ""} -->`)) { marker = ""; markerId = ""; topic = "General drawing style"; continue; }
    if (!marker) continue;
    if (/^\s*###+\s/.test(line)) { topic = collapse(line.replace(/^\s*###+\s*/, "")) || topic; continue; }
    const metadata = line.match(/^\s*<!-- RULE (.+) -->\s*$/);
    if (metadata && marker === LEARNED_RULES_MARKER) {
      let contributors: LearnedRuleContribution[] | undefined;
      try {
        const parsed = JSON.parse(metadata[1]) as Record<string, unknown>;
        contributors = parseContributors(parsed.contributors);
      } catch { /* malformed metadata falls back to the saved catalog below */ }
      const next = lines[index + 1]?.match(/^\s*[-*]\s+(.*)$/);
      if (next) {
        const sentence = next[1].trim();
        const pieces = guideRulePieces(sentence);
        for (const piece of pieces)
          addRule(result, piece, contributors || fallbackContribution(piece, marker, markerId, previous));
        index++;
      }
      continue;
    }
    const bullet = line.match(/^\s*[-*]\s+(.*)$/);
    if (!bullet || /^\s*<!--/.test(line)) continue;
    const pieces = guideRulePieces(bullet[1]);
    for (const piece of pieces) {
      const old = previous.find((rule) => learnedRuleKey(rule.text) === learnedRuleKey(piece));
      const contributors = fallbackContribution(piece, marker, markerId, previous).map((item) => ({
        ...item, applies_to: old ? item.applies_to : topic,
      }));
      addRule(result, piece, contributors);
    }
  }
  return result;
}

function removeLearnedSections(text: string) {
  const lines = text.split(/\r?\n/), kept: string[] = [];
  let removing = "", removingId = "";
  for (const line of lines) {
    if (!removing) {
      const begin = line.match(/^\s*<!-- BEGIN (LEARNED DRAWING PREFERENCES|STYLE PRACTICE LEARNINGS|HIGHLIGHT LEARNING|REFERENCE LEARNING)\s*(.*?) -->\s*$/);
      if (begin) { removing = begin[1]; removingId = begin[2].trim(); continue; }
      kept.push(line);
      continue;
    }
    if (line.includes(`<!-- END ${removing}${removingId ? ` ${removingId}` : ""} -->`)) { removing = ""; removingId = ""; }
  }
  if (removing) throw Error("The art guide has an incomplete learned-preference marker; its text was preserved.");
  return kept.join("\n").replace(/^\s*[-*]\s*$/gm, "").replace(/\n{3,}/g, "\n\n").trim();
}

function renderLearnedRules(rules: LearnedRule[]) {
  if (!rules.length) return "";
  const groups = new Map<string, LearnedRule[]>();
  for (const rule of rules) {
    const topic = [...new Set(rule.contributors.map((item) => collapse(item.applies_to) || "General drawing style"))].join("; ") || "General drawing style";
    const group = groups.get(topic) || [];
    group.push(rule);
    groups.set(topic, group);
  }
  const parts = [`## Learned preferences`];
  for (const [topic, group] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
    parts.push(`### ${topic}`);
    for (const rule of [...group].sort((a, b) => learnedRuleKey(a.text).localeCompare(learnedRuleKey(b.text)))) {
      const contributors = rule.contributors.map((item) => ({
        source: item.source, applies_to: item.applies_to, confidence: item.confidence,
      }));
      parts.push(`<!-- RULE ${JSON.stringify({ contributors })} -->\n- ${rule.text}`);
    }
  }
  return `<!-- BEGIN ${LEARNED_RULES_MARKER} -->\n${parts.join("\n\n")}\n<!-- END ${LEARNED_RULES_MARKER} -->`;
}

export function mergeLearnedRules(base: string, accepted: string[], options: {
  source: LearnedRuleSource;
  scopes?: Record<string, string>;
  superseded?: Record<string, string>;
  previousRules?: GuideRule[];
}) {
  const rules = readLearnedRules(base, options.previousRules);
  const hasSource = rules.some((rule) => rule.contributors.some((item) => item.source.kind === options.source.kind &&
    (options.source.id === "*" || item.source.id === options.source.id)));
  if (!accepted.some((item) => item.trim()) && !Object.keys(options.superseded || {}).length && !hasSource) return base;
  const retained: LearnedRule[] = [];
  for (const rule of rules) {
    const contributors = rule.contributors.filter((item) => item.source.kind !== options.source.kind ||
      (options.source.id !== "*" && item.source.id !== options.source.id));
    if (Object.keys(options.superseded || {}).some((old) => learnedRuleKey(old) === learnedRuleKey(rule.text))) continue;
    if (contributors.length) addRule(retained, rule.text, contributors);
  }
  const confidence: GuideRule["confidence"] = options.source.kind === "score" ? "inferred" : "explicit";
  for (const proposal of accepted) if (proposal.trim()) {
    const old = rules.find((rule) => learnedRuleKey(rule.text) === learnedRuleKey(proposal));
    const prior = old?.contributors.find((item) => item.source.kind === options.source.kind &&
      (options.source.id === "*" || item.source.id === options.source.id));
    addRule(retained, proposal, [{
      source: { ...options.source },
      applies_to: options.scopes?.[proposal] || prior?.applies_to || "General drawing style",
      confidence: prior?.confidence || confidence,
    }]);
  }
  const cleaned = removeLearnedSections(base);
  const rendered = renderLearnedRules(retained);
  return rendered ? `${cleaned}${cleaned ? "\n\n" : ""}${rendered}` : cleaned;
}

/** Replace a human-selected set of guide rules with one human-approved rule. */
export function mergeSelectedGuideRules(base: string, selected: { text: string; applies_to: string }[], mergedText: string,
  previousRules: GuideRule[] = []) {
  const merged = collapse(mergedText);
  assertGuideRulesShareTopic(selected);
  const selectedByKey = new Map<string, { text: string; applies_to: string }>();
  for (const rule of selected) {
    const key = learnedRuleKey(rule.text);
    if (key) selectedByKey.set(key, rule);
  }
  if (selectedByKey.size < 2) throw Error("Select at least two different active guide rules to merge.");
  if (!merged || selectedByKey.has(learnedRuleKey(merged))) throw Error("The merged rule must combine the selected rules into new wording.");

  const lines = base.split(/\r?\n/), kept: string[] = [];
  let managed = "", managedId = "";
  for (const line of lines) {
    if (!managed) {
      const begin = line.match(/^\s*<!-- BEGIN (LEARNED DRAWING PREFERENCES|STYLE PRACTICE LEARNINGS|HIGHLIGHT LEARNING|REFERENCE LEARNING)\s*(.*?) -->\s*$/);
      if (begin) { managed = begin[1]; managedId = begin[2].trim(); kept.push(line); continue; }
      const bullet = line.match(/^(\s*[-*]\s+)?(.*)$/)!;
      const sentences = guideRulePieces(bullet[2]);
      const remaining = sentences.filter((part) => !selectedByKey.has(learnedRuleKey(part)));
      if (remaining.length === sentences.length) kept.push(line);
      else if (remaining.length) kept.push(`${bullet[1] || ""}${remaining.join(" ")}`);
      continue;
    }
    kept.push(line);
    if (line.includes(`<!-- END ${managed}${managedId ? ` ${managedId}` : ""} -->`)) { managed = ""; managedId = ""; }
  }
  if (managed) throw Error("The art guide has an incomplete learned-preference marker; its text was preserved.");

  const superseded = Object.fromEntries([...selectedByKey.values()].map((rule) => [rule.text, merged]));
  const scopes = { [merged]: [...new Set([...selectedByKey.values()].map((rule) => collapse(rule.applies_to)).filter(Boolean))].join("; ") || "General drawing style" };
  const cleaned = kept.join("\n").replace(/^\s*[-*]\s*$/gm, "").replace(/\n{3,}/g, "\n\n").trim();
  return {
    text: mergeLearnedRules(cleaned, [merged], { source: { kind: "manual", id: "" }, scopes, superseded, previousRules }),
    superseded_rules: superseded,
    rule_scopes: scopes,
  };
}

/** Replace managed learned sections from application-owned rule state. */
export function replaceLearnedRules(base: string, rules: LearnedRule[]) {
  const cleaned = removeLearnedSections(base);
  const rendered = renderLearnedRules(rules);
  return rendered ? `${cleaned}${cleaned ? "\n\n" : ""}${rendered}` : cleaned;
}

/** Consolidate legacy blocks without changing their active contributors. */
export function consolidateLearnedRules(base: string, previousRules: GuideRule[] = []) {
  const rules = readLearnedRules(base, previousRules);
  const cleaned = removeLearnedSections(base);
  const rendered = renderLearnedRules(rules);
  return rendered ? `${cleaned}${cleaned ? "\n\n" : ""}${rendered}` : cleaned;
}

export function learnedRuleContributions(rules: LearnedRule[]) {
  return rules.flatMap((rule) => rule.contributors.map((contributor) => ({
    text: rule.text,
    source: { ...contributor.source },
    applies_to: contributor.applies_to,
    confidence: contributor.confidence,
  })));
}

export function learnedRuleOccurrenceCounts(text: string) {
  const counts = new Map<string, number>();
  const lines = text.split(/\r?\n/);
  let marker = "";
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    const begin = line.match(/^\s*<!-- BEGIN (LEARNED DRAWING PREFERENCES|STYLE PRACTICE LEARNINGS|HIGHLIGHT LEARNING|REFERENCE LEARNING)\s*(.*?) -->\s*$/);
    if (begin) { marker = begin[1]; continue; }
    if (marker && line.includes(`<!-- END ${marker}`)) { marker = ""; continue; }
    if (!marker) continue;
    let value = "";
    if (marker === LEARNED_RULES_MARKER && /^\s*<!-- RULE /.test(line)) {
      value = lines[index + 1]?.replace(/^\s*[-*]\s+/, "").trim() || "";
      index++;
    } else {
      const bullet = line.match(/^\s*[-*]\s+(.*)$/);
      if (bullet) value = bullet[1];
      else if (!line.trim() || /^\s*#+\s/.test(line) || /^\s*<!--/.test(line)) continue;
      else value = line.trim();
    }
    for (const sentence of guideRulePieces(value)) {
      const key = learnedRuleKey(sentence);
      if (key) counts.set(key, (counts.get(key) || 0) + 1);
    }
  }
  return counts;
}

export function learnedRuleTextForSource(rules: LearnedRule[], source: LearnedRuleSource, wildcard = false) {
  return rules.flatMap((rule) => rule.contributors.some((item) => item.source.kind === source.kind &&
    (wildcard || source.id === "*" || item.source.id === source.id)) ? [rule.text] : []).join("\n");
}
