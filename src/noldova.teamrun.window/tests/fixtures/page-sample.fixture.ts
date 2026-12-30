/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class PageSample {
  public readonly gapMs: number;
  public readonly frames: number;
  public readonly frameMs: number;
  public readonly commands: readonly string[];

  public constructor(gapMs: number, frames: number, frameMs: number, commands: readonly string[]) {
    this.gapMs = gapMs;
    this.frames = frames;
    this.frameMs = frameMs;
    this.commands = commands;
  }
}
