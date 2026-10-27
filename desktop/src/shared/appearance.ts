export interface AppearanceSettings {
  density: "compact" | "comfortable";
  guidance: "minimal" | "expanded";
  sidebar: "labels" | "icons";
  gallerySize: "small" | "medium" | "large";
  textSize: "standard" | "large";
}

export const DEFAULT_APPEARANCE: Readonly<AppearanceSettings> = {
  density: "compact",
  guidance: "minimal",
  sidebar: "labels",
  gallerySize: "medium",
  textSize: "standard",
};

/** Older profiles and invalid individual values inherit the clean defaults. */
export function normalizeAppearance(value: unknown): AppearanceSettings {
  const saved = value && typeof value === "object" ? value as Record<string, unknown> : {};
  return {
    density: saved.density === "comfortable" ? "comfortable" : "compact",
    guidance: saved.guidance === "expanded" ? "expanded" : "minimal",
    sidebar: saved.sidebar === "icons" ? "icons" : "labels",
    gallerySize: saved.gallerySize === "small" || saved.gallerySize === "large" ? saved.gallerySize : "medium",
    textSize: saved.textSize === "large" ? "large" : "standard",
  };
}
