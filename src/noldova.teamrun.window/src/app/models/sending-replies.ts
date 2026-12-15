/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { Message } from "@noldova/teamrun.protocol";

import type { FormatterService } from "../services/formatter.service";
import { SentMessage } from "./sent-message";

export class SendingReplies {
  private readonly held: WeakMap<Message, number> = new WeakMap();

  public constructor(private readonly formatter: FormatterService) {
  }

  public sentCountOf(reply: Message): number {
    if (this.formatter.isActive(reply))
      return 0;
    const known = this.held.get(reply);
    if (!Object.isUndefined(known))
      return known;
    const count = this.formatter.sentOf(reply, this.formatter.activity(reply)).length + (Object.isNull(SentMessage.returnedBy(reply)) ? 0 : 1);
    this.held.set(reply, count);
    return count;
  }
}
