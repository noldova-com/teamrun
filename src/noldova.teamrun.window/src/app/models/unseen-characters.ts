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
    return text.replaceAll(Resources.windowsLineBreak, Resources.lineBreak).replaceAll(Resources.literalCodes, t => `${t}${t}`)
      .replaceAll(Resources.unseenCharacters, t => Resources.formatUnseenCharacter(Number(t.codePointAt(0))));
  }

  public static escapeName(name: string): string {
    return UnseenCharacters.escape(name.replaceAll(Resources.windowsLineBreak, Resources.lineBreak)
      .replaceAll(Resources.backslashesBeforeLineBreak, t => `${t}${t}`)).replaceAll(Resources.lineBreak, Resources.approvalLineBreakText);
  }

  public static escapeFileText(text: string): string {
    return text.replaceAll(Resources.windowsLineBreak, Resources.lineBreak).split(Resources.tabCharacter).map(t => UnseenCharacters.escape(t))
      .join(Resources.tabCharacter);
  }
}
