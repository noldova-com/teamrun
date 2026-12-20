/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { MessageDetail } from "@noldova/teamrun.protocol";

export class SingleStepCase {
  public readonly name: string;
  public readonly details: readonly MessageDetail[];
  public readonly title: string;
  public readonly body: string;

  public constructor(name: string, details: readonly MessageDetail[], title: string, body: string) {
    this.name = name;
    this.details = details;
    this.title = title;
    this.body = body;
  }
}
