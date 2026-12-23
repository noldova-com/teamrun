/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { SizeAudit } from "../../../fixtures/size-audit.fixture";
import { SizedChat } from "../../../fixtures/sized-chat.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { TextSizeCase } from "../../../fixtures/text-size-case.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe.each([false, true])("the chat's text size, with only a reply's last text shown: %s", isLastTextOnly => {
  let chat: SizedChat;

  beforeEach(async () => {
    chat = new SizedChat(isLastTextOnly);
    await chat.openAsync();
  });

  afterEach(() => chat.release());

  it.each([12, 18])("grows every size of the history and the message box with Message text size %d, and keeps the code's", async size => {
    chat.growFixedSizes();
    const before = chat.read();
    await chat.paintAsync(TextSizeCase.default.withMessage(size));

    expect(before.every(t => t.count > 30)).toBe(true);
    expect(chat.read().flatMap((t, index) => t.notGrownFrom(Required.of(before[index]), size / 13))).toEqual([]);
  });

  it.runIf(isLastTextOnly)("restores the name row and its separators after larger text has shortened it at the same width", async () => {
    const words = (): readonly string[] => chat.all(".name-text").map(t => t.innerText);
    const separators = (): number => chat.all(".name-text > span").length;
    const before = words();
    const count = separators();
    expect(count).toBeGreaterThan(0);

    await chat.paintAsync(TextSizeCase.default.withMessage(18));
    await Wait.until(() => expect(separators()).toBeLessThan(count));

    await chat.paintAsync(TextSizeCase.default);
    await Wait.until(() => expect(words()).toEqual(before));
    expect(separators()).toBe(count);
  });

  it.each([
    TextSizeCase.default.withInterface(12),
    TextSizeCase.default,
    TextSizeCase.default.withInterface(18),
    TextSizeCase.default.withInterface(12).withMessage(18),
    TextSizeCase.default.withMessage(18),
    TextSizeCase.default.withInterface(18).withMessage(18),
    TextSizeCase.default.withInterface(12).withMessage(12).withCode(18),
    TextSizeCase.default.withMessage(18).withCode(16)
  ])("with Interface $interfaceSize, Message $messageSize and Code $codeSize, inline code grows from the code size with its message alone, and raw output sits at its share of the code size", async sizes => {
    await chat.paintAsync(sizes);
    const inline = chat.fontsOf(".nol-markdown-view p code, .nol-markdown-view td code");

    expect(inline.length).toBeGreaterThanOrEqual(2);
    expect(inline).toEqual(inline.map(() => expect.closeTo(sizes.codeSize * sizes.messageSize / 13, 1)));
    for (const selector of [".nol-code-block-body", ".diff", chat.outputSelector]) {
      const fonts = chat.fontsOf(selector);
      expect(fonts.length, selector).toBeGreaterThan(0);
      const size = sizes.codeSize * (selector === chat.outputSelector ? chat.outputScale : 1);
      expect(fonts, selector).toEqual(fonts.map(() => expect.closeTo(size, 1)));
    }
    expect(chat.textsOf(".nol-code-block-body")).toContain("const a = 1;");
    expect(chat.textsOf(".diff")).toContain("let a;");
    expect(chat.textsOf(chat.outputSelector)).toContain(chat.output);
  });

  it.each([12, 18])("keeps buttons at least 24 px, labels at least 12 px and the column's width with Message text size %d", async size => {
    await chat.paintAsync(TextSizeCase.default.withMessage(size));
    const buttons = chat.all(".nol-icon-button").map(t => Number.parseFloat(getComputedStyle(t).minHeight));
    const columns = chat.all(".nol-teamrun-column").map(t => getComputedStyle(t).maxWidth);

    expect([buttons.length, columns.length].every(t => t > 3)).toBe(true);
    expect(buttons.every(t => t >= 24)).toBe(true);
    expect(chat.fontsOf(".nol-button-label, time").every(t => t >= 12)).toBe(true);
    expect(new Set(columns)).toEqual(new Set(["880px"]));
  });

  it("keeps a panel opened from the history at the interface size", async () => {
    Required.of(chat.all(".stats-button").at(-1)).click();
    await Wait.until(() => expect(document.querySelectorAll("nol-teamrun-reply-stats .stats-row").length).toBeGreaterThan(0));
    const panel = Required.of(document.querySelector("nol-teamrun-reply-stats"));
    const before = SizeAudit.read(panel);
    SizedChat.paint(TextSizeCase.default.withMessage(18));

    expect(before.count).toBeGreaterThan(3);
    expect(SizeAudit.read(panel).notGrownFrom(before, 1)).toEqual([]);
  });

  it("changes no size at the default", () => {
    const before = chat.read();
    chat.leaveScope();

    expect(chat.read().flatMap((t, index) => t.notGrownFrom(Required.of(before[index]), 1))).toEqual([]);
  });
});
