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

import { VoiceResources } from "./voice-resources.js";

export class VoiceFolder {
  public readonly root: string;

  public constructor(root: string) {
    this.root = root;
  }

  public get exists(): boolean {
    return [this.library, ...VoiceResources.hearFiles.map(t => this.hearing(t)), ...VoiceResources.sayFiles.map(t => this.saying(t)), this.voice].every(t => existsSync(t));
  }

  public get library(): string {
    return path.join(this.root, ...VoiceResources.librarySegments);
  }

  public get voice(): string {
    return path.join(this.root, VoiceResources.soundFile);
  }

  public hearing(file: string): string {
    return path.join(this.root, VoiceResources.hearFolder, file);
  }

  public saying(file: string): string {
    return path.join(this.root, VoiceResources.sayFolder, file);
  }
}
