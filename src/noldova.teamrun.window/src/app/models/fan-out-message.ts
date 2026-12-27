/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { AttachmentInput } from "@noldova/teamrun.protocol";

export class FanOutMessage {
  public readonly text: string;
  public readonly attachments: readonly AttachmentInput[];
  public readonly sources: readonly string[];

  public constructor(text: string, attachments: readonly AttachmentInput[], sources: readonly string[]) {
    this.text = text;
    this.attachments = [...attachments];
    this.sources = [...sources];
  }
}
