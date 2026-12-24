/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ApprovalKind } from "@noldova/teamrun.protocol";

export class AnsweredFontCase {
  public readonly name: string;
  public readonly kind: ApprovalKind;
  public readonly words: string;
  public readonly isCode: boolean;

  public constructor(name: string, kind: ApprovalKind, words: string, isCode: boolean) {
    this.name = name;
    this.kind = kind;
    this.words = words;
    this.isCode = isCode;
  }
}
