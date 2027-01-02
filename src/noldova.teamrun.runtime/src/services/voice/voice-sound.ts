/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { VoiceResources } from "./voice-resources.js";

export class VoiceSound {
  public static isSound(text: string): boolean {
    const bytes = Buffer.from(text, VoiceResources.soundEncoding);
    return bytes.length > 0 && bytes.length % VoiceResources.sampleBytes === 0 && bytes.toString(VoiceResources.soundEncoding) === text;
  }

  public static toSamples(sound: string): Float32Array {
    const bytes = Buffer.from(sound, VoiceResources.soundEncoding);
    const samples = new Float32Array(Math.floor(bytes.length / VoiceResources.sampleBytes));
    for (let index = 0; index < samples.length; index++)
      samples[index] = bytes.readInt16LE(index * VoiceResources.sampleBytes) / VoiceResources.loudest;
    return samples;
  }

  public static fromSamples(samples: Float32Array): string {
    const bytes = Buffer.alloc(samples.length * VoiceResources.sampleBytes);
    for (const [index, sample] of samples.entries())
      bytes.writeInt16LE(Math.round(Math.max(-1, Math.min(1, sample)) * (VoiceResources.loudest - 1)), index * VoiceResources.sampleBytes);
    return bytes.toString(VoiceResources.soundEncoding);
  }
}
