/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SendSteps } from "../../../fixtures/send-steps.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent keeping a single step as the reader left it", () => {
  const { Completed: ended, Running: running } = MessageStatus;
  const step = (sequence: number, kind: DetailKind, text: string, payload: ConstructorParameters<typeof MessageDetail>[3]): MessageDetail =>
    new MessageDetail(sequence, kind, text, payload, SampleData.timestamp);
  const command = step(0, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b1", title: "Run the tests" });
  const answered = step(1, DetailKind.Note, "All passed.", { toolUseId: "b1", isError: false });
  const broken = step(1, DetailKind.Note, "Two failed.", { toolUseId: "b1", isError: true });
  const second = step(2, DetailKind.Command, "> npm run lint", { tool: "Bash", toolUseId: "b2", title: "Run the linter" });
  const linted = step(3, DetailKind.Note, "No problem.", { toolUseId: "b2", isError: false });
  const third = step(4, DetailKind.Command, "> npm start", { tool: "Bash", toolUseId: "b3", title: "Start the app" });
  const started = step(5, DetailKind.Note, "It runs.", { toolUseId: "b3", isError: false });
  const done = SampleData.detail(9, DetailKind.Text, "Done.");
  const opener = ":is(.run-toggle, .step-live-toggle)";
  const places = [
    { place: "with its own name", sequence: 1, origin: "m0", fill: (chat: OtherChatsFeed): OtherChatsFeed => chat.own("Go.", 0) },
    { place: "joined to the one above", sequence: 2, origin: "m0", fill: (chat: OtherChatsFeed): OtherChatsFeed => chat.own("Go.", 0).reply("First answer.", 1) }
  ];
  const cases = places.flatMap(place => [true, false].flatMap(isLive => [true, false].map(isByHand =>
    ({ ...place, isLive, isByHand, live: isLive ? "on" : "off", who: isByHand ? "the reader" : "Open failed steps" }))));
  let feed: OtherChatsFeed;

  const shows = (body: string): boolean => feed.shownTexts(":is(.call-body, .work-message)").join(" ").includes(body);
  const opensAsync = async (): Promise<void> => {
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(opener)).toHaveLength(1));
  };

  beforeEach(() => {
    feed = new OtherChatsFeed("900px").set(Resources.showLastTextOnlySetting, false);
  });

  afterEach(() => feed.release());

  describe.each(cases)("in a reply $place, with Live step $live, opened by $who", ({ sequence, origin, fill, isLive, isByHand }) => {
    const first = isByHand ? [command, answered] : [command, broken];
    const body = isByHand ? "All passed." : "Two failed.";
    const startAsync = async (): Promise<void> => {
      feed.set(Resources.showLiveStepSetting, isLive).set(Resources.openFailedStepsSetting, !isByHand);
      fill(feed).put(sequence, origin, first, running, sequence);
      await opensAsync();
      if (isByHand)
        await feed.clickAsync(opener);
      await Wait.until(() => expect(shows(body)).toBe(true));
    };
    const followAsync = async (): Promise<readonly boolean[]> => {
      const seen: boolean[] = [];
      for (const [details, status] of [[[second], running], [[second, linted], running], [[second, linted, third], running],
        [[second, linted, third, started], running], [[second, linted, third, started, done], ended]] as const) {
        await feed.putAsync(sequence, origin, [...first, ...details], status, sequence);
        seen.push(shows(body));
      }
      return seen;
    };

    it("stays open through a retry, its end, a third step and the reply's end", async () => {
      await startAsync();

      expect(await followAsync()).toEqual([true, true, true, true, true]);
    });

    it("stays closed through the same once the reader closed it", async () => {
      await startAsync();
      await feed.clickAsync(opener);
      const closed = shows(body);

      expect([closed, ...await followAsync()]).toEqual([false, false, false, false, false, false]);
    });

    it("stays open or closed when the reply ends without another step", async () => {
      await startAsync();
      await feed.putAsync(sequence, origin, [...first, done], ended, sequence);
      const open = shows(body);
      await feed.clickAsync(opener);
      await feed.putAsync(sequence, origin, first, ended, sequence);

      expect([open, shows(body)]).toEqual([true, false]);
    });

    it("stays closed once the reader closed the list it had joined", async () => {
      await startAsync();
      await feed.putAsync(sequence, origin, [...first, second, linted, third], running, sequence);
      await Wait.until(() => expect(feed.all(".call-row")).toHaveLength(feed.all(".activity-step").length > 0 ? 2 : 3));
      await feed.clickAsync(".run-toggle");
      const closed = shows(body);
      await feed.putAsync(sequence, origin, [...first, second, linted, third, started], running, sequence);
      const later = shows(body);
      await feed.putAsync(sequence, origin, [...first, second, linted, third, started, done], ended, sequence);

      expect([closed, later, shows(body), feed.all(".run-toggle").map(t => t.getAttribute("aria-expanded"))]).toEqual([false, false, false, ["false"]]);
    });
  });

  describe.each([true, false])("in a reply under a line, with Live step on: %s", isLive => {
    const idea = SampleData.detail(0, DetailKind.Reasoning, "First idea.\n\nSecond idea.");
    const row = "button.work-row";
    const startAsync = async (first: readonly MessageDetail[]): Promise<void> => {
      feed.set(Resources.showLiveStepSetting, isLive).set(Resources.openFailedStepsSetting, true);
      feed.own("Go.", 0).reply("Asking Bob.", 1).from("Bob", "It's checked.", 2).put(3, "m2", first, running, 3);
      await feed.openAsync();
      await feed.clickAsync(".work-open");
      await Wait.until(() => expect(feed.all(row)).toHaveLength(1));
      await feed.clickAsync(row);
    };
    const followAsync = async (first: readonly MessageDetail[], body: string): Promise<readonly boolean[]> => {
      const seen: boolean[] = [];
      for (const [details, status] of [[[second], running], [[second, linted], running], [[second, linted, done], running], [[second, linted, done], ended]] as const) {
        await feed.putAsync(3, "m2", [...first, ...details], status, 3);
        seen.push(shows(body));
      }
      return seen;
    };

    it.each([
      { name: "command", first: [command, answered], body: "All passed." },
      { name: "failed command", first: [command, broken], body: "Two failed." },
      { name: "thought", first: [idea], body: "Second idea." }
    ])("keeps a $name the reader opened open through a second step and once the reply has ended and left the line", async ({ first, body }) => {
      await startAsync(first);
      await Wait.until(() => expect(shows(body)).toBe(true));

      expect(await followAsync(first, body)).toEqual([true, true, true, true]);
      expect(feed.all(".run-toggle").map(t => t.getAttribute("aria-expanded"))).toEqual(["true"]);
    });

    it("keeps a failed step the reader closed closed, also once the reply has ended and left the line", async () => {
      await startAsync([command, broken]);
      await feed.clickAsync(row);

      expect(await followAsync([command, broken], "Two failed.")).toEqual([false, false, false, false]);
    });

    it("keeps a failed step the reader closed closed when the reply ends without another", async () => {
      await startAsync([command, broken]);
      await feed.clickAsync(row);
      await feed.putAsync(3, "m2", [command, broken, done], ended, 3);

      expect([shows("Two failed."), feed.all(".run-toggle").map(t => t.getAttribute("aria-expanded"))]).toEqual([false, ["false"]]);
    });

    it("leaves a run open while one of its rows in the line is, though the reader closed another", async () => {
      const sent = [SendSteps.call(2, "teamrun_send_message", { chat_id: "c2", text: "Please check it.\n\nThen say so." }),
        SendSteps.answer(3, 2, JSON.stringify(SendSteps.result("c2", [], ["Bob"]).toJson()))];
      await startAsync([command, answered]);
      await feed.putAsync(3, "m2", [command, answered, ...sent], running, 3);
      await Wait.until(() => expect(feed.all(row)).toHaveLength(2));
      const index = feed.all(row).findIndex(t => t.textContent.includes("Please check it."));
      await feed.clickAsync(row, index);
      await feed.clickAsync(row, 1 - index);
      await feed.putAsync(3, "m2", [command, answered, ...sent, done], ended, 3);
      await Wait.until(() => expect(feed.all(".run-toggle")).toHaveLength(1));

      expect(feed.all(".call-row").map(t => t.getAttribute("aria-expanded"))).toEqual(["false", "true"]);
    });
  });

  it.each(places)("keeps a running step the reader closed closed once it fails in a reply $place, with Open failed steps on", async ({ sequence, origin, fill }) => {
    const seen: boolean[] = [];
    feed.set(Resources.openFailedStepsSetting, true);
    fill(feed).put(sequence, origin, [command], running, sequence);
    await opensAsync();
    await feed.clickAsync(opener);
    await Wait.until(() => expect(shows("npm test")).toBe(true));
    await feed.clickAsync(opener);
    for (const details of [[command, broken], [command, broken, second], [command, broken, second, linted, done]]) {
      await feed.putAsync(sequence, origin, details, running, sequence);
      seen.push(shows("Two failed."));
    }

    expect(seen).toEqual([false, false, false]);
  });

  it("keeps a running step the reader opened and closed on the live line closed once it fails, after an earlier step, with Open failed steps on", async () => {
    feed.set(Resources.openFailedStepsSetting, true).own("Go.", 0).put(1, "m0", [command, answered, second], running, 0);
    await feed.openAsync();
    await Wait.until(() => expect([feed.all(".run-toggle"), feed.all(".step-live-toggle")].map(t => t.length)).toEqual([1, 1]));
    await feed.clickAsync(".step-live-toggle");
    await Wait.until(() => expect(shows("npm run lint")).toBe(true));
    await feed.clickAsync(".step-live-toggle");
    await feed.putAsync(1, "m0", [command, answered, second, step(3, DetailKind.Note, "One problem.", { toolUseId: "b2", isError: true })], running, 0);

    expect([shows("One problem."), feed.all(".run-toggle").map(t => t.getAttribute("aria-expanded"))]).toEqual([false, ["false"]]);
  });

  it.each([true, false])("keeps a later step opened from the live line open once the line moves on, with the reader having closed it: %s", async isClosed => {
    feed.own("Go.", 0).put(1, "m0", [command, answered, second, linted], running, 0);
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".step-live-toggle")).toHaveLength(1));
    await feed.clickAsync(".step-live-toggle");
    await Wait.until(() => expect(shows("No problem.")).toBe(true));
    if (isClosed)
      await feed.clickAsync(".step-live-toggle");
    const seen: boolean[] = [];
    for (const [details, status] of [[[third], running], [[third, started, done], ended]] as const) {
      await feed.putAsync(1, "m0", [command, answered, second, linted, ...details], status, 0);
      seen.push(shows("No problem."));
    }

    expect(seen).toEqual([!isClosed, !isClosed]);
  });

  it("keeps a step opened on the live line closed once the reader closed the row it got when a text followed", async () => {
    const between = SampleData.detail(2, DetailKind.Text, "One more look.");
    const later = step(3, DetailKind.Command, "> npm run lint", { tool: "Bash", toolUseId: "b2", title: "Run the linter" });
    feed.own("Go.", 0).put(1, "m0", [command, answered], running, 0);
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".step-live-toggle")).toHaveLength(1));
    await feed.clickAsync(".step-live-toggle");
    await feed.putAsync(1, "m0", [command, answered, between], running, 0);
    await Wait.until(() => expect(feed.all(".run-toggle")).toHaveLength(1));
    const seen = [shows("All passed.")];
    await feed.clickAsync(".run-toggle");
    seen.push(shows("All passed."));
    for (const [details, status] of [[[later], running], [[later, done], ended]] as const) {
      await feed.putAsync(1, "m0", [command, answered, between, ...details], status, 0);
      seen.push(shows("All passed."));
    }

    expect(seen).toEqual([true, false, false, false]);
  });

  describe("with only the last text shown", () => {
    const openNameAsync = async (): Promise<void> => {
      await feed.clickAsync(".activity-toggle");
      await feed.view.settleAsync();
    };

    beforeEach(() => feed.set(Resources.showLastTextOnlySetting, true).own("Go.", 0));

    it.each([true, false])("keeps a step opened on the live line open under an opened name, with the name opened first: %s", async isNameFirst => {
      feed.put(1, "m0", [command, answered], running, 0);
      await feed.openAsync();
      await Wait.until(() => expect(feed.all(".step-live-toggle")).toHaveLength(1));
      if (isNameFirst)
        await openNameAsync();
      await feed.clickAsync(".step-live-toggle");
      await Wait.until(() => expect(shows("All passed.")).toBe(true));
      if (!isNameFirst)
        await openNameAsync();
      const seen = [shows("All passed.")];
      for (const [details, status] of [[[second], running], [[second, linted, done], ended]] as const) {
        await feed.putAsync(1, "m0", [command, answered, ...details], status, 0);
        seen.push(shows("All passed."));
      }

      expect(seen).toEqual([true, true, true]);
    });

    it("opens a failed step by itself once its name is open, unless the reader closed it on the live line", async () => {
      feed.set(Resources.openFailedStepsSetting, true).put(1, "m0", [command, broken, done], ended, 0).own("Again.", 2).put(3, "m2", [command], running, 2);
      await feed.openAsync();
      await Wait.until(() => expect(feed.all(".step-live-toggle")).toHaveLength(1));
      await feed.clickAsync(".step-live-toggle");
      await feed.clickAsync(".step-live-toggle");
      await feed.putAsync(3, "m2", [command, broken, done], ended, 2);
      const closed = feed.all(".run-toggle").length;
      for (const toggle of feed.all(".activity-toggle"))
        toggle.click();
      await Wait.until(() => expect(feed.all(".run-toggle")).toHaveLength(2));
      await feed.view.settleAsync();

      expect([closed, feed.all(".run-toggle").map(t => t.getAttribute("aria-expanded"))]).toEqual([0, ["true", "false"]]);
    });
  });

  const joined = [
    { name: "two, both running", statuses: [running, running], folded: 2, listed: 1 },
    { name: "two, the last running", statuses: [ended, running], folded: 2, listed: 2 },
    { name: "three, all running", statuses: [running, running, running], folded: 3, listed: 1 },
    { name: "three, the last running", statuses: [ended, ended, running], folded: 3, listed: 3 },
    { name: "three, the second running", statuses: [ended, running, ended], folded: 2, listed: 2 }
  ].flatMap(t => [true, false].flatMap(isLastTextOnly => [1, 2].map(count => ({ ...t, isLastTextOnly, count, owner: isLastTextOnly ? t.folded : t.listed }))));
  const partSteps = (index: number, count: number): readonly MessageDetail[] => [
    ...count > 1 ? [command, answered] : [],
    step(2, DetailKind.Command, `> npm run part-${index + 1}`, { tool: "Bash", toolUseId: "b2", title: `Run part ${index + 1}` }),
    step(3, DetailKind.Note, `Part ${index + 1} passed.`, { toolUseId: "b2", isError: false })
  ];
  const passed = (): readonly string[] => feed.shownTexts(":is(.call-body, .work-message)").flatMap(t => t.match(/Part \d passed/gu) ?? []);

  it.each(joined.filter(t => t.isLastTextOnly || t.count > 1 || t.statuses.at(-1) === running))(
    "keeps a step opened on the live line with its own reply, and the same step of the others closed, in $name with $count steps each, with only the last text shown: $isLastTextOnly",
    async ({ statuses, isLastTextOnly, count, owner }) => {
      const steps = (index: number): readonly MessageDetail[] => partSteps(index, count);
      feed.set(Resources.showLastTextOnlySetting, isLastTextOnly).own("Go.", 0);
      statuses.forEach((status, index) => feed.put(index + 1, `m${index}`, steps(index), status, 0));
      await feed.openAsync();
      await Wait.until(() => expect(feed.all(".step-live-toggle")).toHaveLength(1));
      await feed.clickAsync(".step-live-toggle");
      await Wait.until(() => expect(passed()).toEqual([`Part ${owner} passed`]));
      for (const index of statuses.keys())
        await feed.putAsync(index + 1, `m${index}`, [...steps(index), ...index === statuses.length - 1 ? [done] : []], ended, 0);
      if (isLastTextOnly)
        await feed.clickAsync(".activity-toggle");

      await Wait.until(() => expect(feed.all(".run-toggle").map(t => t.getAttribute("aria-expanded"))).toEqual(statuses.map((_, index) => String(index + 1 === owner))));
      expect(passed()).toEqual([`Part ${owner} passed`]);
    });

  it("only names a step on the live line while the reply it belongs to, above the one with the line, shows it in a row of its own", async () => {
    feed.own("Go.", 0);
    [ended, running, ended].forEach((status, index) => feed.put(index + 1, `m${index}`, partSteps(index, 1), status, 0));
    await feed.openAsync();
    await Wait.typed(() => feed.shownTexts(".activity-step-title").join(), "Run part 2");
    expect([feed.all(".run-toggle").length, feed.all(".step-live-toggle")]).toEqual([3, []]);
    await feed.clickAsync(".run-toggle", 1);
    await Wait.until(() => expect(passed()).toEqual(["Part 2 passed"]));

    expect(feed.all(".run-toggle").map(t => t.getAttribute("aria-expanded"))).toEqual(["false", "true", "false"]);
  });

  it("only names a step on the live line once the reader opened the list it stands in, in a reply above the one with the line", async () => {
    feed.own("Go.", 0);
    [ended, running, ended].forEach((status, index) => feed.put(index + 1, `m${index}`, partSteps(index, 2), status, 0));
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".step-live-toggle")).toHaveLength(1));
    await feed.clickAsync(".step-live-toggle");
    await Wait.until(() => expect(passed()).toEqual(["Part 2 passed"]));
    await feed.clickAsync(".run-toggle", 1);

    await Wait.until(() => expect(feed.all(".step-live-toggle")).toEqual([]));
    expect(passed()).toEqual(["Part 2 passed"]);
  });

  it("closes a step that opened by itself when Open failed steps is turned off, and opens it again with it", async () => {
    feed.set(Resources.openFailedStepsSetting, true).own("Go.", 0).put(1, "m0", [command, broken, done], ended, 0);
    await opensAsync();
    const seen = [shows("Two failed.")];
    for (const isOn of [false, true]) {
      feed.set(Resources.openFailedStepsSetting, isOn);
      await feed.view.settleAsync();
      seen.push(shows("Two failed."));
    }

    expect(seen).toEqual([true, false, true]);
    expect(Required.of(feed.all(".run-toggle")[0]).getAttribute("aria-expanded")).toBe("true");
  });
});
