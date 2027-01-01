/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Resources } from "../../resources.js";

export class VoiceSound {
  public static toSamples(sound: string): Float32Array {
    const bytes = Buffer.from(sound, Resources.voiceSoundEncoding);
    const samples = new Float32Array(Math.floor(bytes.length / Resources.voiceSampleBytes));
    for (let index = 0; index < samples.length; index++)
      samples[index] = bytes.readInt16LE(index * Resources.voiceSampleBytes) / Resources.voiceLoudest;
    return samples;
  }

  public static fromSamples(samples: Float32Array): string {
    const bytes = Buffer.alloc(samples.length * Resources.voiceSampleBytes);
    for (const [index, sample] of samples.entries())
      bytes.writeInt16LE(Math.round(Math.max(-1, Math.min(1, sample)) * (Resources.voiceLoudest - 1)), index * Resources.voiceSampleBytes);
    return bytes.toString(Resources.voiceSoundEncoding);
  }
}
