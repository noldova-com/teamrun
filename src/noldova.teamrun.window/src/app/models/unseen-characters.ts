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

  public static escapeExactly(text: string): string {
    const shown = text.replaceAll(Resources.windowsLineBreak, Resources.lineBreak);
    return Resources.windowsPath.test(shown) ? UnseenCharacters.escapeByCode(shown)
      : UnseenCharacters.escape(shown.replaceAll(Resources.literalNames, t => `${t}${t}`));
  }

  public static escapeName(name: string): string {
    return UnseenCharacters.escapeExactly(name.replaceAll(Resources.windowsLineBreak, Resources.lineBreak)
      .replaceAll(Resources.literalLineBreaks, t => `${t}${t}`)).replaceAll(Resources.lineBreak, Resources.approvalLineBreakText);
  }

  public static escapeFileText(text: string): string {
    return text.replaceAll(Resources.windowsLineBreak, Resources.lineBreak).split(Resources.tabCharacter).map(t => UnseenCharacters.escapeByCode(t))
      .join(Resources.tabCharacter);
  }

  private static escapeByCode(text: string): string {
    return text.replaceAll(Resources.literalCodes, t => `${t}${t}`)
      .replaceAll(Resources.unseenCharacters, t => Resources.formatUnseenCharacter(Number(t.codePointAt(0))));
  }
}
