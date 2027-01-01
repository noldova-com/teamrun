/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../../resources.js";

export class SoundLeveler {
  private readonly canWait: () => boolean;
  private readonly onSound: (sound: Float32Array) => void;
  private heard: Float32Array = new Float32Array(0);
  private gain: number | null = null;

  public constructor(canWait: () => boolean, onSound: (sound: Float32Array) => void) {
    this.canWait = canWait;
    this.onSound = onSound;
  }

  public add(sound: Float32Array): void {
    this.heard = SoundLeveler.join(this.heard, sound);
    if (Object.isNull(this.gain)) {
      if (this.heard.length < Resources.voiceLevelAhead || this.canWait())
        return;
      this.gain = Math.sqrt(SoundLeveler.gainOf(this.heard) / Resources.voiceLevelStart * Resources.voiceLevelUsual);
      this.tell(this.heard, this.gain);
    } else
      this.follow(sound, this.gain);
  }

  public end(): void {
    if (Object.isNull(this.gain))
      this.tell(this.heard, SoundLeveler.gainOf(this.heard));
  }

  private follow(sound: Float32Array, gain: number): void {
    const most = Resources.voiceLevelTurn ** (sound.length / Resources.voiceSayRate);
    this.gain = Math.max(gain / most, Math.min(gain * most, SoundLeveler.gainOf(this.heard)));
    this.tell(sound, gain, this.gain);
  }

  private tell(sound: Float32Array, from: number, to: number = from): void {
    if (sound.length > 0)
      this.onSound(sound.map((t, i) => SoundLeveler.bend(t * (from + (to - from) * i / sound.length))));
  }

  private static join(first: Float32Array, second: Float32Array): Float32Array {
    const joined = new Float32Array(first.length + second.length);
    joined.set(first);
    joined.set(second, first.length);
    return joined;
  }

  private static gainOf(sound: Float32Array): number {
    const powers: number[] = [];
    let last = 0;
    let kept = 0;
    for (let start = 0; start + Resources.voiceLevelStep <= sound.length; start += Resources.voiceLevelStep) {
      let sum = 0;
      for (const sample of sound.subarray(start, start + Resources.voiceLevelStep)) {
        kept = Resources.voiceLevelRumble * (kept + sample - last);
        last = sample;
        sum += kept * kept;
      }
      powers.push(sum / Resources.voiceLevelStep);
    }
    const least = Math.max(...powers) * Resources.voiceLevelShare ** 2;
    const spoken = powers.filter(t => t > least);
    const loudness = Math.sqrt(spoken.reduce((sum, t) => sum + t, 0) / spoken.length);
    return loudness > 0 ? Math.max(1 / Resources.voiceLevelMost, Math.min(Resources.voiceLevelMost, Resources.voiceLevel / loudness)) : 1;
  }

  private static bend(sample: number): number {
    const over = Math.abs(sample) - Resources.voiceLevelKnee;
    const room = 1 - Resources.voiceLevelKnee;
    return over > 0 ? Math.sign(sample) * (Resources.voiceLevelKnee + room * Math.tanh(over / room)) : sample;
  }
}
