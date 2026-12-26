/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { DetailKind, type Message, MessageShape } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { FormatterService } from "../services/formatter.service";
import { MessageHeaders } from "./message-headers";

export class HeldShape {
  public static of(message: Message): MessageShape {
    const text = message.details.filter(t => t.kind === DetailKind.Text).map(t => t.text).join(Resources.lineBreak);
    return new MessageShape(message.createdAt, text.length, MessageHeaders.isOwnWords(message) && Object.isNull(FormatterService.wakeDetailOf(message))
      ? Math.max(...text.slice(0, Resources.shapeTextLength).split(Resources.textLineBreakPattern).map(t => t.length)) : null);
  }
}
