/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OrderedSteps } from "../../../fixtures/ordered-steps.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("HistoryComponent as a second step joins the row of an opened one", () => {
  const command = [
    new MessageDetail(0, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "tests", title: "Run the tests" }, OtherChatsFeed.at(3)),
    new MessageDetail(1, DetailKind.Note, "All 12 pass.", { toolUseId: "tests", isError: false }, OtherChatsFeed.at(3))
  ];
  const thought = [new MessageDetail(0, DetailKind.Reasoning, "The merge waits.\n\nAll 12 pass.", null, OtherChatsFeed.at(3))];
  const later = (details: readonly MessageDetail[]): readonly MessageDetail[] => [...OrderedSteps.ran(0, "Read the list", 3), OrderedSteps.said(2, "The list is right.", 3),
    ...details.map(t => new MessageDetail(t.sequence + 3, t.kind, t.text, t.payload, t.createdAt))];
  const second = OrderedSteps.ran(6, "Merge it", 4);
  const said = OrderedSteps.said(8, "It's merged.", 5);
  let feed: OtherChatsFeed;
  let line: number;

  const textTop = (words: string): number => {
    const texts = document.createTreeWalker(feed.view.element(), NodeFilter.SHOW_TEXT);
    let text = texts.nextNode();
    while (text?.textContent?.includes(words) === false)
      text = texts.nextNode();
    const range = document.createRange();
    range.selectNodeContents(Required.of(text));
    return range.getBoundingClientRect().top;
  };
  const viewTop = (): number => Required.of(feed.view.viewport()).getBoundingClientRect().top;
  const joinAsync = (first: readonly MessageDetail[], ...others: readonly MessageDetail[]): Promise<void> =>
    feed.putAsync(line + 1, `m${String(line)}`, [...first, ...others], MessageStatus.Running, 3);
  const openAsync = async (first: readonly MessageDetail[], before: number, after: number, isFollowed: boolean = false): Promise<void> => {
    for (let index = 0; index < before; index++)
      feed.own(`Question ${String(index)}.`, 1).reply(`Answer ${String(index)}.`, 1);
    line = 2 * before;
    feed.from("Bob", "Is it merged?", 3).put(line + 1, `m${String(line)}`, first, MessageStatus.Running, 3);
    if (isFollowed)
      feed.from("Cy", "The patch is ready.", 5);
    for (let index = 0; index < after; index++)
      feed.own(`Later question ${String(index)}.`, 6).reply(`Later answer ${String(index)}.`, 6);
    await feed.openAsync();
    await feed.clickAsync(".work-open");
    const rows = feed.all("button.work-row");
    Required.of(rows.at(-1)).click();
    await feed.view.settleAsync();
    await Wait.until(() => expect(feed.shownTexts(":is(.work-message, .call-body)").join()).toContain("All 12 pass."), MarkdownWait.coldImport);
  };

  beforeEach(() => {
    feed = new OtherChatsFeed();
  });

  afterEach(() => feed.release());

  describe.each([
    { name: "a command's output", first: command },
    { name: "a thought", first: thought },
    { name: "a command's output in a later row", first: later(command) },
    { name: "a thought in a later row", first: later(thought) }
  ])("with $name open", ({ first }) => {
    it.each([200, 20, -10])("keeps its words in place, %s px below the top of the chat, also when a text then closes the row", async place => {
      await openAsync(first, 8, 8);
      await feed.scrollByAsync(textTop("All 12 pass.") - viewTop() - place);
      const before = textTop("All 12 pass.");
      await joinAsync(first, ...second);
      const joined = textTop("All 12 pass.");
      await joinAsync(first, ...second, said);

      expect(Math.abs(before - viewTop() - place)).toBeLessThan(1);
      expect(Math.max(...[joined, textTop("All 12 pass.")].map(t => Math.abs(t - before)))).toBeLessThan(1);
      expect(feed.shownTexts(".call-title")).toContain("Merge it");
    });

    it("moves them by no more than a short chat can't scroll", async () => {
      await openAsync(first, 0, 0);
      const viewport = Required.of(feed.view.viewport());
      const push = async (height: number): Promise<number> => {
        await joinAsync(first);
        feed.view.element().style.height = `${String(height)}px`;
        await feed.view.settleAsync();
        const before = textTop("All 12 pass.");
        await joinAsync(first, ...second);
        return textTop("All 12 pass.") - before;
      };
      const whole = await push(600);
      const unscrolled = viewport.scrollHeight - viewport.clientHeight;
      await push(100);
      const height = viewport.scrollHeight;
      const part = await push(height - 10);

      expect([unscrolled, viewport.scrollHeight - viewport.clientHeight]).toEqual([0, 10]);
      expect(whole).toBeGreaterThan(20);
      expect(Math.abs(whole - part - 10)).toBeLessThan(1);
    });
  });

  it("follows the newest end of the chat as a step joins there", async () => {
    await openAsync(command, 12, 0);
    await feed.scrollToEndAsync();
    await joinAsync(command, ...second);
    const viewport = Required.of(feed.view.viewport());

    expect(viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop).toBeLessThan(1);
  });

  it("keeps the words below in place when the open step is above the view", async () => {
    await openAsync(command, 8, 8);
    await feed.scrollByAsync(Required.of(feed.all(".work-body").at(-1)).getBoundingClientRect().bottom - viewTop() + 2);
    const before = textTop("Later question 0.");
    await joinAsync(command, ...second);

    expect(Math.abs(textTop("Later question 0.") - before)).toBeLessThan(1);
  });

  it("keeps the words of a later row of the same line in place when the open step is above the view", async () => {
    await openAsync(command, 8, 8, true);
    await feed.scrollByAsync(Required.of(feed.all(".work-body").at(-1)).getBoundingClientRect().bottom - viewTop() + 2);
    const before = textTop("The patch is ready.");
    await joinAsync(command, ...second);

    expect(before).toBeGreaterThan(viewTop());
    expect(Math.abs(textTop("The patch is ready.") - before)).toBeLessThan(1);
  });

  it("keeps the words above in place when the open step is below the view", async () => {
    await openAsync(command, 8, 8);
    await feed.scrollByAsync(textTop("All 12 pass.") - viewTop() - 300);
    await feed.scrollByAsync(textTop("Answer 7.") - viewTop() - 40);
    feed.view.element().style.height = "80px";
    await feed.view.settleAsync();
    const before = textTop("Answer 7.");
    await joinAsync(command, ...second);

    expect(Math.abs(textTop("Answer 7.") - before)).toBeLessThan(1);
  });
});
