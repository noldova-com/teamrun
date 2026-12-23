/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { Resources } from "../../../../src/resources";
import { JoinedFiles } from "../../../fixtures/joined-files.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SendSteps } from "../../../fixtures/send-steps.fixture";

describe("HistoryComponent with Show only a reply's last text on and a name opened", () => {
  const rowSelector = ".nol-message-author, .nol-markdown-paragraph, .run-text, .run-note, .wake-label, .wake-toggle, "
    + ".sent-toggle, .activity-step, nol-teamrun-edited-files";
  const widths = [["wide", "900px"], ["narrow", "416px"]] as const;
  const at = OtherChatsFeed.at(0);
  let feed: OtherChatsFeed;

  afterEach(() => feed.release());

  const command = (sequence: number, title: string): MessageDetail =>
    new MessageDetail(sequence, DetailKind.Command, "> npm run check\nPassed.", { tool: "Bash", toolUseId: `${title}${sequence}`, title }, at);
  const thought = (sequence: number): MessageDetail => new MessageDetail(sequence, DetailKind.Reasoning, "The tests come first.", null, at);
  const text = (sequence: number, words: string): MessageDetail => new MessageDetail(sequence, DetailKind.Text, words, null, at);
  const woken = (name: string, ending: string = "exited with code 0"): MessageDetail => new MessageDetail(0, DetailKind.Note, "Woken when a command ended.",
    { source: "wakeReceived", wakeTask: { kind: "command", name, ending, text: "3 passed" } }, at);

  const oneReply = (): OtherChatsFeed => feed.own("Get the release ready.", 0).put(1, "m0", [thought(0), command(1, "Run the tests"),
    text(2, "The tests pass. Now I check the package."), command(3, "Build the package"), command(4, "List the files"),
    text(5, "Ada can look at the licence."), ...SendSteps.sent(6, "Ada"), thought(8), JoinedFiles.edit("a.ts", "new\n", "add", 9),
    text(10, "The release is ready.")], MessageStatus.Completed, 0);

  const commandsBetween = (): OtherChatsFeed => feed.own("Get the release ready.", 0)
    .put(1, "m0", [command(0, "Start the checks"), text(1, "Three checks run in the background.")], MessageStatus.Completed, 0)
    .put(2, "m1", [woken("Run the unit tests"), thought(1), text(2, "All the unit tests pass."), command(3, "Time the slowest test"),
      text(4, "Two checks still run.")], MessageStatus.Completed, 1)
    .put(3, "m1", [woken("Check every link of the docs site"), text(1, "The links work.")], MessageStatus.Completed, 2)
    .put(4, "m1", [woken("Check the licence of every package", "exited with code 1, after three tries"), command(1, "Read the report"),
      command(2, "Open the page"), text(3, "Every check passed.")], MessageStatus.Completed, 3);

  const messagesBetween = (): OtherChatsFeed => feed.own("Get the release ready.", 0)
    .replyWith([command(0, "Start the checks"), text(1, "I ask Ada for the licence.")], 1)
    .from("Ada", "The licence is in the package.", 2).replyWith([thought(0), command(1, "Read the licence"), text(2, "Ada added the licence.")], 2)
    .from("Bob", "The links work.", 3).reply("Bob checked the links.", 3);

  const commandsFromLines = (): OtherChatsFeed => feed.own("Get the release ready.", 0).reply("The tests run in the background.", 1)
    .taskWake("The tests pass.", 2, "m1", [command(1, "Read the result")]).taskWake("So does the second run.", 3, "m1", [command(1, "Read the second result")]);

  const chats = [["one reply with every kind of row", oneReply], ["background commands between its replies", commandsBetween],
    ["messages from other chats between its replies", messagesBetween], ["background commands it was woken by", commandsFromLines]] as const;

  const rowsOf = (): readonly string[] => {
    let last: number | null = null;
    return feed.all(rowSelector).filter(t => t.getBoundingClientRect().height > 0 && getComputedStyle(t).visibility !== "hidden").map(t => {
      const box = t.getBoundingClientRect();
      const gap = Object.isNull(last) ? 0 : box.top - last;
      last = box.bottom;
      return `${t.textContent.trim().replace(/ · worked for .*/, String.empty).slice(0, 48)} | gap ${gap.toFixed(1)} | left ${box.left.toFixed(1)}`;
    });
  };

  const openNamesAsync = async (): Promise<void> => {
    for (const toggle of feed.all(".name-work .activity-toggle[aria-expanded=false]"))
      toggle.click();
    await feed.view.settleAsync();
  };

  it.each(chats.flatMap(([name, build]) => widths.map(([size, width]) => [name, size, width, build] as const)))(
    "keeps every gap and edge of the chat with the setting off: %s, in a %s chat", async (_name, _size, width, build) => {
      feed = new OtherChatsFeed(width).set(Resources.showLastTextOnlySetting, false);
      feed.view.element().style.height = "2400px";
      await build().openAsync();
      const off = rowsOf();

      await feed.changeAsync(Resources.showLastTextOnlySetting, true);
      const closed = rowsOf();
      await openNamesAsync();

      expect(closed.length).toBeLessThan(off.length);
      expect(rowsOf()).toEqual(off);
    });

  it.each(chats.flatMap(([name, build]) => widths.map(([size, width]) => [name, size, width, build] as const)))(
    "starts every row at the reply's text edge: %s, in a %s chat", async (_name, _size, width, build) => {
      feed = new OtherChatsFeed(width).set(Resources.showLastTextOnlySetting, true);
      feed.view.element().style.height = "2400px";
      await build().openAsync();
      await openNamesAsync();
      const edge = Required.of(feed.all(".nol-message-author").findLast(t => t.getBoundingClientRect().height > 0)).getBoundingClientRect().left;
      const rows = feed.all(rowSelector).filter(t => Object.isNull(t.closest(".from-person")) && t.getBoundingClientRect().height > 0);

      expect(rows.length).toBeGreaterThan(3);
      expect(rows.filter(t => Math.abs(t.getBoundingClientRect().left - edge) > 0.5).map(t => t.textContent)).toEqual([]);
    });

  const endsOnTwoTexts = (): OtherChatsFeed => feed.own("Get the release ready.", 0).put(1, "m0", [command(0, "Run the tests"), text(1, "The tests pass."),
    command(2, "Build the package"), text(3, "The package is built."), new MessageDetail(4, DetailKind.Note, "The session was reset.", null, at),
    text(5, "The release is ready.")], MessageStatus.Completed, 0);
  const endsOnEmptyText = (): OtherChatsFeed => feed.own("Get the release ready.", 0).put(1, "m0", [command(0, "Run the tests"), text(1, "The tests pass."),
    command(2, "Build the package"), text(3, "The release is ready."), command(4, "Clean up"), text(5, "Done.")], MessageStatus.Completed, 0);

  it.each([...chats, ["a reply that ends on two texts with a note between them", endsOnTwoTexts],
    ["a reply that ends on an empty text", endsOnEmptyText]] as const)(
    "greys every text but the ones that show while it's closed: %s", async (_name, build) => {
      feed = new OtherChatsFeed("900px").set(Resources.showLastTextOnlySetting, true).set(Resources.emptyRepliesSetting, ["Done."]);
      feed.view.element().style.height = "2400px";
      await build().openAsync();
      const views = (): readonly HTMLElement[] => feed.all("nol-markdown-view")
        .filter(t => Object.isNull(t.closest(".from-person")) && t.getBoundingClientRect().height > 0);
      const bright = getComputedStyle(Required.of(views()[0])).color;
      const brightTexts = (): readonly string[] => views().filter(t => getComputedStyle(t).color === bright).map(t => t.textContent.trim());
      const closed = views().map(t => t.textContent.trim());
      const closedBright = brightTexts();
      const closedRows = rowsOf().length;
      await openNamesAsync();

      expect(rowsOf().length).toBeGreaterThan(closedRows);
      expect([closedBright, brightTexts()]).toEqual([closed, closed]);
    });

  it.each([true, false])("greys a working reply's texts until it ends, as none shows while it's closed, with the name opened first: %s", async opensFirst => {
    feed = new OtherChatsFeed("900px").set(Resources.showLastTextOnlySetting, true);
    feed.view.element().style.height = "2400px";
    const steps = [command(0, "Run the tests"), command(1, "Read the results"), text(2, "The tests pass."), command(3, "Build the package")];
    await feed.own("Get the release ready.", 0).put(1, "m0", steps.slice(0, opensFirst ? 2 : 4), MessageStatus.Running, 1).openAsync();
    const texts = (selector: string): readonly string[] => feed.all(`nol-teamrun-history-message ${selector}`)
      .filter(t => Object.isNull(t.closest(".from-person")) && t.getBoundingClientRect().height > 0).map(t => t.textContent.trim());
    const grey = (): readonly string[] => texts(".nol-message-interim .nol-markdown-paragraph");
    const all = (): readonly string[] => texts(".nol-markdown-paragraph").filter(t => t !== "Get the release ready.");
    const closed = all();
    await openNamesAsync();
    for (const count of opensFirst ? [3, 4] : [])
      await feed.putAsync(1, "m0", steps.slice(0, count), MessageStatus.Running, 1);
    const working = [all(), grey()];
    await feed.putAsync(1, "m0", [...steps, text(4, "The package is built.")], MessageStatus.Completed, 1);
    const ended = [all(), grey()];
    await feed.clickAsync(".name-work .activity-toggle[aria-expanded=true]");

    expect([closed, ...working]).toEqual([[], ["The tests pass."], ["The tests pass."]]);
    expect(ended).toEqual([["The tests pass.", "The package is built."], ["The tests pass."]]);
    expect(all()).toEqual(["The package is built."]);
  });

  it.each(chats)("keeps every arrow on its row's own line in a narrow chat: %s", async (_name, build) => {
    feed = new OtherChatsFeed("300px").set(Resources.showLastTextOnlySetting, true);
    feed.view.element().style.height = "2400px";
    await build().openAsync();
    await openNamesAsync();
    const arrows = feed.all(".wake-chevron, .sent-chevron, .run-chevron, .activity-chevron").filter(t => t.getBoundingClientRect().height > 0);
    const dropped = arrows.filter(t => {
      const words = Required.of(Required.of(t.parentElement).querySelector(".wake-toggle, .sent-toggle, .run-text, .name-fit")).getBoundingClientRect();
      const arrow = t.getBoundingClientRect();
      return arrow.top >= words.bottom - 1 || arrow.left < words.left || arrow.right > Required.of(feed.view.viewport()).getBoundingClientRect().right;
    });

    expect(arrows.length).toBeGreaterThan(0);
    expect(dropped.map(t => t.parentElement?.textContent)).toEqual([]);
  });
});
