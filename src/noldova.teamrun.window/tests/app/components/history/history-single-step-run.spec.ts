/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";
import { DetailKind, MessageDetail, MessageStatus, SubAgent, SubAgentStatus } from "@noldova/teamrun.protocol";
import { ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";
import { userEvent } from "vitest/browser";

import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import type { OpenedRow } from "../../../fixtures/opened-row.fixture";
import { OpenedRows } from "../../../fixtures/opened-rows.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SendSteps } from "../../../fixtures/send-steps.fixture";
import { SingleStepCase } from "../../../fixtures/single-step-case.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent with a reply's single step", () => {
  const { Completed: ended, Failed: failed, Running: running } = MessageStatus;
  const step = (sequence: number, kind: DetailKind, text: string, payload: ConstructorParameters<typeof MessageDetail>[3]): MessageDetail =>
    new MessageDetail(sequence, kind, text, payload, SampleData.timestamp);
  const command = step(0, DetailKind.Command, "> npm test\nAll passed.", { tool: "Bash", toolUseId: "b1", title: "Run the tests" });
  const answered = step(1, DetailKind.Note, "All passed.", { toolUseId: "b1" });
  const second = step(2, DetailKind.Command, "> npm run lint", { tool: "Bash", toolUseId: "b2", title: "Run the linter" });
  const linted = step(3, DetailKind.Note, "No problem.", { toolUseId: "b2" });
  const third = step(4, DetailKind.Command, "> npm start", { tool: "Bash", toolUseId: "b3", title: "Start the app" });
  const edit = step(0, DetailKind.FileChange, "Edit: a.ts",
    { tool: "Edit", title: "Edited a.ts", toolUseId: "e1", input: { file_path: "a.ts", old_string: "before", new_string: "after" } });
  const done = SampleData.detail(9, DetailKind.Text, "Done.");
  const cases = [
    new SingleStepCase("command", [command, answered], "Run the tests", "npm test"),
    new SingleStepCase("read", [step(0, DetailKind.Note, "Read: a.ts", { tool: "Read", title: "Read a.ts", toolUseId: "r1" }),
      step(1, DetailKind.Note, "const a = 1;", { toolUseId: "r1" })], "Read a.ts", "const a = 1;"),
    new SingleStepCase("edit", [edit, step(1, DetailKind.Note, "The file a.ts has been updated.", { toolUseId: "e1" })], "Edited a.ts", "has been updated"),
    new SingleStepCase("thought", [SampleData.detail(0, DetailKind.Reasoning, "First idea.\n\nSecond idea.")], "First idea.", "Second idea.")
  ];
  const places = [
    { name: "with its own name", sequence: 1, origin: "m0", place: (chat: OtherChatsFeed): OtherChatsFeed => chat.own("Go.", 0) },
    { name: "joined to the one above", sequence: 2, origin: "m0", place: (chat: OtherChatsFeed): OtherChatsFeed => chat.own("Go.", 0).reply("First answer.", 1) }
  ];
  const narrow = "in a narrow window";
  let feed: OtherChatsFeed;

  const rowsOf = (): readonly (readonly (string | null)[])[] => feed.all(".run-toggle").map(t => [Required.of(t.querySelector(".run-text")).textContent.trim(),
    t.getAttribute("aria-expanded")]);
  const listed = (): readonly string[] => feed.all(".call-row .call-title")
    .map(t => [...t.childNodes].find(u => u.nodeType === Node.TEXT_NODE && u.textContent?.trim() !== "")?.textContent?.trim() ?? "");
  const listedAsync = (...titles: readonly string[]): Promise<void> => Wait.typed(() => listed().join("\n"), titles.join("\n"));
  const bodies = (): string => feed.all("nol-teamrun-history-message .call-body").map(t => t.textContent).join("\n");
  const showAsync = async (): Promise<void> => {
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".run-toggle")).toHaveLength(1));
  };

  beforeEach(context => {
    feed = new OtherChatsFeed(context.task.suite?.name === narrow ? "420px" : "900px").set(Resources.showLastTextOnlySetting, false);
  });

  afterEach(() => feed.release());

  describe.each(cases)("with one $name", ({ details, title, body }) => {
    const expectSingleAsync = async (): Promise<void> => {
      await showAsync();
      const closed = rowsOf();
      await feed.clickAsync(".run-toggle");
      await Wait.until(() => expect(bodies()).toContain(body));
      const opened = rowsOf();
      const inner = listed();
      await feed.clickAsync(".run-toggle");

      expect([closed, opened, inner]).toEqual([[[title, "false"]], [[title, "true"]], []]);
      expect([rowsOf(), feed.all("nol-teamrun-activity-block")]).toEqual([[[title, "false"]], []]);
    };

    it.each([ended, running])("shows the step's title and opens straight to its body in a reply with its own name, %s", async status => {
      feed.own("Go.", 0).put(1, "m0", [...details, done], status, 0);
      await expectSingleAsync();
    });

    it("shows the step's title and opens straight to its body in a joined reply", async () => {
      feed.own("Go.", 0).reply("First answer.", 1).put(2, "m0", [...details, done], ended, 2);
      await expectSingleAsync();
    });

    it("shows the step's title and opens straight to its body in a reply under a line", async () => {
      feed.own("Go.", 0).reply("Asking Bob.", 1).from("Bob", "It's checked.", 2).put(3, "m2", [...details, done], ended, 2);
      await expectSingleAsync();
      expect(feed.all("nol-teamrun-work-line, nol-teamrun-reply-line").length).toBeGreaterThan(0);
    });

    it("keeps the step open in its place when a second step arrives and ends", async () => {
      feed.set(Resources.showLiveStepSetting, false).own("Go.", 0).put(1, "m0", details, running, 0);
      await showAsync();
      await feed.clickAsync(".run-toggle");
      await Wait.until(() => expect(bodies()).toContain(body));
      const toggle = Required.of(feed.all(".run-toggle")[0]);
      const shown = Required.of(feed.all("nol-teamrun-history-message .call-body")[0]);
      const seen: unknown[] = [];
      for (const isOver of [false, true]) {
        await feed.putAsync(1, "m0", isOver ? [...details, second, linted, done] : [...details, second], isOver ? ended : running, 0);
        await listedAsync(title, "Run the linter");
        seen.push([rowsOf().map(t => t[1]), rowsOf()[0]?.[0] === title, feed.all(".call-row").map(t => t.getAttribute("aria-expanded")),
          feed.all(".run-toggle")[0] === toggle, feed.all("nol-teamrun-history-message .call-body")[0] === shown]);
      }

      expect(seen).toEqual([1, 2].map(() => [["true"], false, ["true", "false"], true, true]));
      expect(bodies()).toContain(body);
    });

    it("keeps the step open once a second step arrives when it was opened on the line of what the reply does now", async () => {
      feed.own("Go.", 0).put(1, "m0", details, running, 0);
      await feed.openAsync();
      await Wait.until(() => expect(feed.all(".step-live-toggle")).toHaveLength(1));
      const before = rowsOf();
      await feed.clickAsync(".step-live-toggle");
      await Wait.until(() => expect(bodies()).toContain(body));
      await feed.putAsync(1, "m0", [...details, second], running, 0);
      await Wait.until(() => expect(rowsOf()).toEqual([[title, "true"]]));
      const single = bodies().includes(body);
      await feed.putAsync(1, "m0", [...details, second, linted, third], running, 0);
      await listedAsync(title, "Run the linter");

      expect([before, single, rowsOf().map(t => t[1]), feed.all(".call-row").map(t => t.getAttribute("aria-expanded"))])
        .toEqual([[], true, ["true"], ["true", "false"]]);
      expect(bodies()).toContain(body);
    });

    it.each(places)("keeps the step open when a second step arrives in a reply $name", async ({ place, sequence, origin }) => {
      feed.set(Resources.showLiveStepSetting, false);
      place(feed).put(sequence, origin, details, running, sequence);
      await showAsync();
      const runs = feed.all(".run-toggle .running-dot").length;
      await feed.clickAsync(".run-toggle");
      await Wait.until(() => expect(bodies()).toContain(body));
      await feed.putAsync(sequence, origin, [...details, second], running, sequence);
      await listedAsync(title, "Run the linter");

      expect([runs, rowsOf().map(t => t[1]), feed.all(".call-row").map(t => t.getAttribute("aria-expanded"))]).toEqual([details.length === 1 ? 1 : 0, ["true"], ["true", "false"]]);
      expect(bodies()).toContain(body);
    });

    it("keeps the step open when a second step arrives in a reply under a line", async () => {
      feed.from("Bob", "It's checked.", 2).awaits("m1").put(1, "m0", details, running, 2);
      await feed.openAsync();
      await feed.clickAsync(".work-open");
      await Wait.until(() => expect(feed.all("button.work-row").length).toBeGreaterThan(0));
      await feed.clickAsync("button.work-row", feed.all("button.work-row").length - 1);
      await feed.putAsync(1, "m0", [...details, second], running, 2);
      await Wait.until(() => expect(feed.all(".call-row").map(t => t.getAttribute("aria-expanded"))).toEqual(["true", "false"]));

      expect(feed.shownTexts(".call-body").join(" ")).toContain(body);
    });

    it.each([ended, running])("says the step in its own row with the live step off, %s", async status => {
      feed.set(Resources.showLiveStepSetting, false).own("Go.", 0).put(1, "m0", details, status, 0);
      await showAsync();

      const shown = details.length === 1 && status === running ? "Second idea." : title;
      expect([rowsOf(), feed.all(".activity-step").length]).toEqual([[[shown, "false"]], 0]);
    });

    it("shows the body once when a text follows the step that was opened on the live line", async () => {
      feed.own("Go.", 0).put(1, "m0", details, running, 0);
      await feed.openAsync();
      await Wait.until(() => expect(feed.all(".step-live-toggle")).toHaveLength(1));
      await feed.clickAsync(".step-live-toggle");
      await Wait.until(() => expect(bodies()).toContain(body));
      await feed.putAsync(1, "m0", [...details, done], running, 0);
      await Wait.until(() => expect(rowsOf()).toEqual([[title, "true"]]));
      const shown = [feed.all("nol-teamrun-activity-block").length, feed.all(".live-step-card").length];
      await feed.clickAsync(".run-toggle");

      expect([shown, rowsOf(), feed.all("nol-teamrun-activity-block").length]).toEqual([[1, 0], [[title, "false"]], 0]);
    });
  });

  it("keeps the finished step's own row above a second running step on the line, and opens each of them in its place", async () => {
    feed.own("Go.", 0).put(1, "m0", [command, answered, second], running, 0);
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".step-live-toggle")).toHaveLength(1));
    const closed = [rowsOf(), feed.all(".activity-step-title").map(t => t.textContent.trim())];
    await feed.clickAsync(".step-live-toggle");
    await Wait.until(() => expect(bodies()).toContain("npm run lint"));
    const live = [rowsOf(), feed.all(".live-step-card").length, bodies().includes("npm test")];
    await feed.clickAsync(".run-toggle");
    await Wait.until(() => expect(bodies()).toContain("npm test"));

    expect(closed).toEqual([[["Run the tests", "false"]], ["Run the linter"]]);
    expect(live).toEqual([[["Run the tests", "false"]], 1, false]);
    expect([rowsOf(), feed.all(".live-step-card").length, feed.all(".activity-step-title").length]).toEqual([[["Run the tests", "true"]], 1, 1]);
  });

  it("leaves a running reply's only step closed once the person closed it on the line", async () => {
    feed.own("Go.", 0).put(1, "m0", [command], running, 0);
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".step-live-toggle")).toHaveLength(1));
    await feed.clickAsync(".step-live-toggle");
    await feed.clickAsync(".step-live-toggle");
    await feed.putAsync(1, "m0", [command, answered, second], running, 0);
    await Wait.typed(() => feed.shownTexts(".activity-step-title").join("\n"), "Run the linter");
    await Wait.until(() => expect([rowsOf(), feed.all(".activity-step-title").map(t => t.textContent.trim())])
      .toEqual([[["Run the tests", "false"]], ["Run the linter"]]));
    await feed.clickAsync(".step-live-toggle");

    await Wait.until(() => expect(bodies()).toContain("npm run lint"));
    expect(rowsOf()).toEqual([["Run the tests", "false"]]);
  });

  it("shows a running step's own title in its row with the live step off", async () => {
    feed.set(Resources.showLiveStepSetting, false).own("Go.", 0).put(1, "m0", [command], running, 0);
    await showAsync();

    expect(rowsOf()).toEqual([["Run the tests", "false"]]);
  });

  it.each(places)("marks a running single step in a reply $name, also for a screen reader, until it ends", async ({ place, sequence, origin }) => {
    feed.set(Resources.showLiveStepSetting, false);
    place(feed).put(sequence, origin, [command], running, sequence);
    await showAsync();
    const marks = (): readonly unknown[] => [feed.all(".run-toggle .running-dot").length, feed.shownTexts(".run-toggle .run-state")];
    const row = Required.of(feed.all(".run-toggle")[0]);
    const seen = marks();
    const left = Required.of(feed.all(".run-text")[0]).getBoundingClientRect().left;
    const dot = Required.of(row.querySelector(".running-dot")).getBoundingClientRect();
    await feed.putAsync(sequence, origin, [command, answered, done], ended, sequence);
    await Wait.until(() => expect(marks()).toEqual([0, []]));

    expect([seen, dot.right < left, dot.width > 0]).toEqual([[1, [Resources.workRunning]], true, true]);
    expect(Required.of(feed.all(".run-text")[0]).getBoundingClientRect().left).toBe(left);
  });

  it("marks a running single step in a reply under a line, also for a screen reader", async () => {
    feed.from("Bob", "It's checked.", 2).awaits("m1").put(1, "m0", [command], running, 2);
    await feed.openAsync();
    await feed.clickAsync(".work-open");
    await Wait.until(() => expect(feed.shownTexts(".work-text").join(" ")).toContain("Run the tests"));
    const rows = feed.all(".work-entry").filter(t => t.textContent.includes("Run the tests"));

    expect(rows.map(t => [t.querySelectorAll(".running-dot").length, t.querySelector(".work-state")?.textContent])).toEqual([[1, Resources.workRunning]]);
  });

  it.each([ThemeMode.Light, ThemeMode.Dark])("draws a single step's row as a summary's and its running dot as the name row's once it ended (%s)", async mode => {
    AppearanceFixture.apply(FixtureTheme.theme, mode);
    const details = [command, answered, second, linted, SampleData.detail(4, DetailKind.Text, "Next."),
      step(5, DetailKind.Command, "> npm start", { tool: "Bash", toolUseId: "b3", title: "Start the app" })];
    const dots = (selector: string): readonly unknown[] => feed.all(selector).map(t => [getComputedStyle(t).color, t.getBoundingClientRect().width]);
    feed.set(Resources.showLiveStepSetting, false).own("Go.", 0).put(1, "m0", details, running, 0);
    await feed.openAsync();
    await Wait.until(() => expect(rowsOf()).toEqual([["Ran 2 commands", "false"], ["Start the app", "false"]]));
    const looks = feed.all(".run-toggle").map(t => [getComputedStyle(t).color, getComputedStyle(t).fontSize, t.getBoundingClientRect().height, t.getBoundingClientRect().left]);
    const marked = dots(".running-dot");
    await feed.putAsync(1, "m0", [...details, step(6, DetailKind.Note, "Started.", { toolUseId: "b3", isError: false })], running, 0);
    await Wait.until(() => expect(dots(".run-toggle .running-dot")).toEqual([]));

    expect(looks[1]).toEqual(looks[0]);
    expect(marked).toHaveLength(1);
    expect(dots(".name-work .running-dot")).toEqual(marked);
    AppearanceFixture.reset();
  });

  it("names no step on the live line once a text follows its finished step, so the step's body shows once, in its own row", async () => {
    feed.own("Go.", 0).put(1, "m0", [command, answered, done], running, 0);
    await showAsync();
    await Wait.until(() => expect([feed.all(".activity-step-title").length, rowsOf().length]).toEqual([0, 1]));
    await feed.clickAsync(".run-toggle");

    expect([feed.all(".step-live-toggle").length, feed.all("nol-teamrun-activity-block").length, rowsOf()]).toEqual([0, 1, [["Run the tests", "true"]]]);
  });

  it("keeps the live line with its open step while the run's list above it opens and closes", async () => {
    feed.own("Go.", 0).put(1, "m0", [command, answered, second, linted, third], running, 0);
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".step-live-toggle")).toHaveLength(1));
    const states = (): readonly unknown[] => [feed.all(".call-row").map(t => t.getAttribute("aria-expanded")), feed.all(".live-step-card").length,
      feed.all(".step-live-toggle").length, feed.all(".run-toggle").length];
    const seen = [states()];
    for (const selector of [".step-live-toggle", ".run-toggle", ".run-toggle"]) {
      await feed.clickAsync(selector);
      seen.push(states());
    }

    expect(seen).toEqual([[[], 0, 1, 1], [[], 1, 1, 1], [["false", "false"], 1, 1, 1], [[], 1, 1, 1]]);
  });

  it.each(places)("opens a failed single step by itself in a reply $name with Open failed steps on, and leaves it closed once the person closed it", async ({ place, sequence, origin }) => {
    const broken = step(0, DetailKind.Command, "$ npm test\nFailed.", { command: "npm test", cwd: "D:\\repo", exitCode: 1, status: "failed" });
    feed.set(Resources.openFailedStepsSetting, true);
    place(feed).put(sequence, origin, [broken, done], running, sequence);
    await showAsync();
    const opened = rowsOf().map(t => t[1]);
    const shown = feed.all("nol-teamrun-activity-block").length;
    await feed.clickAsync(".run-toggle");
    await feed.putAsync(sequence, origin, [broken, done], ended, sequence);

    expect([opened, shown, rowsOf().map(t => t[1]), feed.all("nol-teamrun-activity-block").length]).toEqual([["true"], 1, ["false"], 0]);
  });

  describe("with many kinds of steps under a name row", () => {
    const openedAsync = async (hidden: string | null): Promise<readonly OpenedRow[]> => {
      const agent = new SubAgent("t1", "Explore", "Find the plans", null, SubAgentStatus.Completed, false, 2, 1200, 900, "Found them.", false, null, "Default", "Full Access");
      const said = (sequence: number): MessageDetail => SampleData.detail(sequence, DetailKind.Text, `Next ${sequence}.`);
      const child = (sequence: number, kind: DetailKind, text: string, payload: JsonObject): MessageDetail =>
        new MessageDetail(sequence, kind, text, payload, SampleData.timestamp, 10);
      const looked = (sequence: number): readonly MessageDetail[] => [step(sequence, DetailKind.Note, "ToolSearch (query)",
        { tool: "ToolSearch", input: { query: "select:Read" }, toolUseId: `s${sequence}` }), step(sequence + 1, DetailKind.Note, "", { toolUseId: `s${sequence}`, isError: false })];
      feed.own("Go.", 0).put(1, "m0", [command, answered, said(2), SampleData.detail(3, DetailKind.Reasoning, "First idea.\n\nSecond idea."), said(4),
        ...looked(5), said(7), SampleData.detail(8, DetailKind.Reasoning, "One idea."), said(9),
        step(10, DetailKind.SubAgent, agent.description, agent.toJson()),
        child(11, DetailKind.Command, "> ls", { tool: "Bash", toolUseId: "c1", title: "List the plans" }), child(12, DetailKind.Note, "plan.md", { toolUseId: "c1" }), said(13),
        step(14, DetailKind.Command, "> npm run lint", { tool: "Bash", toolUseId: "b2", title: "Run the linter" }), step(15, DetailKind.Note, "No problem.", { toolUseId: "b2" }),
        SampleData.detail(16, DetailKind.Reasoning, "Third idea.\n\nFourth idea."), ...looked(17), said(19)], ended, 0);
      await feed.openAsync();
      await Wait.until(() => expect(feed.all(".run-toggle").length).toBeGreaterThan(0));
      if (!Object.isNull(hidden))
        feed.view.element().append(Object.assign(document.createElement("style"), { textContent: `${hidden} { display: none !important; }` }));
      await Wait.until(() => expect(feed.shownTexts(".nol-markdown-view").join(" ")).toContain("Next 19."), MarkdownWait.coldImport);
      return new OpenedRows(feed).openAllAsync();
    };

    it("opens every row with an arrow to something of its own to read, in its list and in a sub-agent's steps", async () => {
      const rows = await openedAsync(null);

      expect(rows.filter(t => !t.isExpanded || t.body === "")).toEqual([]);
      expect(rows.map(t => t.title)).toEqual(["Run the tests", "First idea.", expect.stringContaining("Find the plans"), expect.stringContaining("List the plans"),
        expect.any(String), "Run the linter", "Third idea."]);
      expect(feed.shownTexts(".run-note")).toEqual(["Used ToolSearch", "One idea."]);
    });

    it.each([
      { name: "a single step's", hidden: "[data-step='0'] > .call-body", titles: ["Run the tests"] },
      { name: "a single thought's", hidden: "[data-step='3'] > .call-body", titles: ["First idea."] },
      { name: "a listed step's", hidden: "[data-step='14'] > .call-body", titles: ["Run the linter"] }
    ])("finds a row whose arrow works but whose body is gone: $name", async ({ hidden, titles }) => {
      const rows = await openedAsync(hidden);

      expect(rows.every(t => t.isExpanded)).toBe(true);
      expect(rows.filter(t => t.body === "").map(t => t.title)).toEqual(titles);
    });
  });

  it.each([...cases,
    new SingleStepCase("one-sentence thought", [SampleData.detail(0, DetailKind.Reasoning, "One idea.")], "One idea.", ""),
    new SingleStepCase("edit without an output", [step(0, DetailKind.FileChange, "Edit: a.ts", { tool: "Edit", title: "Edited a.ts" })], "Edited a.ts", "")
  ])("opens the name row's arrow to the title of its only step, one $name, which has an arrow only when it opens to more", async ({ details, title, body }) => {
    feed.set(Resources.showLastTextOnlySetting, true).own("Go.", 0).put(1, "m0", [...details, done], ended, 0);
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".activity-toggle")).toHaveLength(1));
    const shown = (): string => Required.of(feed.all("nol-teamrun-history-message").at(-1)).innerText;
    const closed = shown().includes(title);
    await feed.clickAsync(".activity-toggle");
    await Wait.until(() => expect(shown()).toContain(title));
    const arrows = feed.all(".run-toggle").length;
    if (arrows > 0)
      await feed.clickAsync(".run-toggle");
    await Wait.until(() => expect(shown()).toContain(body), MarkdownWait.coldImport);

    expect([closed, arrows]).toEqual([false, body === "" ? 0 : 1]);
  });

  it("has no arrow on the name row while the steps stand between the texts", async () => {
    feed.own("Go.", 0).put(1, "m0", [command, answered, done], ended, 0);
    await showAsync();

    expect([feed.all(".name-work").length, feed.all(".activity-toggle")]).toEqual([1, []]);
  });

  it("has no button for a running step with nothing to open on the live line", async () => {
    feed.own("Go.", 0).put(1, "m0", [step(0, DetailKind.Note, "ToolSearch (query)", { tool: "ToolSearch", input: { query: "select:Read" }, toolUseId: "s1" })], running, 0);
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".activity-step-title")).toHaveLength(1));

    expect(feed.all(".step-live-toggle")).toEqual([]);
  });

  it("says beside a single step's title how it failed", async () => {
    const broken = step(0, DetailKind.Command, "$ npm test\nFailed.", { command: "npm test", cwd: "D:\\repo", exitCode: 1, status: "failed" });
    feed.own("Go.", 0).put(1, "m0", [broken], failed, 0);
    await showAsync();

    expect(feed.all(".run-toggle .run-ending").map(t => t.textContent.trim())).toEqual(["· Failed (exit code 1)"]);
  });

  it("shows a step with nothing more to show as a line that doesn't open", async () => {
    feed.own("Go.", 0).put(1, "m0", [SampleData.detail(0, DetailKind.Reasoning, "One idea."), done], ended, 0);
    await feed.openAsync();
    await Wait.until(() => expect(feed.shownTexts(".run-note")).toEqual(["One idea."]));

    expect(feed.all(".run-toggle, nol-teamrun-activity-block")).toEqual([]);
  });

  it("shows an edit without an output as a line that doesn't open", async () => {
    feed.own("Go.", 0).put(1, "m0", [step(0, DetailKind.FileChange, "Edit: a.ts", { tool: "Edit", title: "Edited a.ts" }), done], ended, 0);
    await feed.openAsync();
    await Wait.until(() => expect(feed.shownTexts(".run-note")).toEqual(["Edited a.ts"]));

    expect(feed.all(".run-toggle, nol-teamrun-activity-block")).toEqual([]);
  });

  it("says a step TeamRun can't read in its own row", async () => {
    const unread = "TeamRun can't read this step. It kept the step's saved data.";
    feed.own("Go.", 0).put(1, "m0", [step(0, DetailKind.Note, unread, { storedJson: "{}" }), done], ended, 0);
    await feed.openAsync();

    await Wait.until(() => expect(feed.shownTexts(".run-note")).toEqual([unread]));
  });

  it.each([
    { name: "a note TeamRun wrote", words: "Plan first is on, and Codex didn't confirm it switched this reply to planning, so TeamRun stopped it. Its next reply starts in a new session.", payload: {} },
    { name: "a step TeamRun can't read", words: "TeamRun can't read this step. It kept the step's saved data.", payload: { storedJson: "{}" } }
  ])("shows the whole of $name in a narrow window, over several lines", async ({ words, payload }) => {
    feed.own("Go.", 0).put(1, "m0", [step(0, DetailKind.Note, words, payload), done], ended, 0);
    feed.view.element().style.width = "320px";
    await feed.openAsync();
    await Wait.until(() => expect(feed.shownTexts(".run-note")).toEqual([words]));
    const text = Required.of(feed.all(".run-text")[0]);

    expect(text.scrollWidth).toBeLessThanOrEqual(text.clientWidth);
    expect(text.clientHeight).toBeGreaterThan(2 * Number.parseFloat(getComputedStyle(text).lineHeight) - 1);
    expect(getComputedStyle(text).whiteSpace).toBe("normal");
  });

  it("says a sub-agent's mode beside its title, closed and open", async () => {
    const agent = new SubAgent("t1", "Explore", "Find the plans", null, SubAgentStatus.Completed, false, 2, 1200, 900, "Found them.", false, null, "Default", "Full Access");
    feed.own("Go.", 0).put(1, "m0", [step(0, DetailKind.SubAgent, agent.description, agent.toJson()), done], ended, 0);
    await showAsync();
    const closed = rowsOf();
    await feed.clickAsync(".run-toggle");
    await Wait.until(() => expect(bodies()).toContain("Found them."));

    const title = `${Resources.formatSubAgentTitle("Explore", "Find the plans")} · ${Resources.formatSubAgentModeNote("Default", "Full Access")}`;
    expect([closed, rowsOf()]).toEqual([[[title, "false"]], [[title, "true"]]]);
  });

  it("keeps the summary for several steps", async () => {
    feed.own("Go.", 0).put(1, "m0", [command, answered, second, linted, done], ended, 0);
    await showAsync();
    await feed.clickAsync(".run-toggle");
    await listedAsync("Run the tests", "Run the linter");

    expect(rowsOf()).toEqual([["Ran 2 commands", "true"]]);
  });

  describe(narrow, () => {
    it("keeps a long title on one line in a narrow window, with the whole title as its tooltip and the arrow inside the row", async () => {
      const long = `Run every test of ${"the-window-package-".repeat(12)} once more`;
      feed.own("Go.", 0).put(1, "m0", [step(0, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b1", title: long, exitCode: 1, status: "failed" }), done], failed, 0);
      await showAsync();
      const row = Required.of(feed.all(".run-toggle")[0]);
      const text = Required.of(row.querySelector<HTMLElement>(".run-text"));
      const arrow = Required.of(row.querySelector(".run-chevron")).getBoundingClientRect();
      const column = Required.of(row.closest(".nol-message-main")).getBoundingClientRect();
      await userEvent.hover(text, { position: { x: 8, y: 8 } });
      await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim()).toBe(long));

      expect([text.scrollWidth > text.clientWidth, getComputedStyle(text).textOverflow, text.getClientRects().length]).toEqual([true, "ellipsis", 1]);
      expect(text.getBoundingClientRect().height).toBeLessThan(Number.parseFloat(getComputedStyle(text).lineHeight) * 1.5);
      expect(arrow.right).toBeLessThanOrEqual(column.right + 0.5);
      await userEvent.unhover(text);
    });

    it.each([
      { name: "thought of one sentence", details: [SampleData.detail(0, DetailKind.Reasoning, `The merge waits for ${"the next green run of main and ".repeat(2)}its tests.`)],
        body: "and its tests." },
      { name: "sent message", details: [SendSteps.call(0, "teamrun_send_message", { chat_id: "c2", text: `@Bob please check ${"every page of ".repeat(5)}the guide.` }),
        SendSteps.answer(1, 0, JSON.stringify(SendSteps.result("c2", [], ["Bob"]).toJson()))], body: "the guide." }
    ])("opens a $name only while its row cuts it", async ({ details, body }) => {
      feed.own("Go.", 0).put(1, "m0", [...details, done], ended, 0);
      await showAsync();
      await feed.clickAsync(".run-toggle");
      await Wait.until(() => expect(feed.shownTexts(".call-thought").join(" ")).toContain(body), MarkdownWait.coldImport);
      await feed.clickAsync(".run-toggle");
      await Wait.until(() => expect(rowsOf().map(t => t[1])).toEqual(["false"]));
      feed.view.element().style.width = "1400px";

      await Wait.until(() => expect([feed.all(".run-note").length, feed.all(".run-toggle").length]).toEqual([1, 0]));
    });
  });
});
