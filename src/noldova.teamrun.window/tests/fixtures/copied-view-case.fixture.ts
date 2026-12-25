/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { Type } from "@angular/core";

import type { MessageDetail } from "@noldova/teamrun.protocol";

export class CopiedViewCase {
  public readonly name: string;
  public readonly view: Type<unknown>;
  public readonly detail: (index: number) => MessageDetail;
  public readonly toggle: string;
  public readonly words: string;

  public constructor(name: string, view: Type<unknown>, detail: (index: number) => MessageDetail, toggle: string, words: string) {
    this.name = name;
    this.view = view;
    this.detail = detail;
    this.toggle = toggle;
    this.words = words;
  }
}
