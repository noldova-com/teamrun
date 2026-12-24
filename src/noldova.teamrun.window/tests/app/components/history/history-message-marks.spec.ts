/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BackgroundTask, BackgroundTaskStatus, DetailKind, MessageDetail, MessageStatus, MethodName } from "@noldova/teamrun.protocol";

import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { MessageMark } from "../../../fixtures/message-mark.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WorkingGroup } from "../../../fixtures/working-group.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent saying on a message what stands in it", () => {
  const { Completed: ended, Pending: pending, Running: running } = MessageStatus;
  const footer = "> .nol-message-main > .nol-message-footer";
  const header = "> .nol-message-main > .nol-message-header";
  const part = "> .nol-message-main > .nol-message-content > .nol-message-part";
  const onMessage: readonly MessageMark[] = [
    new MessageMark("holds-name-work", `${header} > .name-work`),
    new MessageMark("holds-copy", `${footer} > .nol-message-actions > .nol-message-copy`),
    new MessageMark("holds-stats", `${footer} > .nol-message-footer-end > .stats-button`),
    new MessageMark("is-urgent", `${header} > .urgent-chip`),
    new MessageMark("shows-live-step", `${part} > .activity-step > .step-live-end`),
    new MessageMark("opens-live-step", `${part} > .live-step-card`),
    new MessageMark("holds-live-line", `${part} > p.activity-step[aria-hidden]`),
    new MessageMark("ends-in-closed-call", `${part}-last-shown > nol-teamrun-activity-block:not(.live-step-card) > .calls > .call:last-child > .call-row:not([aria-expanded="true"])`)
  ];
  const onNameLine: readonly MessageMark[] = [
    new MessageMark("beside-tasks", "~ .nol-teamrun-running-tasks"),
    new MessageMark("holds-stop", "> .cancel-on-line"),
    new MessageMark("holds-waiting", "> .line-waiting")
  ];
  const text = (sequence: number, body: string): MessageDetail => SampleData.detail(sequence, DetailKind.Text, body);
  const thought = (body: string): MessageDetail => SampleData.detail(4, DetailKind.Reasoning, body);
  const long = "First idea.\n\nSecond idea.";
  const command = (sequence: number): MessageDetail =>
    new MessageDetail(sequence, DetailKind.Command, `> npm test ${String(sequence)}\nPassed.`, { tool: "Bash", toolUseId: `b${String(sequence)}` }, SampleData.timestamp);
  let feed: OtherChatsFeed;

  const said = (): readonly string[] => {
    const read = (selector: string, marks: readonly MessageMark[]): readonly string[] =>
      feed.all(selector).flatMap(t => marks.flatMap(u => u.saidOf(t)));
    return [...new Set([...read("nol-teamrun-history-message > nol-message", onMessage), ...read(".name-work", onNameLine)])].sort((a, b) => a.localeCompare(b));
  };
  const saysAsync = async (...names: readonly string[]): Promise<void> => {
    await Wait.until(() => expect(said()).toEqual(expect.arrayContaining([...names])), MarkdownWait.coldImport);
    await feed.view.settleAsync();
    expect(said()).toEqual(expect.arrayContaining([...names]));
    expect(said().filter(t => t.includes(" "))).toEqual([]);
  };

  beforeEach(() => {
    feed = new OtherChatsFeed("900px").set(Resources.showLastTextOnlySetting, false);
  });

  afterEach(() => feed.release());

  it("names the copy button and the stats an ended reply has", async () => {
    await feed.own("Go.", 0).reply("Done.", 1).measured(203, 42).openAsync();

    await saysAsync("holds-copy", "holds-stats");
  });

  it("names the work, Stop and what waits on the line beside a name", async () => {
    await feed.own("Go.", 0).put(1, "m0", [WorkingGroup.testing], running, 0).from("Bob", "Is it out?", 3).put(3, "m2", [], pending, 3).openAsync();

    await saysAsync("holds-name-work", "holds-stop", "holds-waiting");
  });

  it("names the running tasks beside the line of a name", async () => {
    const task = new BackgroundTask("b1", "c1", "m1", "codex", "npm test", BackgroundTaskStatus.Running, null, OtherChatsFeed.at(1), null, String.empty);
    feed.context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([task]));
    await feed.own("Go.", 0).replyWith([command(0), text(1, "Done.")], 1).lasted(20).openAsync();

    await saysAsync("beside-tasks", "holds-name-work");
  });

  it.each([true, false])("names the live step, and that it's open, with Show only a reply's last text: %s", async isFolded => {
    await feed.set(Resources.showLastTextOnlySetting, isFolded).own("Go.", 0).put(1, "m0", [thought(long)], running, 0).openAsync();
    await saysAsync("shows-live-step");
    expect(said()).not.toContain("opens-live-step");

    await feed.clickAsync(".step-live-toggle");
    await saysAsync("shows-live-step", "opens-live-step");

    await feed.clickAsync(".step-live-toggle");
    await Wait.until(() => expect(said()).not.toContain("opens-live-step"));
    await saysAsync("shows-live-step");
  });

  it("names no live step any more once the reply ends", async () => {
    await feed.own("Go.", 0).put(1, "m0", [thought(long)], running, 0).openAsync();
    await saysAsync("shows-live-step");

    await feed.putAsync(1, "m0", [thought(long), text(9, "Done.")], ended, 0);
    await Wait.until(() => expect(said()).not.toContain("shows-live-step"));
    await saysAsync("holds-copy");
  });

  it("names the empty line a running reply without a step holds, until its first step comes", async () => {
    await feed.own("Go.", 0).put(1, "m0", [], running, 0).openAsync();
    await saysAsync("holds-live-line");

    await feed.putAsync(1, "m0", [thought(long)], running, 0);
    await Wait.until(() => expect(said()).not.toContain("holds-live-line"));
    await saysAsync("shows-live-step");
  });

  it("names the urgent chip of a message that stands inside a reply", async () => {
    await feed.own("Go.", 0).replyWith([text(0, "I start."), text(1, "Done.")], 1).urgent("Bob", "Stop the build.", 1, "m1", "c1").openAsync();

    await saysAsync("is-urgent");
    expect(feed.all(".steered-message .is-urgent .urgent-chip")).toHaveLength(1);
  });

  it("names a run's closed last call only while it's closed", async () => {
    await feed.own("Go.", 0).replyWith([text(0, "I test."), command(1), command(2)], 1).openAsync();
    await Wait.until(() => expect(feed.all(".run-toggle")).toHaveLength(1), MarkdownWait.coldImport);
    expect(said()).not.toContain("ends-in-closed-call");

    await feed.clickAsync(".run-toggle");
    await saysAsync("ends-in-closed-call");

    await feed.clickAsync(".call-row", 1);
    await Wait.until(() => expect(said()).not.toContain("ends-in-closed-call"));
    await saysAsync();

    await feed.clickAsync(".call-row", 1);
    await saysAsync("ends-in-closed-call");
  });

  it("looks through a message with :has() only from a place its marks name, so a step added to a long reply styles nothing above it", async () => {
    await feed.own("Go.", 0).reply("Done.", 1).openAsync();
    const guard = new RegExp(["nol-markdown-pictured", "nol-message-part-pictured-end", "nol-message-holder", "nol-message-footer", ":not\\(\\[data-nol-part\\]\\)", "data-nol-ends=\"(?:line|text)\"",
      "reply-image", "reply-error", "nol-markdown-image", "nol-message-part-line",
      "\\.nol-message\\S*:focus-within:not\\(\\.nol-message-actions-shown\\)"].join("|"), "u");
    const selectorsOf = (rules: CSSRuleList): string[] => [...rules].flatMap(t => t instanceof CSSStyleRule ? [t.selectorText] : t instanceof CSSGroupingRule ? selectorsOf(t.cssRules) : []);
    const askersOf = (selector: string): string[] => [...selector.matchAll(/:has\(/gu)].map(({ index }) => {
      let depth = 0;
      let from = index;
      while (from > 0 && !(depth === 0 && /[\s,>+~]/u.test(selector.charAt(from - 1)))) {
        const letter = selector.charAt(--from);
        depth = letter === ")" ? depth + 1 : letter === "(" ? Math.max(0, depth - 1) : depth;
      }
      return selector.slice(from, index);
    });
    const askers = [...document.styleSheets].map(t => selectorsOf(t.cssRules)).filter(t => t.some(u => u.includes(".holds-name-work"))).flat().flatMap(askersOf);

    expect(askers.length).toBeGreaterThan(0);
    expect(askers.filter(t => !guard.test(t))).toEqual([]);
  });
});
