/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SendSteps } from "../../../fixtures/send-steps.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent offering to open a step only when there's more to read", () => {
  const { Completed: ended, Running: running } = MessageStatus;
  const step = (sequence: number, kind: DetailKind, text: string, payload: ConstructorParameters<typeof MessageDetail>[3]): MessageDetail =>
    new MessageDetail(sequence, kind, text, payload, SampleData.timestamp);
  const command = step(0, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b1", title: "Run the tests" });
  const answered = step(1, DetailKind.Note, "All passed.", { toolUseId: "b1", isError: false });
  const done = SampleData.detail(9, DetailKind.Text, "Done.");
  const sentence = "The merge waits for the next **green** run of main and for its tests to pass.";
  const shownSentence = "The merge waits for the next green run of main and for its tests to pass.";
  const thought = (text: string, sequence: number = 4): MessageDetail => SampleData.detail(sequence, DetailKind.Reasoning, text);
  let feed: OtherChatsFeed;

  const sized = async (width: number): Promise<void> => {
    feed.view.element().style.width = `${String(width)}px`;
    await feed.view.settleAsync();
  };

  beforeEach(() => {
    feed = new OtherChatsFeed("900px").set(Resources.showLastTextOnlySetting, false);
  });

  afterEach(() => feed.release());

  describe.each([true, false])("with Show only a reply's last text: %s", isFolded => {
    it.each([
      { name: "one sentence in a wide window", text: sentence, shown: shownSentence, width: 900, opens: false },
      { name: "one sentence in a narrow window", text: sentence, shown: shownSentence, width: 360, opens: true },
      { name: "several sentences in a wide window", text: "First idea.\n\nSecond idea.", shown: "Second idea.", width: 900, opens: true },
      { name: "several sentences in a narrow window", text: "First idea.\n\nSecond idea.", shown: "Second idea.", width: 360, opens: true }
    ])("opens a thought of $name only when the line or row doesn't say it all", async ({ text, shown, width, opens }) => {
      feed.set(Resources.showLastTextOnlySetting, isFolded).own("Go.", 0).put(1, "m0", [thought(text)], running, 0);
      feed.view.element().style.width = `${String(width)}px`;
      await feed.openAsync();
      await Wait.until(() => expect(feed.shownTexts(".activity-step-title")).toEqual([shown]));
      await feed.view.settleAsync();
      const seen = [feed.all(".step-live-toggle").length, feed.all(".step-live-words").length];
      if (opens) {
        await feed.clickAsync(".step-live-toggle");
        await Wait.until(() => expect(feed.shownTexts(".live-step-card .call-thought").join(" ")).toContain(shown), MarkdownWait.coldImport);
        await feed.clickAsync(".step-live-toggle");
      }
      await feed.putAsync(1, "m0", [thought(text), done], ended, 0);
      if (isFolded)
        await feed.clickAsync(".activity-toggle");
      const row = isFolded ? ".call-row" : ":is(.run-toggle, .run-note)";
      await Wait.until(() => expect(feed.all(row)).toHaveLength(1));
      await feed.view.settleAsync();

      expect([seen, feed.all(row).map(t => t.localName === "button")]).toEqual([opens ? [1, 0] : [0, 1], [opens]]);
    });
  });

  it("keeps a cut thought opened on the live line open in a wide window, and leaves its words plain once it's closed", async () => {
    feed.own("Go.", 0).put(1, "m0", [thought(sentence)], running, 0);
    feed.view.element().style.width = "360px";
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".step-live-toggle")).toHaveLength(1));
    await feed.clickAsync(".step-live-toggle");
    await Wait.until(() => expect(feed.all(".live-step-card")).toHaveLength(1));
    await sized(900);
    const open = feed.all(".live-step-card").length;
    await feed.clickAsync(".step-live-toggle");
    await feed.view.settleAsync();

    expect([open, feed.all(".live-step-card").length, feed.all(".step-live-toggle").length, feed.all(".step-live-words").length]).toEqual([1, 0, 0, 1]);
  });

  it("keeps a cut thought open in its list when a second step arrives after the window got wide", async () => {
    feed.set(Resources.showLiveStepSetting, false).own("Go.", 0).put(1, "m0", [thought(sentence)], running, 0);
    feed.view.element().style.width = "360px";
    await feed.openAsync();
    await Wait.until(() => expect(feed.all(".run-toggle")).toHaveLength(1));
    await feed.clickAsync(".run-toggle");
    await sized(900);
    await feed.putAsync(1, "m0", [thought(sentence), step(5, DetailKind.Command, "> ls", { tool: "Bash", toolUseId: "b2", title: "List the files" })], running, 0);

    expect(feed.all(".call-row").map(t => t.getAttribute("aria-expanded"))).toEqual(["true", "false"]);
  });

  const sent = [SendSteps.call(4, "teamrun_send_message", { chat_id: "c2", text: "Please check every page of the guide once more today." }),
    SendSteps.answer(5, 4, JSON.stringify(SendSteps.result("c2", [], ["Bob"]).toJson()))];
  const rows = [
    ...[{ kind: "thought", details: [thought(sentence)] }, { kind: "sent message", details: sent }].flatMap(({ kind, details }) => [
      { name: `a ${kind}'s own row`, words: ".run-text", openAsync: async (): Promise<void> => {
        feed.own("Go.", 0).put(1, "m0", [...details, done], ended, 0);
        await feed.openAsync();
      } },
      { name: `a ${kind}'s row in a list`, words: ".call:last-child > .call-row .call-title", openAsync: async (): Promise<void> => {
        feed.own("Go.", 0).put(1, "m0", [command, answered, ...details, done], ended, 0);
        await feed.openAsync();
        await feed.clickAsync(".run-toggle");
      } }]),
    { name: "a message's row under a line", words: ".work-text", openAsync: async (): Promise<void> => {
      feed.from("Bob", "Please check every page of the guide once more today.", 1);
      await feed.openAsync();
      await feed.clickAsync(".work-open");
    } }
  ];

  describe.each(rows)("in $name", ({ words, openAsync }) => {
    const text = (): HTMLElement => Required.of(feed.all(words)[0]);
    const isButton = (): boolean => !Object.isNull(text().closest("button"));
    const boundaryAsync = async (): Promise<number> => {
      await openAsync();
      await Wait.until(() => expect(feed.all(words)).toHaveLength(1));
      await sized(1000);
      const own = text();
      const row = Required.of(own.closest(".run-note, .call-said, .work-said"));
      const room = Required.of(row.classList.contains("run-note") ? row.parentElement : row).getBoundingClientRect().right - own.getBoundingClientRect().left;
      await sized(Math.ceil(1000 - room + own.getBoundingClientRect().width));
      for (let width = feed.view.element().clientWidth + 12; ; width--) {
        await sized(width);
        if (isButton())
          return width;
      }
    };

    it("has an arrow at the same widths whichever way they're reached, and never cuts words without one", async () => {
      const boundary = await boundaryAsync();
      const widths = [-48, -20, -8, 0, 1, 8, 16, 24, 32, 48].map(t => boundary + t);
      const seen = new Map<number, boolean[]>();
      const cut: number[] = [];
      for (const width of [...widths.toReversed(), ...widths]) {
        await sized(width);
        seen.set(width - boundary, [...seen.get(width - boundary) ?? [], isButton()]);
        if (!isButton() && text().scrollWidth > text().clientWidth)
          cut.push(width - boundary);
      }

      expect([...seen].toSorted(([a], [b]) => a - b)).toEqual([...[-48, -20, -8, 0].map(t => [t, [true, true]]), ...[1, 8, 16, 24, 32, 48].map(t => [t, [false, false]])]);
      expect(cut).toEqual([]);
    });

    it("stays open when the window gets wide enough, and has no arrow once it's closed", async () => {
      const boundary = await boundaryAsync();
      await sized(boundary - 20);
      const toggle = (): HTMLElement => Required.of(text().closest("button"));
      toggle().click();
      await feed.view.settleAsync();
      const opened = toggle().getAttribute("aria-expanded");
      await sized(boundary + 12);
      const kept = toggle().getAttribute("aria-expanded");
      toggle().click();
      await feed.view.settleAsync();

      expect([opened, kept, isButton()]).toEqual(["true", "true", false]);
    });

    it("keeps its button, with the focus, when it's closed while its words are cut", async () => {
      await sized(await boundaryAsync() - 20);
      const toggle = Required.of(text().closest("button"));
      toggle.focus();
      toggle.click();
      await feed.view.settleAsync();
      toggle.click();
      await feed.view.settleAsync();

      expect([text().closest("button") === toggle, document.activeElement === toggle, toggle.getAttribute("aria-expanded")]).toEqual([true, true, "false"]);
    });
  });
});
