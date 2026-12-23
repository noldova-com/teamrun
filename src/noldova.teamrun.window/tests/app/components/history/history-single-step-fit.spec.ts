/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Chat, DetailKind, MessageDetail, MessageStatus, MethodName } from "@noldova/teamrun.protocol";

import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SendSteps } from "../../../fixtures/send-steps.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WidthSearch } from "../../../fixtures/width-search.fixture";
import { Resources } from "../../../../src/resources";

describe("HistoryComponent offering to open a step only when there's more to read", () => {
  const { Completed: ended, Running: running } = MessageStatus;
  const step = (sequence: number, kind: DetailKind, text: string, payload: ConstructorParameters<typeof MessageDetail>[3]): MessageDetail =>
    new MessageDetail(sequence, kind, text, payload, SampleData.timestamp);
  const chatId = "0192e4f0-7c1a-7b2e-9d3f-111111111111";
  const command = step(0, DetailKind.Command, "> npm test", { tool: "Bash", toolUseId: "b1", title: "Run the tests" });
  const answered = step(1, DetailKind.Note, "All passed.", { toolUseId: "b1", isError: false });
  const done = SampleData.detail(9, DetailKind.Text, "Done.");
  const sentence = "The merge waits for the next **green** run of main and for its tests to pass.";
  const shownSentence = "The merge waits for the next green run of main and for its tests to pass.";
  const thought = (text: string, sequence: number = 4): MessageDetail => SampleData.detail(sequence, DetailKind.Reasoning, text);
  let feed: OtherChatsFeed;

  const sizedAsync = async (width: number): Promise<void> => {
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
      const row = ":is(.run-toggle, .run-note)";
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
    await sizedAsync(900);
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
    await sizedAsync(900);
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

  describe.each(rows)("in $name", ({ name, words, openAsync }) => {
    const text = (): HTMLElement => Required.of(feed.all(words)[0]);
    const isButton = (): boolean => !Object.isNull(text().closest("button"));
    const boundaryAsync = async (): Promise<number> => {
      await openAsync();
      feed.view.element().style.setProperty("--nol-teamrun-panel-side", "3.25rem");
      await Wait.until(() => expect(feed.all(words)).toHaveLength(1));
      await sizedAsync(1000);
      const own = text();
      const row = Required.of(own.closest(".run-note, .call-said, .work-said"));
      const room = Required.of(row.classList.contains("run-note") ? row.parentElement : row).getBoundingClientRect().right - own.getBoundingClientRect().left;
      await sizedAsync(Math.ceil(1000 - room + own.getBoundingClientRect().width));
      return WidthSearch.firstAsync(name, feed.view.element().clientWidth + 12, async width => {
        await sizedAsync(width);
        return isButton();
      });
    };

    it("has an arrow at the same widths whichever way they're reached, and never cuts words without one", async () => {
      const boundary = await boundaryAsync();
      const widths = [-48, -20, -8, 0, 1, 8, 16, 24, 32, 48].map(t => boundary + t);
      const seen = new Map<number, boolean[]>();
      const cut: number[] = [];
      for (const width of [...widths.toReversed(), ...widths]) {
        await sizedAsync(width);
        seen.set(width - boundary, [...seen.get(width - boundary) ?? [], isButton()]);
        if (!isButton() && text().scrollWidth > text().clientWidth)
          cut.push(width - boundary);
      }

      expect([...seen].toSorted(([a], [b]) => a - b)).toEqual([...[-48, -20, -8, 0].map(t => [t, [true, true]]), ...[1, 8, 16, 24, 32, 48].map(t => [t, [false, false]])]);
      expect(cut).toEqual([]);
    });

    it("stays open when the window gets wide enough, and has no arrow once it's closed", async () => {
      const boundary = await boundaryAsync();
      await sizedAsync(boundary - 20);
      const toggle = (): HTMLElement => Required.of(text().closest("button"));
      toggle().click();
      await feed.view.settleAsync();
      const opened = toggle().getAttribute("aria-expanded");
      await sizedAsync(boundary + 12);
      const kept = toggle().getAttribute("aria-expanded");
      toggle().click();
      await feed.view.settleAsync();

      expect([opened, kept, isButton()]).toEqual(["true", "true", false]);
    });

    it("keeps its button, with the focus, when it's closed while its words are cut", async () => {
      await sizedAsync(await boundaryAsync() - 20);
      const toggle = Required.of(text().closest("button"));
      toggle.focus();
      toggle.click();
      await feed.view.settleAsync();
      toggle.click();
      await feed.view.settleAsync();

      expect([text().closest("button") === toggle, document.activeElement === toggle, toggle.getAttribute("aria-expanded")]).toEqual([true, true, "false"]);
    });
  });

  it("gives up with the row and the widths it tried when no width cuts the words", async () => {
    const tried: number[] = [];

    await expect(WidthSearch.firstAsync("a thought's own row", 300, width => Promise.resolve(tried.push(width) < 0)))
      .rejects.toThrow('The row "a thought\'s own row" offers no button at any width from 300 px down to 241 px.');
    expect([tried.length, tried.at(-1)]).toEqual([60, 241]);
  });

  describe.each([
    { kind: "a web link", text: "Check [the guide](https://example.com/guide).", shown: "Check the guide.", link: "the guide" },
    { kind: "a web address", text: "Check https://example.com/guide today.", shown: "Check https://example.com/guide today.", link: "https://example.com/guide" },
    { kind: "a file link", text: "Check [the guide](docs/guide.md).", shown: "Check the guide.", link: "the guide" },
    { kind: "a chat link", text: `Check [the chat](${Resources.chatLinkPrefix}c2).`, shown: "Check the chat.", link: "the chat" },
    { kind: "a chat's id", text: `Check ${chatId}.`, shown: `Check ${chatId}.`, link: "Release plan" },
    { kind: "only emphasis", text: "Check **the** _guide_.", shown: "Check the guide.", link: null }
  ])("with a short thought that has $kind", ({ text, shown, link }) => {
    const opens = !Object.isNull(link);
    const opensAsync = async (row: string): Promise<void> => {
      await Wait.until(() => expect(feed.all(row)).toHaveLength(1));
      await feed.view.settleAsync();
      expect(Required.of(feed.all(row)[0]).innerText).toContain(shown);
      expect(feed.all(row).map(t => !Object.isNull(t.closest("button")))).toEqual([opens]);
      if (Object.isNull(link))
        return;
      await feed.clickAsync(row);
      await Wait.until(() => expect(feed.all(":is(.call-thought, .work-message) a").map(t => t.textContent.trim().endsWith(link))).toEqual([true]), MarkdownWait.coldImport);
      await feed.clickAsync(row);
    };

    beforeEach(() => {
      feed.context.answer(MethodName.ChatList, () => [SampleData.conversation, new Chat("c2", "p1", "Second", SampleData.timestamp, SampleData.timestamp),
        new Chat(chatId, "p1", "Release plan", SampleData.timestamp, SampleData.timestamp)].map(t => t.toJson()));
    });

    it.each([true, false])("offers its body on the live line and in its row only when there's a link, with only the last text shown: %s", async isFolded => {
      feed.set(Resources.showLastTextOnlySetting, isFolded).own("Go.", 0).put(1, "m0", [thought(text)], running, 0);
      await feed.openAsync();
      await opensAsync(":is(.step-live-toggle, .step-live-words)");
      await feed.putAsync(1, "m0", [thought(text), done], ended, 0);
      if (isFolded)
        await feed.clickAsync(".activity-toggle");
      await opensAsync(":is(.run-toggle, .run-note)");
    });

    it("offers its body in its own row while the reply runs, with Live step off", async () => {
      feed.set(Resources.showLiveStepSetting, false).own("Go.", 0).put(1, "m0", [thought(text)], running, 0);
      await feed.openAsync();

      await opensAsync(":is(.run-toggle, .run-note)");
    });

    it.each([running, ended])("offers its body in the list of a run only when there's a link, in a reply that is %s", async status => {
      feed.own("Go.", 0).put(1, "m0", [thought(text, 0), step(1, DetailKind.Command, "> ls", { tool: "Bash", toolUseId: "b2", title: "List the files" }), done], status, 0);
      await feed.openAsync();
      await Wait.until(() => expect(feed.all(".run-toggle")).toHaveLength(1));
      await feed.clickAsync(".run-toggle");

      await opensAsync('[data-step="0"] > .call-row');
    });

    it.each([running, ended])("offers its body under a line only when there's a link, in a reply that is %s", async status => {
      feed.own("Go.", 0).reply("Asking Bob.", 1).from("Bob", "It's checked.", 2).put(3, "m2", [thought(text)], status, 3).from("Bob", "Once more.", 4);
      await feed.openAsync();
      await feed.clickAsync(".work-open");

      await opensAsync('.work-row:has([data-entry="m3:steps"])');
    });
  });
});
