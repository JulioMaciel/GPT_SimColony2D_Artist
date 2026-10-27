import { contextBridge, ipcRenderer } from "electron";
import type { Command, CommandMap, StudioBridge } from "../shared/types";
const commands = new Set([
  "snapshot",
  "createArtReview",
  "importArtReviews",
  "saveArtReview",
  "exportArtReviews",
  "createScene",
  "createCreature",
  "deriveCreature",
  "promoteCreatureFeatures",
  "deriveTerrain",
  "derivePaths",
  "deriveWalls",
  "updateScene",
  "saveDraft",
  "generate",
  "redrawLatest",
  "retryJob",
  "checkCorrections",
  "recoverCorrectionReview",
  "cancel",
  "importPng",
  "decide",
  "learnFromScores",
  "saveSettings",
  "saveAppearance",
  "saveRandomOptions",
  "selectLibrary",
  "importGodot",
  "exportPng",
  "addReference",
  "saveStyleAnchor",
  "saveLearningStyleAnchor",
  "updateStyleAnchor",
  "removeStyleAnchor",
  "removeReference",
  "saveGuide",
  "requestGuideRuleMerge",
  "saveGuideRuleMerge",
  "annotate",
  "analyzeAnnotation",
  "editAnnotationInstruction",
  "rememberAnnotation",
  "applyAnnotation",
  "practiceFeedback",
  "practiceDraft",
  "retryLearning",
  "createLearning",
  "discussReference",
  "applyLearning",
]);
const bridge: StudioBridge = {
  async invoke<K extends Command>(command: K, input: CommandMap[K]["input"]) {
    if (!commands.has(command)) throw Error("Unknown application action.");
    const result = await ipcRenderer.invoke("studio:command", command, input);
    if (!result.ok) throw Error(result.error);
    return result.value;
  },
  onChanged(callback) {
    const listener = () => callback();
    ipcRenderer.on("studio:changed", listener);
    return () => ipcRenderer.removeListener("studio:changed", listener);
  },
  onBeforeClose(callback) {
    const listener = () => {
      void callback()
        .then(() => ipcRenderer.send("studio:flushed", { ok: true }))
        .catch((error) =>
          ipcRenderer.send("studio:flushed", {
            ok: false,
            error:
              error instanceof Error
                ? error.message
                : "The draft could not be saved.",
          }),
        );
    };
    ipcRenderer.on("studio:before-close", listener);
    return () => ipcRenderer.removeListener("studio:before-close", listener);
  },
  imageUrl(file) {
    return file ? `art://image/${encodeURIComponent(file)}` : "";
  },
};
contextBridge.exposeInMainWorld("studio", bridge);
