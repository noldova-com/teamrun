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

  it("escapes every default-ignorable and format character and the Hangul fillers", () => {
    const text = [0x034f, 0x17b4, 0x17b5, 0x180b, 0x180d, 0x180f, 0x1bca0, 0x1bca3, 0x1d173, 0x1d17a, 0xe0080,
      0xe0fff, 0x115f, 0x1160, 0x3164, 0xffa0, 0xfff8, 0x0600, 0x110bd, 0x2028, 0x2029].map(t => String.fromCodePoint(t)).join(" ");

    expect(UnseenCharacters.escape(text)).toBe("\\u{034F} \\u{17B4} \\u{17B5} \\u{180B} \\u{180D} \\u{180F} \\u{1BCA0} \\u{1BCA3} \\u{1D173} \\u{1D17A} " +
      "\\u{E0080} \\u{E0FFF} \\u{115F} \\u{1160} \\u{3164} \\u{FFA0} \\u{FFF8} \\u{0600} \\u{110BD} \\u{2028} \\u{2029}");
  });

  it("keeps a whole character beyond the Basic Multilingual Plane and the characters next to the escaped ranges", () => {
    const text = [0x1f600, 0x2070, 0xfffc, 0x034e, 0x17b3, 0x17b6, 0x180a, 0x1bc9f, 0x1d172, 0x1d17b, 0x1161, 0x3163, 0xffa1]
      .map(t => String.fromCodePoint(t)).join(" ");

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

  it("keeps only the text and emoji presentation selectors after an emoji, and every variation selector after an ideograph", () => {
    const kept = "\u{1F600}\uFE0F \u{1F600}\uFE0E \u00A9\uFE0F 1\uFE0F\u20E3 #\uFE0F\u20E3 \u845B\uFE00 \u845B\uFE0F \u845B\u{E0100} \u{20000}\u{E01EF}";

    expect(UnseenCharacters.escape(kept)).toBe(kept);
    expect(UnseenCharacters.escape("\u{1F600}\uFE00")).toBe("\u{1F600}\\u{FE00}");
    expect(UnseenCharacters.escape("\u{1F600}\uFE0D")).toBe("\u{1F600}\\u{FE0D}");
    expect(UnseenCharacters.escape("\u{1F600}\u{E0100}")).toBe("\u{1F600}\\u{E0100}");
    expect(UnseenCharacters.escape("1\u{E01EF}")).toBe("1\\u{E01EF}");
    expect(UnseenCharacters.escape("\u00A9\uFE01")).toBe("\u00A9\\u{FE01}");
  });

  it("writes no two texts the same way when one holds a hidden character and the other its code, with a Windows line break as a line break", () => {
    const pieces = ["\t", "\\t", "\\u{0009}", "\n", "\\n", "\\u{000A}", "\r", "\\r", "\u200b", "\\u{200B}", "\\", "\\\\", "t", "r", "a", "C:", "D:\\"];
    const texts = [...new Set(pieces.flatMap(t => pieces.flatMap(u => [t, `${t}${u}`, ...pieces.map(v => `${t}${u}${v}`)])))]
      .filter(t => !t.includes("\r\n"));

    expect(new Set(texts.map(t => UnseenCharacters.escape(t))).size).toBe(texts.length);
    expect(new Set(texts.map(t => UnseenCharacters.escapeName(t))).size).toBe(texts.length);
    expect(new Set(texts.map(t => UnseenCharacters.escapeFileText(t))).size).toBe(texts.length);
  });

  it("writes a line break in a name as its code, apart from that code in the name itself", () => {
    expect(["a\nb", "a\r\nb", "a\\nb", "a\\\nb"].map(t => UnseenCharacters.escapeName(t))).toEqual(["a\\u{000A}b", "a\\u{000A}b", "a\\nb", "a\\\\\\u{000A}b"]);
  });
});
