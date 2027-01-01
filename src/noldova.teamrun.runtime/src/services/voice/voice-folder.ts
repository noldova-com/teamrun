/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync } from "node:fs";
import path from "node:path";

import "@noldova/context.core";

import { Resources } from "../../resources.js";

export class VoiceFolder {
  public readonly root: string;

  public constructor(root: string) {
    this.root = root;
  }

  public get exists(): boolean {
    return [this.library, ...Resources.voiceHearFiles.map(t => this.hearing(t)), ...Resources.voiceSayFiles.map(t => this.saying(t)), this.voice].every(t => existsSync(t));
  }

  public get library(): string {
    return path.join(this.root, ...Resources.voiceLibrarySegments);
  }

  public get voice(): string {
    return path.join(this.root, Resources.voiceSoundFile);
  }

  public hearing(file: string): string {
    return path.join(this.root, Resources.voiceHearFolder, file);
  }

  public saying(file: string): string {
    return path.join(this.root, Resources.voiceSayFolder, file);
  }
}
