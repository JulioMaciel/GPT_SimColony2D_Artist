import { defaultRandomOptions, pickSceneOption, type RandomOptions } from "../shared/random-options";
import type { Library } from "../shared/types";

export function chooseRandomSceneSetting(
  library: Pick<Library, "scenes" | "revisions">,
  random = Math.random,
  options: RandomOptions["scenes"] = defaultRandomOptions().scenes,
) {
  return pickSceneOption(library, options, random).name;
}
