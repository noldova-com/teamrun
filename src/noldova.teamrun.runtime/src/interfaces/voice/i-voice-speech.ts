/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export interface IVoiceSpeech {
  sayAsync(text: string, goesOn: () => boolean, canWait: () => boolean, onSound: (sound: Float32Array) => void): Promise<void>;
}
