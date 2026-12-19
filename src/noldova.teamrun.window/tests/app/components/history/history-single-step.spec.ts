/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, MessageDetail, MessageStatus, SubAgent, SubAgentStatus } from "@noldova/teamrun.protocol";

import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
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
  let feed: OtherChatsFeed;

  const rowsOf = (): readonly (readonly (string | null)[])[] => feed.all(".run-toggle").map(t => [Required.of(t.querySelector(".run-text")).textContent.trim(),
    t.getAttribute("aria-expanded")]);
  const listed = (): readonly string[] => feed.all(".call-row .call-title")
    .map(t => [...t.childNodes].find(u => u.nodeType === Node.TEXT_NODE && u.textContent?.trim() !== "")?.textContent?.trim() ?? "");
  const bodies = (): string => feed.all("nol-teamrun-history-message .call-body").map(t => t.textContent).join("\n");
  const showAsync = async (): Promise<void> => {
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".run-toggle")).toHaveLength(1));
  };

  beforeEach(() => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, false);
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
      for (const [added, status] of [[[second], running], [[second, linted, done], ended]] as const) {
        await feed.putAsync(1, "m0", [...details, ...added], status, 0);
        await Wait.until(() => expect(listed()).toEqual([title, "Run the linter"]));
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
      await Wait.until(() => expect(listed()).toEqual([title, "Run the linter"]));

      expect([before, rowsOf().map(t => t[1]), feed.all(".call-row").map(t => t.getAttribute("aria-expanded"))]).toEqual([[], ["true"], ["true", "false"]]);
      expect(bodies()).toContain(body);
    });
  });

  it("shows the only finished step's own title above the line while a second one runs, and lists both once opened, the first open", async () => {
    feed.own("Go.", 0).put(1, "m0", [command, answered, second], running, 0);
    await showAsync();
    const closed = [rowsOf(), feed.all(".activity-step-title").map(t => t.textContent.trim())];
    await feed.clickAsync(".run-toggle");
    await Wait.until(() => expect(listed()).toEqual(["Run the tests", "Run the linter"]));

    expect(closed).toEqual([[["Run the tests", "false"]], ["Run the linter"]]);
    expect([rowsOf(), feed.all(".activity-step-title").length]).toEqual([[["Ran 2 commands", "true"]], 0]);
    expect(feed.all(".call-row").map(t => t.getAttribute("aria-expanded"))).toEqual(["true", "false"]);
  });

  it("leaves a running reply's only step closed once the person closed it on the line", async () => {
    feed.own("Go.", 0).put(1, "m0", [command], running, 0);
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".step-live-toggle")).toHaveLength(1));
    await feed.clickAsync(".step-live-toggle");
    await feed.clickAsync(".step-live-toggle");
    await feed.putAsync(1, "m0", [command, answered, second], running, 0);

    await Wait.until(() => expect(rowsOf()).toEqual([["Run the tests", "false"]]));
  });

  it("shows a running step's own title in its row with the live step off", async () => {
    feed.set(Resources.showLiveStepSetting, false).own("Go.", 0).put(1, "m0", [command], running, 0);
    await showAsync();

    expect(rowsOf()).toEqual([["Run the tests", "false"]]);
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

  it("says a sub-agent's mode beside its title while its row is closed", async () => {
    const agent = new SubAgent("t1", "Explore", "Find the plans", null, SubAgentStatus.Completed, false, 2, 1200, 900, "Found them.", false, null, "Default", "Full Access");
    feed.own("Go.", 0).put(1, "m0", [step(0, DetailKind.SubAgent, agent.description, agent.toJson()), done], ended, 0);
    await showAsync();
    const closed = rowsOf();
    await feed.clickAsync(".run-toggle");
    await Wait.until(() => expect(bodies()).toContain("Found them."));

    const title = Resources.formatSubAgentTitle("Explore", "Find the plans");
    expect([closed, rowsOf()]).toEqual([[[`${title} · ${Resources.formatSubAgentModeNote("Default", "Full Access")}`, "false"]], [[title, "true"]]]);
  });

  it("keeps the summary for several steps", async () => {
    feed.own("Go.", 0).put(1, "m0", [command, answered, second, linted, done], ended, 0);
    await showAsync();
    await feed.clickAsync(".run-toggle");
    await Wait.until(() => expect(listed()).toEqual(["Run the tests", "Run the linter"]));

    expect(rowsOf()).toEqual([["Ran 2 commands", "true"]]);
  });
});
