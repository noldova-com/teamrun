/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { UnseenCharacters } from "../../../src/app/models/unseen-characters";

describe("UnseenCharacters", () => {
  it("escapes the deprecated format characters, the interlinear annotation characters and a lone surrogate", () => {
    const text = [0x206a, 0x206f, 0xfff9, 0xfffb, 0xd800, 0xdbff, 0xdfff].map(t => String.fromCharCode(t)).join(" ");

    expect(UnseenCharacters.escape(text)).toBe("\\u{206A} \\u{206F} \\u{FFF9} \\u{FFFB} \\u{D800} \\u{DBFF} \\u{DFFF}");
  });

  it("keeps a whole character beyond the Basic Multilingual Plane and the characters next to the escaped ranges", () => {
    const text = [0x1f600, 0x2065, 0x2070, 0xfff8, 0xfffc].map(t => String.fromCodePoint(t)).join(" ");

    expect(UnseenCharacters.escape(text)).toBe(text);
  });

  it("escapes a variation selector unless it follows an emoji or a CJK ideograph it applies to", () => {
    const [heart, ideograph, wide, emoji, plain, text, ideographic, last] = [0x2764, 0x845b, 0x20000, 0x1f600, 0xfe0f, 0xfe0e, 0xe0100, 0xe01ef]
      .map(t => String.fromCodePoint(t));
    const kept = `${heart}${plain} ${emoji}${text} ${ideograph}${ideographic} ${wide}${last}`;

    expect(UnseenCharacters.escape(kept)).toBe(kept);
    expect(UnseenCharacters.escape(`a${plain} x${ideographic} ${plain} ${heart}${plain}${plain} y${last}`))
      .toBe(`a\\u{FE0F} x\\u{E0100} \\u{FE0F} ${heart}${plain}\\u{FE0F} y\\u{E01EF}`);
  });
});
