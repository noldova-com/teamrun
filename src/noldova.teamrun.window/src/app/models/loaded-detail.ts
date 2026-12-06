/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { MessageDetail } from "@noldova/teamrun.protocol";

export class LoadedDetail {
  public readonly messageId: string;
  public readonly clips: string;
  public readonly detail: MessageDetail;
  public readonly length: number;

  public constructor(messageId: string, clips: string, detail: MessageDetail, length: number) {
    this.messageId = messageId;
    this.clips = clips;
    this.detail = detail;
    this.length = length;
  }
}
