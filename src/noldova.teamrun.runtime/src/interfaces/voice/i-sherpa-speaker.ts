/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ISherpaWave } from "./i-sherpa-wave.js";

export interface ISherpaSpeaker {
  generateAsync(request: { readonly text: string; readonly enableExternalBuffer: boolean; readonly generationConfig: object;
    readonly onProgress: (progress: { readonly samples: Float32Array }) => number }): Promise<ISherpaWave>;
}
