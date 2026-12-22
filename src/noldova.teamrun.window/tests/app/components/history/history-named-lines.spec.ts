/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";
import { DetailKind, type MessageDetail, MessageStatus, Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import { page, userEvent } from "vitest/browser";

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
    "a message woke with nothing to do": new NamedLineCase(f => asked(f).from("Bob", "Ready?", 2).reply(".", 2).reply("Done.", 3, "Ada"), "1 message from Bob · Lead"),
    "a message woke, who only thought": new NamedLineCase(f => asked(f).from("Bob", "Ready?", 2).thought(".", 2).reply("Done.", 3, "Ada"), "1 message from Bob · Lead"),
    "two finished commands woke with nothing to do": new NamedLineCase(f => asked(f).taskWake(".", 2, "m1").taskWake(".", 2, "m1").reply("Done.", 3, "Ada"), "Lead · 2 commands"),
    "messages woke beside the name's own": new NamedLineCase(f => asked(f).from("Bob", "They're new.", 2).put(3, "m2", steps, MessageStatus.Completed, 2, "Ada").lasted(40)
      .from("Carol", "These too.", 2).replyWith(steps, 2).lasted(40).reply("Done.", 3, "Ada"), "2 messages from Bob, Carol · Ada and Lead worked for 1m 20s"),
    "messages woke beside two others": new NamedLineCase(f => asked(f).from("Bob", "They're new.", 2).put(3, "m2", steps, MessageStatus.Completed, 2, "Ada").lasted(20)
      .from("Bob", "These too.", 2).put(5, "m4", steps, MessageStatus.Completed, 2, "Bob").lasted(20).from("Bob", "And these.", 2).replyWith(steps, 2).lasted(20)
      .reply("Done.", 3, "Ada"), "3 messages from Bob · Ada, Bob and Lead worked for 1m 0s")
  };

  afterEach(() => feed.release());

  const shownWords = (): readonly string[] => feed.all("nol-teamrun-work-line .sent-toggle").map(t => [...t.querySelectorAll<HTMLElement>(".work-fixed, .work-names, .sent-toggle > .work-joint")]
    .filter(u => u.checkVisibility()).map(u => u.innerText).join(String.empty));

  const linesNamed = (name: string): number => page.getByRole("button", { name, exact: false }).elements().filter(t => t.matches("nol-teamrun-work-line .work-open")).length;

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

  it.each(["a command", "a message", "a message and a command"].flatMap(source => ["steps", "an empty reply"].flatMap(work => [false, true].flatMap(isRunning =>
    [["Lead"], ["Lead", "Dan"]].flatMap(names => [true, false].map(isLastTextOnly => ({ source, work, isRunning, names, isLastTextOnly })))))))(
    "names $names on the line of $source with $work, running: $isRunning, with only the last text shown: $isLastTextOnly", async ({ source, work, isRunning, names, isLastTextOnly }) => {
      feed = asked(new OtherChatsFeed()).set(Resources.showLastTextOnlySetting, isLastTextOnly).set(Resources.emptyRepliesSetting, ["."]);
      const replies = names.flatMap(name => source === "a message and a command" ? [{ name, isAsked: true }, { name, isAsked: false }] : [{ name, isAsked: source === "a message" }]);
      let next = 2;
      replies.forEach(({ name, isAsked }, index) => {
        const isLive = isRunning && index === replies.length - 1;
        const done = work === "steps" ? steps.slice(0, isLive ? 2 : steps.length) : isLive ? [] : [SampleData.detail(1, DetailKind.Text, ".")];
        const status = isLive ? MessageStatus.Running : MessageStatus.Completed;
        if (isAsked)
          feed.from("Bob", "Ready?", 2).put(next + 1, `m${next}`, done, status, 2, name);
        else
          feed.taskEnded(ProtocolResources.wakeCommandTask, 2, "m1", done.filter(t => t.sequence > 0), status, name);
        next += 2;
      });
      if (!isRunning)
        feed.reply("Done.", 3, "Ada");
      await feed.openAsync();
      const owners = !isLastTextOnly && !isRunning ? [...names, "Ada"] : names;
      const words = Resources.formatNameList(owners);
      const seen: string[] = [];
      const named: number[] = [];
      const read = (): readonly string[] => feed.all(".work-open").flatMap(t => [...t.querySelectorAll<HTMLElement>(".work-worker .work-fixed")]).filter(t => t.checkVisibility()).map(t => t.innerText);
      await Wait.until(() => expect(read()).toHaveLength(1), MarkdownWait.coldImport);
      for (const width of ["900px", "340px"]) {
        feed.view.element().style.width = width;
        await feed.view.settleAsync();
        seen.push(...read());
        named.push(linesNamed(words));
      }

      expect([seen, named]).toEqual([[words, words], [1, 1]]);
      expect(Required.of(feed.all(".work-open")[0]).textContent.split(words)).toHaveLength(2);
    });

  it("draws no line for a teammate whom its own finished command woke with nothing to do", async () => {
    feed = asked(new OtherChatsFeed()).set(Resources.showLastTextOnlySetting, true).set(Resources.emptyRepliesSetting, ["."])
      .put(2, "m1", [WorkingGroup.woke, SampleData.detail(1, DetailKind.Text, ".")], MessageStatus.Completed, 2).reply("Done.", 3, "Ada");
    await feed.openAsync();

    await Wait.until(() => expect(feed.all(".nol-markdown-view").map(t => t.textContent.trim())).toContain("Done."), MarkdownWait.coldImport);
    expect(feed.all("nol-teamrun-work-line .work-open")).toHaveLength(0);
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

  describe("in a narrow chat, under its own teammate's name", () => {
    const answered: readonly MessageDetail[] = [...steps, SampleData.detail(3, DetailKind.Text, "They're right.")];
    const tools = (): HTMLElement => Required.of(feed.all(".work-tools")[0]);
    const shownFixed = (): readonly HTMLElement[] => feed.all(".work-head .work-fixed").filter(t => t.checkVisibility());
    const cutWords = (): readonly string[] => shownFixed().filter(t => textWidthOf(t) - t.getBoundingClientRect().width > 0.02).map(t => t.innerText);
    const overflow = (): number => {
      const viewport = Required.of(feed.view.viewport());
      return viewport.scrollWidth - viewport.clientWidth;
    };
    const wordsEnd = (): number => Math.max(...shownFixed().map(t => t.getBoundingClientRect().right));
    const openAsync = async (width: string): Promise<void> => {
      await feed.openAsync();
      await feed.passAsync(2 * Resources.minuteMilliseconds + 40_000);
      await Wait.until(() => expect(feed.all(".work-open")).toHaveLength(1), MarkdownWait.coldImport);
      feed.view.element().style.width = width;
      await userEvent.unhover(Required.of(feed.view.viewport()));
      await feed.view.settleAsync();
    };

    beforeEach(() => {
      feed = new OtherChatsFeed().own("Check the notes.", 1).reply("The links work.", 1).set(Resources.showLastTextOnlySetting, false)
        .set(Resources.emptyRepliesSetting, ["."]);
    });

    it("says how many messages came and the whole time worked at 300 pixels", async () => {
      feed.from("Bob", "They're new.", 2).replyWith(answered, 2).lasted(40);
      await openAsync("300px");

      await Wait.until(() => expect(shownWords()).toEqual(["1 message · worked for 40s"]));
      expect([feed.all(".work-tools").length, cutWords(), overflow()]).toEqual([1, [], 0]);
    });

    it("says how many messages came and the whole time worked at 300 pixels above what a running reply does now and its Stop", async () => {
      feed.from("Bob", "They're new.", 2).replyWith(answered, 2, MessageStatus.Running);
      await openAsync("300px");

      await Wait.until(() => expect(shownWords()).toEqual(["1 message · working for 40s"]));
      const head = Required.of(feed.all(".work-head")[0]).getBoundingClientRect();
      const stop = Required.of(feed.all(".work-live .work-stop")[0]).getBoundingClientRect();
      const end = feed.view.element().getBoundingClientRect().right;
      expect([cutWords(), overflow(), stop.top >= head.bottom - 1, stop.right <= end]).toEqual([[], 0, true, true]);
    });

    it.each([310, 314, 320, 330, 340, 350, 389])("says the whole time a running reply worked and keeps its Stop in sight at %s pixels", async width => {
      feed.from("Bob", "They're new.", 2).replyWith(answered, 2, MessageStatus.Running);
      await openAsync(`${String(width)}px`);

      await Wait.until(() => expect(shownWords()).toEqual([expect.stringMatching(/working for 40s$/u)]));
      const stop = Required.of(feed.all(".work-live .work-stop")[0]).getBoundingClientRect();
      expect([cutWords(), overflow(), stop.right <= feed.view.element().getBoundingClientRect().right]).toEqual([[], 0, true]);
    });

    it("keeps the check of an empty reply beside the whole time worked", async () => {
      feed.from("Carol", "Ready?", 2).reply(".", 2).from("Bob", "They're new.", 2).replyWith(answered, 2).lasted(40);
      await openAsync("340px");
      const check = Required.of(feed.all(".work-checks")[0]).getBoundingClientRect();

      const end = feed.view.element().getBoundingClientRect().right;
      expect([cutWords(), overflow(), check.left >= wordsEnd(), check.right <= end]).toEqual([[], 0, true, true]);
    });

    it.each(["pointer", "focus", "setting"])("makes room for the line's buttons when the %s shows them, with the time whole, and gives it back", async way => {
      feed.from("Bob", "They're new.", 2).replyWith(answered, 2).lasted(40);
      await openAsync("300px");
      const open = Required.of(feed.all(".work-open")[0]);
      const rested = [shownWords(), tools().getBoundingClientRect().width];
      if (way === "pointer")
        await page.getByRole("button", { name: "worked for 40s", exact: false }).hover();
      else if (way === "focus")
        open.focus();
      else
        await feed.changeAsync(Resources.messageFooterSetting, Resources.messageFooterAlways);
      await Wait.until(() => expect(getComputedStyle(tools()).opacity).toBe("1"));
      await feed.view.settleAsync();
      const box = tools().getBoundingClientRect();
      const end = feed.view.element().getBoundingClientRect().right;
      const shown = [cutWords(), overflow(), box.width > 0, box.left >= wordsEnd(), box.right <= end];
      const words = shownWords().join();
      if (way === "pointer")
        await userEvent.unhover(Required.of(feed.view.viewport()));
      else if (way === "focus")
        open.blur();
      else
        await feed.changeAsync(Resources.messageFooterSetting, null);
      await Wait.until(() => expect(getComputedStyle(tools()).opacity).toBe("0"));
      await feed.view.settleAsync();

      expect(shown).toEqual([[], 0, true, true, true]);
      expect(words).toMatch(/worked for 40s$/u);
      expect([shownWords(), tools().getBoundingClientRect().width]).toEqual(rested);
    });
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

  it.each([{ kind: "nothing", details: [SampleData.detail(0, DetailKind.Text, ".")] },
    { kind: "only a thought", details: [SampleData.detail(0, DetailKind.Reasoning, "Nothing to do."), SampleData.detail(1, DetailKind.Text, ".")] }])(
    "keeps the name of who read a message and answered with $kind on the line at every width, in its accessible name too", async ({ details }) => {
      const name = "Alexandria Montgomery";
      feed = asked(new OtherChatsFeed()).set(Resources.showLastTextOnlySetting, true).set(Resources.emptyRepliesSetting, ["."]).from("Bob", "Ready?", 2)
        .put(3, "m2", details, MessageStatus.Completed, 2, name).reply("Done.", 3, "Ada");
      await feed.openAsync();
      await Wait.until(() => expect(shownWords()).toEqual([`1 message from Bob · ${name}`]), MarkdownWait.coldImport);
      const seen = new Set<string>();
      const named = new Set<number>();
      const cut: string[] = [];
      for (let width = 640; width >= 260; width -= 10) {
        feed.view.element().style.width = `${width}px`;
        await feed.view.settleAsync();
        seen.add(Required.of(shownWords()[0]));
        named.add(linesNamed(name));
        const worker = Required.of(feed.all(".work-worker .work-fixed")[0]);
        if (worker.scrollWidth > worker.clientWidth && Required.of(feed.all(".work-count")[0]).checkVisibility())
          cut.push(`${width}px: ${shownWords().join()}`);
      }

      expect([[...seen], [...named], cut]).toEqual([[`1 message from Bob · ${name}`, `1 message · ${name}`, name], [1], []]);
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
