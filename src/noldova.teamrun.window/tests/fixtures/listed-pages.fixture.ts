/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { type Message, MessagePage, MessagePageParams } from "@noldova/teamrun.protocol";

export class ListedPages {
  private readonly messages: () => readonly Message[];

  public constructor(messages: () => readonly Message[]) {
    this.messages = messages;
  }

  public pageOf(parameters: JsonValue): JsonValue {
    const params = MessagePageParams.fromJson(parameters);
    const before = params.beforeSequence;
    const after = params.afterSequence;
    const listed = this.messages().filter(t => t.conversationId === params.conversationId);
    const slice = !Object.isNull(before) ? listed.filter(t => t.sequence < before).slice(-params.limit)
      : !Object.isNull(after) ? listed.filter(t => t.sequence > after).slice(0, params.limit) : listed.slice(-params.limit);
    const first = slice[0];
    const last = slice.at(-1);

    return new MessagePage(slice, !Object.isUndefined(first) && first.sequence > 0, !Object.isUndefined(last) && last.sequence < listed.length - 1, listed.length)
      .toJson();
  }
}
