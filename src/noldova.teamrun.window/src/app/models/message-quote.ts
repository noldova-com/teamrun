/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { MentionResolver, type TeammateMention } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";

export class MessageQuote {
  public static of(markdown: string, teammates: readonly TeammateMention[]): string {
    return MessageQuote.withoutAddresses(markdown, teammates).split(Resources.lineSeparator).map(t => Resources.quotedLineStart + t).join(Resources.lineSeparator)
      + Resources.paragraphSeparator;
  }

  public static at(text: string, position: number, quote: string): string {
    return position === 0 || text[position - 1] === Resources.lineSeparator ? quote : Resources.lineSeparator + quote;
  }

  private static withoutAddresses(markdown: string, teammates: readonly TeammateMention[]): string {
    let text = String.empty;
    let last = 0;
    for (const { start } of MentionResolver.find(markdown, teammates)) {
      const name = markdown.indexOf(Resources.mentionMarker, start);
      text += markdown.slice(last, name) + Resources.markdownEscapeMark;
      last = name;
    }
    return text + markdown.slice(last);
  }
}
