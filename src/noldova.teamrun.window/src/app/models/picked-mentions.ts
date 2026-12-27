/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MentionResolver, type TeammateMention } from "@noldova/teamrun.protocol";
import { MentionValue } from "@noldova/ui.components.angular";

import { Resources } from "../../resources";

export class PickedMentions {
  public static named(value: string, available: readonly TeammateMention[]): string {
    const { text, chips } = MentionValue.parse(value);
    const found = MentionResolver.find(text, available);
    let result = String.empty;
    let last = 0;
    for (const chip of chips) {
      const teammate = available.find(t => t.teammateId === chip.id);
      if (Object.isUndefined(teammate) || found.some(t => t.start === chip.start && (t.mention.teammateId === chip.id || t.end > chip.end)))
        continue;
      result += text.slice(last, chip.start) + Resources.formatMention(teammate.name);
      last = chip.end;
    }
    return result + text.slice(last);
  }
}
