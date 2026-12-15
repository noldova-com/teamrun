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
import { Wait } from "../../../fixtures/wait.fixture";

describe.each([false, true])("the chat's text size, with only a reply's last text shown: %s", isLastTextOnly => {
  let chat: SizedChat;

  beforeEach(async () => {
    chat = await new SizedChat(isLastTextOnly).openAsync();
  });

  afterEach(() => chat.release());

  it.each([12, 18])("grows every size of the history and the message box with Message text size %d, and keeps the code's", async size => {
    chat.growFixedSizes();
    const before = chat.read();
    await chat.paintAsync(13, size, 12);

    expect(before.every(t => t.count > 30)).toBe(true);
    expect(chat.read().flatMap((t, index) => t.notGrownFrom(Required.of(before[index]), size / 13))).toEqual([]);
  });

  it.each([[12, 13, 12], [13, 13, 12], [18, 13, 12], [12, 18, 12], [13, 18, 12], [18, 18, 12], [12, 12, 18], [13, 18, 16]])(
    "with Interface %d, Message %d and Code %d, inline code grows from the code size with its message alone, and an opened diff and output keep the code size",
    async (interfaceSize, messageSize, codeSize) => {
      await chat.paintAsync(interfaceSize, messageSize, codeSize);
      const inline = chat.fontsOf(".nol-markdown-view p code, .nol-markdown-view td code");
      const code = chat.fontsOf(`.nol-code-block-body, .diff, ${isLastTextOnly ? ".step-body" : ".nol-tool-call-section-body"}`);

      expect([inline.length, code.length].every(t => t >= 2)).toBe(true);
      expect(inline).toEqual(inline.map(() => expect.closeTo(codeSize * messageSize / 13, 1)));
      expect(code).toEqual(code.map(() => expect.closeTo(codeSize, 1)));
    });

  it.each([12, 18])("keeps buttons at least 24 px, labels at least 12 px and the column's width with Message text size %d", async size => {
    await chat.paintAsync(13, size, 12);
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
    SizedChat.paint(13, 18, 12);

    expect(before.count).toBeGreaterThan(3);
    expect(SizeAudit.read(panel).notGrownFrom(before, 1)).toEqual([]);
  });

  it("changes no size at the default", () => {
    const before = chat.read();
    chat.leaveScope();

    expect(chat.read().flatMap((t, index) => t.notGrownFrom(Required.of(before[index]), 1))).toEqual([]);
  });
});
