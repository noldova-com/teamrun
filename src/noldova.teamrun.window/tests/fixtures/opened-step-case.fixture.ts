/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { MessageDetail } from "@noldova/teamrun.protocol";

export class OpenedStepCase {
  public readonly content: string;
  public readonly first: string;
  public readonly last: string;
  public readonly step: readonly MessageDetail[];

  public constructor(content: string, first: string, last: string, step: readonly MessageDetail[]) {
    this.content = content;
    this.first = first;
    this.last = last;
    this.step = step;
  }
}
