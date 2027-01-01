/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ISherpaRecognizer } from "./i-sherpa-recognizer.js";
import type { ISherpaSpeaker } from "./i-sherpa-speaker.js";
import type { ISherpaWave } from "./i-sherpa-wave.js";

export interface ISherpa {
  readonly OfflineRecognizer: { createAsync(config: object): Promise<ISherpaRecognizer> };
  readonly OfflineTts: { createAsync(config: object): Promise<ISherpaSpeaker> };
  readonly GenerationConfig: new (config: object) => object;
  readWave(file: string, enableExternalBuffer: boolean): ISherpaWave;
}
