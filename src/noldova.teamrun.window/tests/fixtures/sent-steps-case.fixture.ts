/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { MessageDetail } from "@noldova/teamrun.protocol";

export class SentStepsCase {
  public readonly name: string;
  public readonly details: readonly MessageDetail[];
  public readonly work: readonly string[];

  public constructor(name: string, details: readonly MessageDetail[], work: readonly string[] = []) {
    this.name = name;
    this.details = details;
    this.work = work;
  }
}
