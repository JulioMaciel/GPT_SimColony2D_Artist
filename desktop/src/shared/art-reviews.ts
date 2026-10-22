export const ART_REVIEW_FORMAT = "stronghold-art-review/v1" as const;
export const ART_REVIEW_VERDICTS = ["a", "b", "tie", "neither", "unsure"] as const;
export type ArtReviewVerdict = typeof ART_REVIEW_VERDICTS[number];
export const artReviewVerdictLabel: Record<ArtReviewVerdict, string> = {
  a: "A is better", b: "B is better", tie: "Both work equally well", neither: "Neither works", unsure: "Unsure",
};
export const interpretationReviewVerdictLabel: Record<ArtReviewVerdict, string> = {
  a: "Only A preserves my request", b: "Only B preserves my request", tie: "Both preserve my request", neither: "Neither preserves my request", unsure: "Unsure",
};
export function reviewVerdictLabel(kind: "images" | "interpretations", verdict: ArtReviewVerdict) {
  return (kind === "interpretations" ? interpretationReviewVerdictLabel : artReviewVerdictLabel)[verdict];
}
export interface ArtReviewImage {
  image_path: string;
  sha256: string;
  width: number;
  height: number;
  revision_id?: string;
  scene_id?: string;
}
export interface ArtReviewOption { label: string; text?: string; image?: ArtReviewImage }
export interface ArtReviewJudgment {
  id: string;
  case_sha256: string;
  verdict: ArtReviewVerdict;
  note: string;
  reviewed_at: string;
  source: "human_desktop";
}
export interface ArtReviewCase {
  id: string;
  title: string;
  kind: "images" | "interpretations";
  request: string;
  source_image?: ArtReviewImage;
  a: ArtReviewOption;
  b: ArtReviewOption;
  details: { label: string; image: ArtReviewImage }[];
  criteria: string[];
  sha256: string;
  judgments: ArtReviewJudgment[];
}
export interface ArtReviewSet {
  id: string;
  title: string;
  created_at: string;
  content_sha256: string;
  provenance: Record<string, string>;
  cases: ArtReviewCase[];
}
export interface CreateArtReviewInput {
  revisionA: string;
  revisionB: string;
  request: string;
  title: string;
}
export interface SaveArtReviewInput {
  setId: string;
  caseId: string;
  caseSha256: string;
  previousJudgmentId: string;
  verdict: ArtReviewVerdict;
  note: string;
}
export function latestArtReview(item: ArtReviewCase) { return item.judgments.at(-1); }

/** Self-contained interchange: image keys refer only to embedded PNG assets. */
export interface ArtReviewBundle {
  schema: typeof ART_REVIEW_FORMAT;
  title: string;
  provenance?: Record<string, string>;
  assets: Record<string, { png_base64: string; sha256?: string; revision_id?: string; scene_id?: string }>;
  cases: {
    id: string;
    title: string;
    kind: ArtReviewCase["kind"];
    request: string;
    source_image?: string;
    a: { label: string; text?: string; image?: string };
    b: { label: string; text?: string; image?: string };
    details?: { label: string; image: string }[];
    criteria?: string[];
  }[];
}
