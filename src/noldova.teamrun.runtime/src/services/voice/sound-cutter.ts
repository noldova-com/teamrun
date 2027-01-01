/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { VoiceResources } from "./voice-resources.js";

export class SoundCutter {
  private readonly least: number;
  private readonly onSound: (sound: Float32Array) => void;
  private held: Float32Array = new Float32Array(0);
  private hasBegun: boolean = false;

  public constructor(least: number, onSound: (sound: Float32Array) => void) {
    this.least = least;
    this.onSound = onSound;
  }

  public get isBegun(): boolean {
    return this.hasBegun;
  }

  public add(sound: Float32Array): void {
    const joined = new Float32Array(this.held.length + sound.length);
    joined.set(this.held);
    joined.set(sound, this.held.length);
    this.held = joined;
    if (this.hasBegun || this.canBegin())
      this.tell(this.held.findLastIndex(t => SoundCutter.isLoud(t)) + 1);
  }

  public end(): void {
    if (!this.hasBegun)
      this.cutStart();
    const end = Math.min(this.held.length, this.held.findLastIndex(t => SoundCutter.isLoud(t)) + 1 + VoiceResources.sayQuietSamples);
    const fade = Math.min(end, VoiceResources.sayFadeSamples);
    for (let index = 0; index < fade; index++)
      this.held[end - 1 - index] = (this.held[end - 1 - index] ?? 0) * index / fade;
    this.tell(end);
  }

  private canBegin(): boolean {
    this.cutStart();
    this.hasBegun = this.held.length >= this.least;
    return this.hasBegun;
  }

  private cutStart(): void {
    const first = this.held.findIndex(t => SoundCutter.isLoud(t));
    this.held = this.held.slice(Math.max(0, (first < 0 ? this.held.length : first) - VoiceResources.sayQuietSamples));
    if (first < 0)
      return;
    const fade = Math.min(first, VoiceResources.sayFadeSamples);
    for (let index = 0; index < fade; index++)
      this.held[index] = (this.held[index] ?? 0) * index / fade;
  }

  private tell(end: number): void {
    if (end > 0)
      this.onSound(this.held.slice(0, end));
    this.held = this.held.slice(end);
  }

  private static isLoud(sample: number): boolean {
    return Math.abs(sample) > VoiceResources.sayQuiet;
  }
}
