/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../../resources.js";

export class NpmOutput {
  private readonly text: string;

  public constructor(text: string) {
    this.text = text;
  }

  public get reason(): string | null {
    const lines = this.text.split(Resources.lineBreakPattern)
      .filter(t => !Resources.npmNoticePattern.test(t))
      .map(t => t.replace(Resources.npmErrorPattern, String.empty).trim())
      .filter(t => t.length > 0 && !Resources.npmFieldPattern.test(t))
      .map(t => t.replace(Resources.npmTagPattern, String.empty));
    return lines.find(t => Resources.npmSentencePattern.test(t)) ?? lines[0] ?? null;
  }
}
