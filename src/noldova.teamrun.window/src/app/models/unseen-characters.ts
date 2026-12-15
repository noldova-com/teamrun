/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { Resources } from "../../resources";

export class UnseenCharacters {
  public static escape(text: string): string {
    return text.replaceAll(Resources.windowsLineBreak, Resources.lineBreak)
      .replaceAll(Resources.unseenCharacters, t => Resources.unseenCharacterNames.get(t) ?? Resources.formatUnseenCharacter(Number(t.codePointAt(0))));
  }

  public static escapeIndented(text: string, indent: RegExp): string {
    return text.replaceAll(Resources.windowsLineBreak, Resources.lineBreak).split(Resources.lineBreak).map(t => {
      const kept = indent.exec(t)?.[0] ?? String.empty;
      return `${kept}${UnseenCharacters.escape(t.slice(kept.length))}`;
    }).join(Resources.lineBreak);
  }
}
