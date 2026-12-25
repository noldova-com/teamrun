/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { MessageDetail } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";

export class ClippedNote {
  public readonly sequence: number;
  public readonly text: string;

  public constructor(sequence: number, text: string) {
    this.sequence = sequence;
    this.text = text;
  }

  public static of(detail: MessageDetail, path: string): ClippedNote | null {
    const clip = detail.clips.find(t => t.path === path);
    const value = clip?.valueIn(detail.toJson());
    return !Object.isString(value) || Object.isUndefined(clip) ? null : new ClippedNote(detail.sequence, Resources.formatOutputShown(value.length, clip.length));
  }
}
