/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";
import { DetailKind, type MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { Resources } from "../../../../src/resources";
import { LineSteps } from "../../../fixtures/line-steps.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { NamedLineCase } from "../../../fixtures/named-line-case.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SendSteps } from "../../../fixtures/send-steps.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WorkingGroup } from "../../../fixtures/working-group.fixture";

describe("HistoryComponent with a line of another teammate's work under a name", () => {
  const tasks: readonly JsonObject[] = [{ kind: "command", name: "Run the unit tests", ending: "exited with code 0", text: "312 passed" },
    { kind: "command", name: "Build the package", ending: "exited with code 1", text: "The changelog has no entry for this version." }];
  let feed: OtherChatsFeed;
  const asked = (f: OtherChatsFeed): OtherChatsFeed => f.own("Check the notes.", 1).reply("The links work.", 1, "Ada");
  const steps: readonly MessageDetail[] = LineSteps.timed(LineSteps.ran, 2);
  const woken: readonly MessageDetail[] = [WorkingGroup.woke, ...steps.slice(1), SampleData.detail(3, DetailKind.Text, String.empty)];
  const kinds: Readonly<Record<string, NamedLineCase>> = {
    "a finished command woke": new NamedLineCase(f => asked(f).put(2, "m1", woken, MessageStatus.Completed, 2).lasted(40).reply("Done.", 3, "Ada"), "Lead worked for 40s"),
    "a finished command woke and the person stopped": new NamedLineCase(f => asked(f).put(2, "m1", woken, MessageStatus.Cancelled, 2).lasted(40).reply("Done.", 3, "Ada"),
      "Lead worked for 40s"),
    "a finished command woke and who still works": new NamedLineCase(f => asked(f).put(2, "m1", woken.slice(0, 2), MessageStatus.Running, 2), "Lead working for 40s"),
    "a message woke": new NamedLineCase(f => asked(f).from("Bob", "They're new.", 2).replyWith(steps, 2).lasted(40).reply("Done.", 3, "Ada"),
      "1 message from Bob · Lead worked for 40s"),
    "a message woke and who still works": new NamedLineCase(f => asked(f).from("Bob", "They're new.", 2).replyWith(steps, 2, MessageStatus.Running),
      "1 message from Bob · Lead working for 40s"),
    "a message woke and who sent one": new NamedLineCase(f => asked(f).from("Bob", "They're new.", 2).replyWith(SendSteps.sent(0, "Dan", OtherChatsFeed.at(2)), 2).lasted(40)
      .reply("Done.", 3, "Ada"), "1 message from Bob · Lead worked for 40s · 1 sent"),
    "two finished commands woke with nothing to do": new NamedLineCase(f => asked(f).taskWake(".", 2, "m1").taskWake(".", 2, "m1").reply("Done.", 3, "Ada"), "Lead · 2 commands"),
    "messages woke beside the name's own": new NamedLineCase(f => asked(f).from("Bob", "They're new.", 2).put(3, "m2", steps, MessageStatus.Completed, 2, "Ada").lasted(40)
      .from("Carol", "These too.", 2).replyWith(steps, 2).lasted(40).reply("Done.", 3, "Ada"), "2 messages from Bob, Carol · Ada and Lead worked for 1m 20s"),
    "messages woke beside two others": new NamedLineCase(f => asked(f).from("Bob", "They're new.", 2).put(3, "m2", steps, MessageStatus.Completed, 2, "Ada").lasted(20)
      .from("Bob", "These too.", 2).put(5, "m4", steps, MessageStatus.Completed, 2, "Bob").lasted(20).from("Bob", "And these.", 2).replyWith(steps, 2).lasted(20)
      .reply("Done.", 3, "Ada"), "3 messages from Bob · Ada, Bob and Lead worked for 1m 0s")
  };

  afterEach(() => feed.release());

  const shownWords = (): readonly string[] => feed.all("nol-teamrun-work-line .sent-toggle").map(t => [...t.querySelectorAll<HTMLElement>(".work-fixed, .work-names, .work-joint")]
    .filter(u => u.checkVisibility()).map(u => u.innerText).join(String.empty));

  const textWidthOf = (words: HTMLElement): number => {
    const range = document.createRange();
    range.selectNodeContents(words);
    return range.getBoundingClientRect().width;
  };

  it.each(Object.keys(kinds))("says whose work a line holds, right before that work, for a teammate whom %s", async kind => {
    const line = kinds[kind];
    if (Object.isUndefined(line))
      throw new TypeError(kind);
    feed = line.build(new OtherChatsFeed()).set(Resources.showLastTextOnlySetting, true).set(Resources.emptyRepliesSetting, ["."]);
    await feed.openAsync();
    await feed.passAsync(2 * Resources.minuteMilliseconds + 40_000);

    await Wait.until(() => expect(shownWords()).toEqual([line.words]), MarkdownWait.coldImport);
    expect(Required.of(feed.all(".work-open")[0]).textContent.replaceAll(/\s+/gu, " ")).toContain(line.words);
  });

  it("counts a line's failed commands after the teammate's name", async () => {
    feed = asked(new OtherChatsFeed()).set(Resources.showLastTextOnlySetting, true).tasksEnded(tasks, 2, "m1", []).reply("Done.", 3, "Ada");
    await feed.openAsync();

    await Wait.until(() => expect(shownWords()).toEqual([expect.stringMatching(/^Lead · 2 (?:tasks|commands) · 1 failed$/u)]), MarkdownWait.coldImport);
  });

  it("names both teammates once the setting shows whole replies, when the line's time holds the answer under it too", async () => {
    feed = asked(new OtherChatsFeed()).set(Resources.showLastTextOnlySetting, false).put(2, "m1", woken, MessageStatus.Completed, 2).lasted(40).reply("Done.", 3, "Ada");
    await feed.openAsync();

    await Wait.until(() => expect(shownWords()).toEqual(["Lead and Ada worked for 41s"]), MarkdownWait.coldImport);
  });

  it.each([{ place: "under its own teammate's name", build: (f: OtherChatsFeed): OtherChatsFeed => f.own("Check the notes.", 1).reply("The links work.", 1) },
    { place: "right after the person's message", build: (f: OtherChatsFeed): OtherChatsFeed => f.own("Check the notes.", 1) }])(
    "leaves the name out of a line $place", async ({ build }) => {
      feed = build(new OtherChatsFeed()).set(Resources.showLastTextOnlySetting, false).from("Bob", "They're new.", 2).replyWith(steps, 2).lasted(40);
      await feed.openAsync();

      await Wait.until(() => expect(shownWords()).toEqual(["1 message from Bob · worked for 40s"]), MarkdownWait.coldImport);
    });

  it.each([{ name: "Lead", least: 260 }, { name: "Alexandria Montgomery", least: 300 }])(
    "keeps the time whole at every width, and leaves out the senders, then the count, then cuts the name $name", async ({ name, least }) => {
      feed = asked(new OtherChatsFeed()).set(Resources.showLastTextOnlySetting, true).from("Bob", "They're new.", 2)
        .put(3, "m2", steps, MessageStatus.Completed, 2, name).lasted(40).reply("Done.", 3, "Ada");
      await feed.openAsync();
      await Wait.until(() => expect(shownWords()).toEqual([`1 message from Bob · ${name} worked for 40s`]), MarkdownWait.coldImport);
      const seen = new Set<string>();
      const cut: string[] = [];
      for (let width = 640; width >= least; width -= 10) {
        feed.view.element().style.width = `${width}px`;
        await feed.view.settleAsync();
        seen.add(Required.of(shownWords()[0]));
        const time = Required.of(feed.all(".work-last .work-fixed")[0]);
        const worker = Required.of(feed.all(".work-worker .work-fixed")[0]);
        if (textWidthOf(time) - time.getBoundingClientRect().width > 0.02 || worker.scrollWidth > worker.clientWidth && Required.of(feed.all(".work-count")[0]).checkVisibility())
          cut.push(`${width}px: ${shownWords().join()}`);
      }

      expect([[...seen], cut]).toEqual([[`1 message from Bob · ${name} worked for 40s`, `1 message · ${name} worked for 40s`, `${name} worked for 40s`], []]);
    });

  it("keeps the name and the time whole above what a teammate does now in a narrow chat", async () => {
    feed = asked(new OtherChatsFeed()).set(Resources.showLastTextOnlySetting, true).put(2, "m1", woken.slice(0, 2), MessageStatus.Running, 2);
    await feed.openAsync();
    await feed.passAsync(2 * Resources.minuteMilliseconds + 40_000);
    await Wait.until(() => expect(shownWords()).toEqual(["Lead working for 40s"]), MarkdownWait.coldImport);
    feed.view.element().style.width = "300px";
    await feed.view.settleAsync();

    const cut = feed.all(".work-head .work-fixed").filter(t => t.checkVisibility() && textWidthOf(t) - t.getBoundingClientRect().width > 0.02);
    const head = Required.of(feed.all(".work-head")[0]).getBoundingClientRect();
    expect([cut.map(t => t.textContent), Required.of(feed.all(".work-live")[0]).getBoundingClientRect().top >= head.bottom]).toEqual([[], true]);
  });

  it.each(["1", "1.75"])("leaves no more than a space between a cut name and its time at zoom %s, and shows the whole name again once it fits", async zoom => {
    const name = "Alexandria Montgomery";
    feed = asked(new OtherChatsFeed()).set(Resources.showLastTextOnlySetting, true).put(2, "m1", woken, MessageStatus.Completed, 2, name).lasted(40).reply("Done.", 3, "Ada");
    await feed.openAsync();
    await Wait.until(() => expect(shownWords()).toEqual([`${name} worked for 40s`]), MarkdownWait.coldImport);
    const worker = Required.of(feed.all(".work-worker .work-fixed")[0]);
    Object.assign(feed.view.element().style, { width: "300px", zoom });
    await feed.view.settleAsync();
    const box = worker.getBoundingClientRect().width;
    const probe = document.createElement("span");
    probe.style.position = "absolute";
    worker.append(probe);
    const widths = [...name].map((_, index) => {
      probe.textContent = `${name.slice(0, index + 1)}…`;
      return probe.getBoundingClientRect().width;
    });
    probe.remove();
    expect([worker.scrollWidth > worker.clientWidth, widths.some(t => Math.abs(t - box) < 0.05)]).toEqual([true, true]);

    feed.view.element().style.width = "640px";
    await feed.view.settleAsync();
    expect([worker.scrollWidth > worker.clientWidth, worker.style.maxWidth]).toEqual([false, String.empty]);
  });
});
