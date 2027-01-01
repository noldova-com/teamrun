/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Understood } from "../../models/voice/understood.js";
import { VoiceResources } from "./voice-resources.js";

export class Dictation {
  private readonly understand: (sound: Float32Array) => Promise<string>;
  private readonly settled: string[] = [];
  private pending: Float32Array = new Float32Array(0);
  private read: number = 0;
  private last: readonly string[] = [];

  public constructor(understand: (sound: Float32Array) => Promise<string>) {
    this.understand = understand;
  }

  public get isDue(): boolean {
    return this.pending.length - this.read >= VoiceResources.hearStep;
  }

  public add(sound: Float32Array): void {
    const joined = new Float32Array(this.pending.length + sound.length);
    joined.set(this.pending);
    joined.set(sound, this.pending.length);
    this.pending = joined;
  }

  public async understandAsync(isEnd: boolean): Promise<Understood> {
    const pause = isEnd ? null : Dictation.pauseOf(this.pending);
    if (!Object.isNull(pause)) {
      this.settle(await this.understand(this.pending.slice(0, pause)));
      this.pending = this.pending.slice(pause);
      this.last = [];
    }
    this.read = this.pending.length;
    const words = this.pending.length === 0 ? [] : Dictation.wordsOf(await this.understand(this.pending.slice()));
    if (isEnd) {
      this.settle(words.join(VoiceResources.wordSeparator));
      return new Understood(this.settled.join(VoiceResources.wordSeparator), String.empty);
    }
    const changed = words.findIndex((t, index) => t !== this.last[index]);
    const certain = Math.min(changed < 0 ? words.length : changed, Math.max(0, words.length - 1));
    this.last = words;
    return new Understood([...this.settled, ...words.slice(0, certain)].join(VoiceResources.wordSeparator), words.slice(certain).join(VoiceResources.wordSeparator));
  }

  private settle(text: string): void {
    const trimmed = text.trim();
    if (trimmed.length > 0)
      this.settled.push(trimmed);
  }

  private static wordsOf(text: string): readonly string[] {
    return text.split(VoiceResources.spacePattern).filter(t => t.length > 0);
  }

  private static pauseOf(sound: Float32Array): number | null {
    if (sound.length < VoiceResources.pieceLength)
      return null;
    const step = VoiceResources.loudnessStep;
    const loudness: number[] = [];
    for (let start = 0; start + step <= sound.length; start += step)
      loudness.push(Math.sqrt(sound.subarray(start, start + step).reduce((sum, t) => sum + t * t, 0) / step));
    const quiet = Math.max(VoiceResources.quietLoudness, Math.max(...loudness) * VoiceResources.quietShare);
    let run = 0;
    let found: number | null = null;
    for (const [index, value] of loudness.entries()) {
      run = value < quiet ? run + 1 : 0;
      if (run >= VoiceResources.pauseSteps && index * step >= VoiceResources.pieceLeast)
        found = (index + 1 - Math.floor(run / 2)) * step;
    }
    if (!Object.isNull(found) || sound.length < VoiceResources.pieceMost)
      return found;
    const from = Math.floor(loudness.length / 2);
    const quietest = loudness.slice(from).reduce((best, t, index, all) => t < Number(all[best]) ? index : best, 0);
    return (from + quietest) * step;
  }
}
