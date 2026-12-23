/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MentionResolver } from "@noldova/teamrun.protocol";
import { MentionValue } from "@noldova/ui.components.angular";

import { Resources } from "../../resources";

export class MessageQuote {
  public static of(markdown: string): string {
    return markdown.split(Resources.lineSeparator).map(t => Resources.quotedLineStart + t).join(Resources.lineSeparator) + Resources.paragraphSeparator;
  }

  public static at(text: string, position: number, quote: string): string {
    return position === 0 || text[position - 1] === Resources.lineSeparator ? quote : Resources.lineSeparator + quote;
  }

  public static withoutMentions(value: string): string {
    const { text, chips } = MentionValue.parse(value);
    const kept = chips.filter(t => !MentionResolver.isQuoted(text, t.start));
    return kept.length === chips.length ? value : MentionValue.of(text, kept).value;
  }
}
