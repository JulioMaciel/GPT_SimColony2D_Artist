import type { NormalizedBounds, Point, Reference, StyleAnchorTopic } from "./types";

export const STYLE_ANCHOR_TOPICS: readonly StyleAnchorTopic[] = ["wall", "plant", "terrain", "prop"];
export const MAX_STYLE_ANCHORS = 3;

const TOPIC_TERMS: Record<StyleAnchorTopic, RegExp> = {
  wall: /\b(?:walls?|masonry|parapets?)\b/i,
  plant: /\b(?:plants?|trees?|shrubs?|bushes|flowers?|foliage)\b/i,
  terrain: /\b(?:terrain|ground|grass|soil|earth|dirt|sand|rocks?)\b/i,
  prop: /\b(?:props?|objects?|furniture|items?|weapons?|doors?|barrels?|crates?|chests?)\b/i,
};

export function mentionedStyleAnchorTopics(text: string): StyleAnchorTopic[] {
  return STYLE_ANCHOR_TOPICS.filter((topic) => TOPIC_TERMS[topic].test(text));
}

export function styleAnchorBounds(points: Point[]): NormalizedBounds | undefined {
  if (!Array.isArray(points) || points.length < 3 || points.some((point) => !Number.isFinite(point.x) ||
    !Number.isFinite(point.y) || point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1)) return;
  const left = Math.min(...points.map((point) => point.x)), right = Math.max(...points.map((point) => point.x)),
    top = Math.min(...points.map((point) => point.y)), bottom = Math.max(...points.map((point) => point.y));
  if (right <= left || bottom <= top) return;
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** Select at most one active anchor for each mentioned topic, in stable topic order. */
export function selectStyleAnchors(references: Reference[], text: string): Reference[] {
  const requested = mentionedStyleAnchorTopics(text);
  return requested.flatMap((topic) => {
    const anchor = references.find((reference) => reference.role === "Style anchor" &&
      reference.active !== false && reference.anchor_topic === topic);
    return anchor ? [anchor] : [];
  }).slice(0, MAX_STYLE_ANCHORS);
}
