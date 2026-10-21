import { PREFERENCE_REVIEW_CONTRACT_VERSION } from "../src/shared/types";

type ReviewFields = {
  decision: string;
  reason: string;
  citationText?: string;
  citationOrigin?: "editable_guide" | "protected_policy";
  citationId?: string;
  applies_to?: string;
  replacement_quote?: string;
};

export function preferenceReviewResponse(input: unknown, fields: ReviewFields) {
  const messages = Array.isArray(input) ? input as Record<string, unknown>[] : [];
  const first = messages[0] && typeof messages[0] === "object" ? messages[0] : {};
  const content = Array.isArray(first.content) ? first.content as Record<string, unknown>[] : [];
  const prompt = typeof content[0]?.text === "string" ? content[0].text : "";
  const marker = "FROZEN REQUEST\n";
  const offset = prompt.indexOf(marker);
  if (offset < 0) throw Error("The fixture did not receive a frozen preference-review request.");
  const request = JSON.parse(prompt.slice(offset + marker.length)) as {
    contract_version: string; catalog_id: string; module: string;
    editable_rules: { citation_id: string; text: string; origin: string }[];
    protected_rules: { citation_id: string; text: string; origin: string }[];
  };
  let citation_id = fields.citationId || "";
  if (!citation_id && fields.citationText) {
    const entries = [...request.editable_rules, ...request.protected_rules].filter((rule) =>
      rule.text === fields.citationText && (!fields.citationOrigin || rule.origin === fields.citationOrigin));
    if (entries.length !== 1) throw Error(`Expected one frozen rule for fixture citation; found ${entries.length}.`);
    citation_id = entries[0].citation_id;
  }
  return {
    contract_version: PREFERENCE_REVIEW_CONTRACT_VERSION,
    catalog_id: request.catalog_id,
    module: request.module,
    decision: fields.decision,
    reason: fields.reason,
    citation_id,
    applies_to: fields.applies_to || "Relevant materials and features",
    replacement_quote: fields.replacement_quote || "",
  };
}
