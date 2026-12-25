/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";
import { Chat, ChatListParams, ContentClip, CutRange, DetailKind, LinkedFile, LinkedFileReadParams, Message, MessageAuthor, MessageDetail, MessageSender,
  MessageStatus, MethodName, Resources as ProtocolResources } from "@noldova/teamrun.protocol";
import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";
import { userEvent } from "vitest/browser";

import { AskedMessage } from "../../../../src/app/models/asked-message";
import { FolderShowLabel } from "../../../../src/app/models/folder-show-label";
import { KeepShortcut } from "../../../../src/app/models/keep-shortcut";
import { MessageControlState } from "../../../../src/app/models/message-control-state";
import { ChatDetails } from "../../../../src/app/services/chat-details";
import { WakeChat } from "../../../../src/app/models/wake-chat";
import { WakeEnding } from "../../../../src/app/models/wake-ending";
import { WakeReceived } from "../../../../src/app/models/wake-received";
import { WakeReply } from "../../../../src/app/models/wake-reply";
import { WakeTask } from "../../../../src/app/models/wake-task";
import { Resources } from "../../../../src/resources";
import { ChatNameWalk } from "../../../fixtures/chat-name-walk.fixture";
import { CopiedLine } from "../../../fixtures/copied-line.fixture";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OrganizationChats } from "../../../fixtures/organization-chats.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { RightClick } from "../../../fixtures/right-click.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { TaskWakeCase } from "../../../fixtures/task-wake-case.fixture";
import { TeammateFixture } from "../../../fixtures/teammate.fixture";
import { WakeAloneCase } from "../../../fixtures/wake-alone-case.fixture";
import { WakeLinePart } from "../../../fixtures/wake-line-part.fixture";
import { Wait } from "../../../fixtures/wait.fixture";
import { WakeNameCase } from "../../../fixtures/wake-name-case.fixture";

describe("WakeLineComponent", () => {
  const reply = new WakeReply("Alice", MessageStatus.Completed, "Done with the review.");
  const heldInPart = (woke: JsonObject, clips: readonly ContentClip[], cuts: readonly ContentClip[]): Message => {
    const payload = { source: ProtocolResources.wakeReceivedSource, ...woke };
    const detail = new MessageDetail(0, DetailKind.Note, "Woken.", payload, SampleData.timestamp, null, clips, cuts);
    return new Message("m1", "c1", 0, MessageAuthor.Provider, null, MessageStatus.Completed, [detail], SampleData.provenance, SampleData.timestamp, null,
      SampleData.timestamp);
  };
  let part: WakeLinePart;

  beforeEach(() => AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light));

  afterEach(() => {
    AppearanceFixture.reset();
    part.release();
  });

  it("says a message came from a chat, opens that chat, and shows the replies it carries once opened", async () => {
    part = await WakeLinePart.createAsync(new WakeReceived("c1", [reply], null, null));
    await Wait.until(() => expect(part.text(".wake-chat")).toBe("from First"));
    const closed = [part.text(".wake-toggle"), part.text(".wake-chat"), PartReads.one(part.root, ".wake-toggle").getAttribute("aria-expanded"),
      part.root.querySelector(".wake-replies"), PartReads.one(part.root, ".wake-toggle").getAttribute("aria-label")];

    await part.toggleAsync();
    PartReads.one(part.root, ".wake-chat").click();

    expect([closed, PartReads.one(part.root, ".wake-toggle").getAttribute("aria-expanded"), PartReads.one(part.root, ".wake-replies").getAttribute("aria-label"),
      part.texts(".wake-reply-heading"), part.texts(".wake-reply-text"), part.context.openedDocuments.at(-1)?.instance]).toEqual([
      ["Alice", "from First", "false", null, "Message from First"], "true", Resources.wakeRepliesLabel,
      [Resources.formatWakeReplyHeading("Alice", MessageStatus.Completed, "Done with the review.")], ["Done with the review."], "c1"]);
  });

  it.each([["org-bob", "· Operations"], ["org-elsewhere", "· Organization"], ["org-renamed", "from Bob's desk"]])(
    "shows no default title of Bob's own Organization chat %s beside Bob, but %s", async (chatId, label) => {
      part = await WakeLinePart.createPreparedAsync(new WakeReceived(chatId, [new WakeReply("Bob", MessageStatus.Completed, "Done.")], null, null), t => {
        new TeammateFixture(t);
        OrganizationChats.answer(t, [OrganizationChats.renamed]);
      });

      await Wait.until(() => expect(part.text(".wake-chat")).toBe(label));
    });

  it("previews its chat on a click and keeps the tab on a double-click or with Ctrl or Cmd and Enter", async () => {
    part = await WakeLinePart.createAsync(new WakeReceived("c1", [reply], null, null));
    await Wait.until(() => expect(part.text(".wake-chat")).toBe("from First"));
    const name = PartReads.one(part.root, ".wake-chat");

    expect(await new ChatNameWalk(part.context).openAsync(name)).toEqual([ChatNameWalk.previews, ["c1"]]);
    expect(name.getAttribute("aria-keyshortcuts")).toBe(KeepShortcut.current());
  });

  it("lays its label, chat and chevron out on one line, in that order", async () => {
    part = await WakeLinePart.createAsync(new WakeReceived("c1", [reply], null, null));
    await Wait.until(() => expect(part.text(".wake-chat")).toBe("from First"));
    const [label, chat, chevron] = [".wake-toggle", ".wake-chat", ".wake-chevron"].map(t => PartReads.one(part.root, t).getBoundingClientRect());

    expect([(chat?.left ?? 0) >= (label?.right ?? 0), (chevron?.left ?? 0) >= (chat?.right ?? 0), (chat?.top ?? 0) < (label?.bottom ?? 0),
      (chevron?.top ?? 0) < (chat?.bottom ?? 0)]).toEqual([true, true, true, true]);
  });

  it("says why no reply came back from a deleted chat, and that the chat is gone", async () => {
    part = await WakeLinePart.createAsync(new WakeReceived("c-gone", [], ProtocolResources.wakeChatDeletedEnd, null));
    await part.toggleAsync();

    expect([part.text(".wake-toggle"), part.text(".wake-chat-gone"), part.root.querySelector(".wake-chat"), PartReads.one(part.root, ".wake-replies").getAttribute("aria-label"),
      part.texts(".wake-reply-text"), PartReads.one(part.root, ".wake-toggle").getAttribute("aria-label")])
      .toEqual([Resources.wakeNoReplyName, Resources.senderChatGone, null, Resources.wakeNoReplyLabel, [Resources.wakeChatDeletedText], "Message from a deleted chat"]);
  });

  it("folds the replies a restart cut in several chats into one line that lists each chat once opened, with the chats it still knows openable", async () => {
    part = await WakeLinePart.createAsync(new WakeReceived(null, [], ProtocolResources.wakeLostEnd, null, [
      new WakeChat("c1", 2, ProtocolResources.wakeLostEnd), new WakeChat("c-later", 1, ProtocolResources.wakeLostEnd),
      new WakeChat("c-gone", 1, ProtocolResources.wakeChatDeletedEnd)]));
    const closed = [part.text(".wake-toggle"), part.root.querySelector(".wake-chat"), PartReads.one(part.root, ".wake-toggle").getAttribute("aria-label"),
      part.root.querySelector(".wake-chats")];

    await part.toggleAsync();
    const items = [...part.root.querySelectorAll(".wake-chats-item")].map(t => [...t.children].map(u => (u.textContent ?? String.empty).trim()).join(" "));
    PartReads.one(part.root, ".wake-chats .wake-chat").click();

    expect([closed, PartReads.one(part.root, ".wake-replies").getAttribute("aria-label"), part.texts(".wake-reply-text"), items,
      part.context.openedDocuments.at(-1)?.instance]).toEqual([
      [Resources.formatNoReplyChats(3), null, null, null], Resources.wakeNoReplyLabel, [],
      [`First ${Resources.formatWakeChatNote(2, false)}`, `${Resources.wakeChatGone} ${Resources.formatWakeChatNote(1, false)}`,
        `${Resources.wakeChatGone} ${Resources.formatWakeChatNote(1, true)}`], "c1"]);
  });

  it("previews a listed chat on a click and keeps its tab on a double-click or with Ctrl or Cmd and Enter", async () => {
    part = await WakeLinePart.createAsync(new WakeReceived(null, [], ProtocolResources.wakeLostEnd, null, [
      new WakeChat("c1", 2, ProtocolResources.wakeLostEnd), new WakeChat("c-gone", 1, ProtocolResources.wakeLostEnd)]));
    await part.toggleAsync();
    const chat = PartReads.one(part.root, ".wake-chats .wake-chat");
    const previews = (): readonly unknown[] => part.context.openedDocuments.map(t => t.options?.preview);

    await userEvent.click(chat);
    const clicked = previews();
    document.body.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 2 }));
    const doubled = previews();
    chat.focus();
    await userEvent.keyboard("{Control>}{Enter}{/Control}");
    await userEvent.keyboard("{Meta>}{Enter}{/Meta}");

    expect([clicked, doubled, previews(), [...new Set(part.context.openedDocuments.map(t => t.instance))]])
      .toEqual([[true], [true, false], [true, false, false, false], ["c1"]]);
  });

  it("names the one chat a restart cut several replies from on today's line and says how many it cut", async () => {
    part = await WakeLinePart.createAsync(new WakeReceived("c1", [], ProtocolResources.wakeLostEnd, null, [], 2));
    await Wait.until(() => expect(part.text(".wake-chat")).toBe("from First"));
    await part.toggleAsync();

    expect([part.text(".wake-toggle"), part.texts(".wake-reply-text"), part.root.querySelector(".wake-chats")])
      .toEqual([Resources.wakeNoReplyName, ["TeamRun restarted before its 2 replies."], null]);
  });

  it("says how many replies a restart cut in each chat it folds, and that a deleted one was deleted", () => {
    expect([Resources.formatNoReplyChats(9), Resources.formatWakeChatNote(1, false), Resources.formatWakeChatNote(3, false),
      Resources.formatWakeChatNote(2, true)]).toEqual(["No reply from 9 chats", "TeamRun restarted before it replied.",
      "TeamRun restarted before its 3 replies.", "It was deleted before it replied."]);
  });

  it.each([
    new WakeNameCase("the teammates whose replies it carries, each once", [reply, new WakeReply("Bob", MessageStatus.Completed, "Checked."), reply], "carol",
      "Alice, Bob"),
    new WakeNameCase("its message's sender when it carries no reply", [], "carol", "Carol"),
    new WakeNameCase("a teammate when its message has no sender either", [], null, Resources.wakeTeammateName)
  ])("names a chat's wake by $kind, in a sent message's header", async ({ replies, sender, name }) => {
    const message = new Message("m1", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed, [], null, SampleData.timestamp, null, SampleData.timestamp, [], null, null, [],
      Object.isNull(sender) ? null : new MessageSender("c1", sender, "Carol"));
    part = await WakeLinePart.createAsync(new WakeReceived("c1", [...replies], null, null), message);
    await Wait.until(() => expect(part.text(".wake-chat")).toBe("from First"));

    expect([part.text(".wake-toggle, .wake-label"), part.root.querySelector(".wake-line-sender") !== null]).toEqual([name, true]);
  });

  it("draws a chat's wake names muted at the line's weight, not bold, one space-1 before its chat link, as the approved design does", async () => {
    const message = new Message("m1", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed, [], null, SampleData.timestamp, null, SampleData.timestamp, [], null, null, [],
      new MessageSender("c1", "carol", "Carol"));
    part = await WakeLinePart.createAsync(new WakeReceived("c1", [reply], null, null), message);
    await Wait.until(() => expect(part.text(".wake-chat")).toBe("from First"));
    const line = PartReads.one(part.root, ".wake-line-sender");
    const toggle = PartReads.one(part.root, ".wake-toggle");
    const chat = PartReads.one(part.root, ".wake-chat");
    const probe = line.appendChild(document.createElement("span"));
    probe.style.color = "var(--nol-text-muted)";
    const park = await AppearanceFixture.parkPointerAsync();

    try {
      expect([getComputedStyle(toggle).color, getComputedStyle(toggle).fontWeight, getComputedStyle(toggle).textDecorationLine])
        .toEqual([getComputedStyle(probe).color, getComputedStyle(line).fontWeight, "none"]);
      AppearanceFixture.expectPixels(chat.getBoundingClientRect().left - toggle.getBoundingClientRect().right, AppearanceFixture.measureLook("space-1"));
    }
    finally {
      probe.remove();
      park.remove();
    }
  });

  it("names a task's wake by its task alone, outside a sent message's header", async () => {
    part = await WakeLinePart.createAsync(new WakeReceived(null, [], null, new WakeTask(ProtocolResources.wakeCommandTask, "npm test", "exit 0", "All passed")));

    expect([PartReads.one(part.root, ".wake-toggle").getAttribute("aria-label"), part.root.querySelector(".wake-line-sender")]).toEqual([null, null]);
  });

  it.each([
    new TaskWakeCase("background command", new WakeTask(ProtocolResources.wakeCommandTask, "npm test", "exit 0", "All passed")),
    new TaskWakeCase("sub-agent", new WakeTask(ProtocolResources.wakeSubAgentTask, "Explore", null, "Found three files."))
  ])("keeps a $kind's end folded with Messages from other chats set to Open, since it comes from no other chat", async ({ task }) => {
    part = await WakeLinePart.createAsync(new WakeReceived(null, [], null, task));
    ChatDetails.register(part.context);
    try {
      part.context.changeSetting(Resources.otherChatMessagesSetting, "Open");

      part = await part.createdAgainAsync();

      expect([PartReads.one(part.root, ".wake-toggle").getAttribute("aria-expanded"), part.root.querySelector(".wake-replies")]).toEqual(["false", null]);
    }
    finally {
      ChatDetails.release(part.context);
    }
  });

  it("names a lost command by its task and says it was stopped", async () => {
    part = await WakeLinePart.createAsync(new WakeReceived(null, [], ProtocolResources.wakeLostEnd, new WakeTask(ProtocolResources.wakeCommandTask, "npm test", null, null)));
    await part.toggleAsync();

    expect([part.text(".wake-toggle"), PartReads.one(part.root, ".wake-replies").getAttribute("aria-label"), part.texts(".wake-reply-text")]).toEqual([
      Resources.formatTaskWakeLabel(ProtocolResources.wakeCommandTask, "npm test", null), Resources.wakeTaskLostLabel, [Resources.wakeCommandLostText]]);
  });

  it("shows a reminder that started no reply with its time, the reason and its own words", async () => {
    const due = new Date(SampleData.userMessage.createdAt).setHours(13, 3);
    const reminder = new WakeTask(ProtocolResources.wakeReminderTask, new Date(due).toISOString(), "its provider is turned off", "Check the **runs**.");
    part = await WakeLinePart.createAsync(new WakeReceived(null, [], ProtocolResources.wakeNotStartedEnd, reminder));
    await part.toggleAsync();
    await Wait.until(() => expect(part.texts(".wake-reply-text")).toEqual(["Check the runs."]), MarkdownWait.coldImport);

    expect([part.text(".wake-toggle"), PartReads.one(part.root, ".wake-replies").getAttribute("aria-label")]).toEqual([
      "Reminder for 1:03 PM · Not started: its provider is turned off", Resources.wakeReminderLabel]);
  });

  it("says whom a teammate's message didn't reach in a line with nothing to open", async () => {
    part = await WakeLinePart.createAsync(new WakeReceived(null, [], null, new WakeTask(ProtocolResources.wakeUnreachedTask, "Alice", null, null, "Bob")));

    expect([part.text(".wake-label"), part.root.querySelector(".wake-toggle")]).toEqual(["Told Bob that its message didn't reach Alice", null]);
  });

  it("shows a finished command's last lines in its own look", async () => {
    part = await WakeLinePart.createAsync(new WakeReceived(null, [], null, new WakeTask(ProtocolResources.wakeCommandTask, "npm test", "exit 0", "All passed")));
    await part.toggleAsync();

    expect([PartReads.one(part.root, ".wake-replies").getAttribute("aria-label"), part.texts(".wake-command .nol-tool-call-output").map(t => t.trim())])
      .toEqual([Resources.wakeCommandOutputLabel, ["All passed"]]);
  });

  it("counts the tasks one wake brings and the failed ones, and opens to a closed row for each that opens what it left, kept when the row is drawn again", async () => {
    const tasks = [new WakeTask(ProtocolResources.wakeCommandTask, "npm test", "exited with code 0", "All passed"),
      new WakeTask(ProtocolResources.wakeSubAgentTask, "Explore", "ended as completed", "Found three files."),
      new WakeTask(ProtocolResources.wakeCommandTask, "npm run build", "exited with code 1", null)];
    const labels = tasks.map(t => Resources.formatTaskWakeLabel(t.kind, t.name, t.ending));
    part = await WakeLinePart.createAsync(new WakeReceived(null, [], null, null, [], 1, tasks), SampleData.userMessage, false, new MessageControlState());
    const rows = (): readonly (string | null)[] => [...part.root.querySelectorAll(".wake-task-row")].map(t => t.getAttribute("aria-expanded"));
    const closed = [part.text(".wake-toggle"), part.root.querySelector(".wake-replies")];
    await part.toggleAsync();
    const opened = [PartReads.one(part.root, ".wake-replies").getAttribute("aria-label"), part.texts(".wake-task-text"), rows(), part.texts(".wake-task-body").length];
    PartReads.one(part.root, ".wake-task:nth-child(1) .wake-task-row").click();
    PartReads.one(part.root, ".wake-task:nth-child(2) .wake-task-row").click();
    await Wait.until(() => expect(part.texts(".wake-reply-text")).toEqual(["Found three files."]), MarkdownWait.coldImport);
    const both = [rows(), part.texts(".wake-command .nol-tool-call-output").map(t => t.trim()),
      [...part.root.querySelectorAll(".wake-task-body")].map(t => t.getAttribute("aria-label"))];
    PartReads.one(part.root, ".wake-task:nth-child(2) .wake-task-row").click();
    await Wait.until(() => expect(rows()).toEqual(["true", "false", null]));
    part = await part.createdAgainAsync();

    expect(closed).toEqual(["2 tasks finished · 1 sub-agent · 1 failed", null]);
    expect(opened).toEqual([Resources.wakeTasksLabel, labels, ["false", "false", null], 0]);
    expect(both).toEqual([["true", "true", null], ["All passed"], labels.slice(0, 2)]);
    expect(rows()).toEqual(["true", "false", null]);
  });

  it("shows a plain label with nothing to open for an old task's wake, and the notes its message carries", async () => {
    const noted = new Message("m1", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Text, "hello", null, SampleData.timestamp), new MessageDetail(1, DetailKind.Note, "Sent by the schedule.", null, SampleData.timestamp)],
      null, SampleData.timestamp, null, SampleData.timestamp);
    part = await WakeLinePart.createAsync(new WakeReceived(null, [], null, null), noted, true);
    await Wait.until(() => expect(part.texts(".wake-note")).toEqual(["Sent by the schedule."]));

    expect([part.text(".wake-label"), part.root.querySelectorAll(".wake-toggle, .wake-chevron, .wake-chat, .wake-chat-gone").length,
      part.root.classList.contains("nol-teamrun-wake-line-alone")]).toEqual([Resources.wakeOldTaskLabel, 0, true]);
  });

  it("says a chat's wake was lost with no reply to bring when it carries no task", async () => {
    part = await WakeLinePart.createAsync(new WakeReceived("c1", [], ProtocolResources.wakeLostEnd, null));
    await part.toggleAsync();

    expect([part.text(".wake-toggle"), PartReads.one(part.root, ".wake-replies").getAttribute("aria-label"), part.texts(".wake-reply-text")])
      .toEqual([Resources.wakeNoReplyName, Resources.wakeNoReplyLabel, [Resources.wakeLostText]]);
  });

  it("says a lost sub-agent's task was lost, in the task's words rather than a command's", async () => {
    part = await WakeLinePart.createAsync(new WakeReceived(null, [], ProtocolResources.wakeLostEnd, new WakeTask(ProtocolResources.wakeSubAgentTask, "Explore", null, null)));
    await part.toggleAsync();

    expect([part.text(".wake-toggle"), PartReads.one(part.root, ".wake-replies").getAttribute("aria-label"), part.texts(".wake-reply-text")]).toEqual([
      Resources.formatTaskWakeLabel(ProtocolResources.wakeSubAgentTask, "Explore", null), Resources.wakeTaskLostLabel, [Resources.wakeTaskLostText]]);
  });

  it("names a finished sub-agent's text as its result and renders its Markdown, not in a command's look", async () => {
    part = await WakeLinePart.createAsync(new WakeReceived(null, [], null, new WakeTask(ProtocolResources.wakeSubAgentTask, "Explore", null, "Found **three** files.")));
    await part.toggleAsync();
    await Wait.until(() => expect(part.root.querySelector(".wake-replies strong")).not.toBeNull(), MarkdownWait.coldImport);

    expect([PartReads.one(part.root, ".wake-replies").getAttribute("aria-label"), part.texts(".wake-reply-text"), part.texts(".wake-replies strong"),
      part.texts(".wake-command .nol-tool-call-output").map(t => t.trim())])
        .toEqual([Resources.wakeSubAgentResultLabel, ["Found three files."], ["three"], []]);
  });

  for (const mode of [ThemeMode.Light, ThemeMode.Dark]) {
    it(`turns its chat's name to the link colour on hover with no underline, as a send line's place does (${mode})`, async () => {
      AppearanceFixture.apply(DefaultTheme.theme, mode);
      part = await WakeLinePart.createAsync(new WakeReceived("c1", [reply], null, null));
      await Wait.until(() => expect(part.text(".wake-chat")).toBe("from First"));
      const chat = PartReads.one(part.root, ".wake-chat");
      const probe = part.root.appendChild(document.createElement("span"));
      probe.style.color = "var(--nol-link)";
      const expected = getComputedStyle(probe).color;
      probe.remove();
      const resting = getComputedStyle(chat).color;

      await userEvent.hover(chat);
      const hovered = [getComputedStyle(chat).textDecorationLine, getComputedStyle(chat).color];
      await userEvent.unhover(chat);

      expect([hovered, resting === hovered[1]]).toEqual([["none", expected], false]);
    });

    it(`renders a teammate's reply as Markdown, as a reply is, starting on its heading's edge, and opens its links through the window (${mode})`, async () => {
      AppearanceFixture.apply(DefaultTheme.theme, mode);
      const text = "### 1. Contradictions\n\n**PROPOSED** a fix\n\n- one\n- two\n\nRun `npm test`, see [the docs](https://example.com/docs).";
      part = await WakeLinePart.createAsync(new WakeReceived("c1", [new WakeReply("Alice", MessageStatus.Completed, text)], null, null));
      await part.toggleAsync();
      await Wait.until(() => expect(part.root.querySelector(".wake-replies a")).not.toBeNull(), MarkdownWait.coldImport);
      const view = PartReads.one(part.root, ".wake-replies nol-markdown-view");
      const heading = PartReads.one(part.root, ".wake-reply-heading").getBoundingClientRect();
      const region = PartReads.one(part.root, ".wake-replies").getBoundingClientRect();
      const box = view.getBoundingClientRect();
      const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
      const gap = PartReads.one(view, "p:has(strong)").getBoundingClientRect().top - PartReads.one(view, "[role=heading]").getBoundingClientRect().bottom;
      PartReads.one(view, "a").click();

      expect(gap).toBeGreaterThanOrEqual(AppearanceFixture.measureLook("space-2") - 0.5);

      expect([part.texts(".wake-replies [role=heading][aria-level='3']"), part.texts(".wake-replies strong"), part.texts(".wake-replies li"), part.texts(".wake-replies code"),
        view.textContent?.includes("###"), view.textContent?.includes("**"), (box.left - heading.left) / rem, box.right <= region.right, box.height > 0,
        part.context.links]).toEqual([["1. Contradictions"], ["PROPOSED"], ["one", "two"], ["npm test"], false, false, 0, true, true,
        ["https://example.com/docs"]]);
    });
  }

  for (const mode of [ThemeMode.Light, ThemeMode.Dark])
    it(`puts a paragraph's gap above each reply's heading, under the wake's line and under the reply before it (${mode})`, async () => {
      AppearanceFixture.apply(DefaultTheme.theme, mode);
      part = await WakeLinePart.createAsync(new WakeReceived("c1", [reply, new WakeReply("Bob", MessageStatus.Completed, "Tests pass.")], null, null));
      await part.toggleAsync();
      await Wait.until(() => expect(part.texts(".wake-reply-text")).toEqual(["Done with the review.", "Tests pass."]), MarkdownWait.coldImport);
      const [first, second] = [...part.root.querySelectorAll(".wake-reply-heading")].map(t => t.getBoundingClientRect());
      const text = PartReads.one(part.root, ".wake-reply-text").getBoundingClientRect();
      const line = PartReads.one(part.root, ".wake-line").getBoundingClientRect();

      AppearanceFixture.expectPixels((first?.top ?? Number.NaN) - line.bottom, AppearanceFixture.measureLook("space-2"));
      AppearanceFixture.expectPixels((second?.top ?? Number.NaN) - text.bottom, AppearanceFixture.measureLook("space-2"));
    });

  it("opens a file link in a teammate's reply from the chat's folder, as a reply's", async () => {
    part = await WakeLinePart.createAsync(new WakeReceived("c1", [new WakeReply("Alice", MessageStatus.Completed, "Read [the notes](src/notes.md) first.")], null, null));
    await part.toggleAsync();
    await Wait.until(() => expect(part.root.querySelector(".wake-replies a.nol-markdown-file-link")).not.toBeNull(), MarkdownWait.coldImport);

    PartReads.one(part.root, ".wake-replies a.nol-markdown-file-link").click();

    await Wait.until(() => expect([part.context.openedFiles, part.context.links]).toEqual([["D:\\repo\\src/notes.md"], []]));
  });

  it("opens a file link in a finished sub-agent's result from its own chat's folder", async () => {
    part = await WakeLinePart.createAsync(new WakeReceived(null, [], null, new WakeTask(ProtocolResources.wakeSubAgentTask, "Explore", null,
      "Found [the notes](src/notes.md).")));
    await part.toggleAsync();
    await Wait.until(() => expect(part.root.querySelector(".wake-replies a.nol-markdown-file-link")).not.toBeNull(), MarkdownWait.coldImport);

    PartReads.one(part.root, ".wake-replies a.nol-markdown-file-link").click();

    await Wait.until(() => expect([part.context.openedFiles, part.context.links]).toEqual([["D:\\repo\\src/notes.md"], []]));
  });

  it("shows a sub-agent's result with its file links as file links, with no chip, in a chat it knows no folder for", async () => {
    const message = new Message("m1", "c-none", 0, MessageAuthor.User, null, MessageStatus.Completed, [], null, SampleData.timestamp, null,
      SampleData.timestamp, [], null, null, []);
    part = await WakeLinePart.createAsync(new WakeReceived(null, [], null, new WakeTask(ProtocolResources.wakeSubAgentTask, "Explore", null,
      "Found [the notes](src/notes.md).")), message);
    await part.toggleAsync();
    await Wait.until(() => expect(part.root.querySelector(".wake-replies a.nol-markdown-file-link")).not.toBeNull(), MarkdownWait.coldImport);

    expect([part.texts(".wake-replies a.nol-markdown-file-link"), part.root.querySelector(".wake-replies .nol-link-reference-chip")])
      .toEqual([["descriptionthe notes"], null]);
  });

  it("opens a menu of Open and the system's folder item on a right-click on a file's chip in a teammate's reply", async () => {
    part = await WakeLinePart.createPreparedAsync(new WakeReceived("c1", [new WakeReply("Alice", MessageStatus.Completed,
      "Read [the architecture](documents/ARCHITECTURE.md) first.")], null, null),
      t => t.answer(MethodName.LinkedFileRead, u => new LinkedFile("ARCHITECTURE.md", "repo/documents", "# Architecture", SampleData.timestamp,
        LinkedFileReadParams.fromJson(u).path).toJson()));
    await part.toggleAsync();
    await Wait.until(() => expect(part.root.querySelector(".wake-replies a.nol-link-reference-chip")).not.toBeNull(), MarkdownWait.coldImport);

    RightClick.on(PartReads.one(part.root, ".wake-replies a.nol-link-reference-chip"));
    await Wait.until(() => expect(RightClick.menuRows()).toEqual([Resources.fileMenuOpenLabel, FolderShowLabel.of(navigator.platform)]));
    Required.of(document.querySelector<HTMLElement>(".nol-teamrun-file-menu-show")).click();
    await Wait.until(() => expect(RightClick.menuRows()).toEqual([]));
    RightClick.on(PartReads.one(part.root, ".wake-replies a.nol-link-reference-chip"));
    await Wait.until(() => expect(RightClick.menuRows()).toEqual([Resources.fileMenuOpenLabel, FolderShowLabel.of(navigator.platform)]));
    Required.of(document.querySelector<HTMLElement>(".nol-teamrun-file-menu-open")).click();

    await Wait.until(() => expect([part.context.shownInFolder, part.context.openedFiles]).toEqual([["D:\\repo\\documents/ARCHITECTURE.md"],
      ["D:\\repo\\documents/ARCHITECTURE.md"]]));
  });

  it("previews, opens and shows a reply's file in the folder of the chat it came from, not the receiving chat's", async () => {
    const elsewhere = new Chat("c9", SampleData.otherProject.id, "Elsewhere", SampleData.timestamp, SampleData.timestamp);
    part = await WakeLinePart.createPreparedAsync(new WakeReceived("c9", [new WakeReply("Alice", MessageStatus.Completed, "Read [the readme](README.md).")], null, null),
      t => t.answer(MethodName.ProjectList, () => [SampleData.listed(SampleData.project), SampleData.listed(SampleData.otherProject)])
        .answer(MethodName.ChatList, u => ChatListParams.fromJson(u).projectId === SampleData.otherProject.id ? [elsewhere.toJson()] : [SampleData.conversation.toJson()])
        .answer(MethodName.LinkedFileRead, u => new LinkedFile("README.md", String.empty, "# Other", SampleData.timestamp,
          LinkedFileReadParams.fromJson(u).path).toJson()));
    await Wait.until(() => expect(part.text(".wake-chat")).toBe("from Elsewhere"));
    await part.toggleAsync();
    await Wait.until(() => expect(part.root.querySelector(".wake-replies a.nol-link-reference-chip")).not.toBeNull(), MarkdownWait.coldImport);
    const asked = part.context.parametersOf(MethodName.LinkedFileRead);
    expect(PartReads.one(part.root, ".wake-reply-markdown").getAttribute(Resources.sourceChatAttribute)).toBe("c9");

    for (const item of [".nol-teamrun-file-menu-show", ".nol-teamrun-file-menu-open"]) {
      RightClick.on(PartReads.one(part.root, ".wake-replies a.nol-link-reference-chip"));
      await Wait.until(() => expect(RightClick.menuRows()).toEqual([Resources.fileMenuOpenLabel, FolderShowLabel.of(navigator.platform)]));
      Required.of(document.querySelector<HTMLElement>(item)).click();
      await Wait.until(() => expect(RightClick.menuRows()).toEqual([]));
    }

    await Wait.until(() => expect([asked, part.context.shownInFolder, part.context.openedFiles]).toEqual([{ chatId: "c9", path: "D:\\other\\README.md" },
      ["D:\\other\\README.md"], ["D:\\other\\README.md"]]));
  });

  it("marks the teammates a reply names as mentions, an unavailable one as unavailable", async () => {
    part = await WakeLinePart.createWithTeammatesAsync(new WakeReceived("c1", [new WakeReply("Alice", MessageStatus.Completed, "Ask @Bob, then @Offline.")], null, null));
    await Wait.until(() => expect(part.store.teammates()).toHaveLength(3));
    await part.toggleAsync();

    await Wait.until(() => expect(part.root.querySelector(".wake-replies .nol-markdown-mention")).not.toBeNull(), MarkdownWait.coldImport);

    expect([...part.root.querySelectorAll(".wake-replies .nol-markdown-mention")].map(t => [t.textContent?.trim(), t.classList.contains("nol-markdown-mention-unavailable")]))
      .toEqual([["@Bob", false], ["@Offline", true]]);
  });

  it("links a bare chat id in a reply by the chat's title, leaves an unknown one as written, and opens that chat from it", async () => {
    const release = new Chat("0192e4f0-7c1a-7b2e-9d3f-5a6b7c8d9e0f", null, "Release plan", SampleData.timestamp, SampleData.timestamp);
    part = await WakeLinePart.createPreparedAsync(new WakeReceived("c1", [new WakeReply("Alice", MessageStatus.Completed, "Moved it to chat 0192e4f0-7c1a-7b2e-9d3f-5a6b7c8d9e0f, not 0192e4f0-7c1a-7b2e-9d3f-000000000000.")], null, null),
      t => void t.answer(MethodName.ChatList, u => Object.isNull(ChatListParams.fromJson(u).projectId) ? [release.toJson()] : [SampleData.conversation.toJson()]));
    await part.toggleAsync();
    await Wait.until(() => expect(part.root.querySelector(".wake-replies a.nol-markdown-link")).not.toBeNull(), MarkdownWait.coldImport);
    const opened = part.context.openedDocuments.length;

    PartReads.one(part.root, ".wake-replies a.nol-markdown-link").click();

    await Wait.until(() => expect(part.context.openedDocuments.length).toBe(opened + 1));
    expect([PartReads.text(part.root, ".wake-replies .wake-reply-markdown"), part.context.links])
      .toEqual(["Moved it to chat Release plan, not 0192e4f0-7c1a-7b2e-9d3f-000000000000.", []]);
  });

  it("opens and closes on the state its row hands it, and leaves the store's remembered state alone", async () => {
    const state = new MessageControlState();
    state.wakeChoice.set(true);
    part = await WakeLinePart.createAsync(new WakeReceived("c1", [reply], null, null), SampleData.userMessage, false, state);
    const opened = [PartReads.one(part.root, ".wake-toggle").getAttribute("aria-expanded"), part.texts(".wake-reply-text")];
    await part.holdHistoryAsync();

    await part.toggleAsync();

    expect([opened, state.wakeChoice(), part.store.messageControlsOf("c1", SampleData.userMessage.id)])
      .toEqual([["true", ["Done with the review."]], false, null]);
  });

  it("keeps an opened line open when it is created again for the same message", async () => {
    part = await WakeLinePart.createAsync(new WakeReceived("c1", [reply], null, null));
    await part.holdHistoryAsync();
    await part.toggleAsync();

    part = await part.createdAgainAsync();

    expect([PartReads.one(part.root, ".wake-toggle").getAttribute("aria-expanded"), part.texts(".wake-reply-text"),
      part.store.messageControlsOf("c1", SampleData.userMessage.id)?.wakeChoice()]).toEqual(["true", ["Done with the review."], true]);
  });

  it("keeps a line open that is created again before the click that opened it is drawn", async () => {
    part = await WakeLinePart.createAsync(new WakeReceived("c1", [reply], null, null));
    await part.holdHistoryAsync();
    PartReads.one(part.root, ".wake-toggle").click();

    part = await part.createdAgainAsync();

    expect([PartReads.one(part.root, ".wake-toggle").getAttribute("aria-expanded"), part.texts(".wake-reply-text")]).toEqual(["true", ["Done with the review."]]);
  });

  it("opens with Messages from other chats set to Open, follows the setting, and keeps a choice made by hand while its chat is open", async () => {
    part = await WakeLinePart.createAsync(new WakeReceived("c1", [reply], null, null));
    ChatDetails.register(part.context);
    try {
      await part.holdHistoryAsync();
      const folded = PartReads.one(part.root, ".wake-toggle").getAttribute("aria-expanded");
      part.context.changeSetting(Resources.otherChatMessagesSetting, "Open");
      await Wait.until(() => expect(part.texts(".wake-reply-text")).toEqual(["Done with the review."]));
      await part.toggleAsync();
      part.context.changeSetting(Resources.otherChatMessagesSetting, "Folded");
      part.context.changeSetting(Resources.otherChatMessagesSetting, "Open");

      part = await part.createdAgainAsync();

      expect([folded, PartReads.one(part.root, ".wake-toggle").getAttribute("aria-expanded"), part.root.querySelector(".wake-replies")])
        .toEqual(["false", "false", null]);
    }
    finally {
      ChatDetails.release(part.context);
    }
  });

  it("opens from its chevron too, turning the chevron from collapsed to expanded", async () => {
    part = await WakeLinePart.createAsync(new WakeReceived("c1", [reply], null, null));
    const collapsed = part.text(".wake-chevron");

    PartReads.one(part.root, ".wake-chevron").click();
    await Wait.until(() => expect(part.root.querySelector(".wake-replies")).not.toBeNull());

    expect([collapsed, part.text(".wake-chevron"), PartReads.one(part.root, ".wake-toggle").getAttribute("aria-expanded")])
      .toEqual([Resources.collapsedIcon, Resources.expandedIcon, "true"]);
  });

  it("shows only the heading of a reply that carries no text", async () => {
    part = await WakeLinePart.createAsync(new WakeReceived("c1", [new WakeReply("Bob", MessageStatus.Failed, null)], null, null));
    await part.toggleAsync();

    expect([part.texts(".wake-reply-heading"), part.texts(".wake-reply-text")])
      .toEqual([[Resources.formatWakeReplyHeading("Bob", MessageStatus.Failed, null)], []]);
  });

  it("says in the heading why a reply didn't finish", async () => {
    part = await WakeLinePart.createAsync(new WakeReceived("c1", [new WakeReply("Bob", MessageStatus.Cancelled, null, new WakeEnding(null, "s1", null, [new AskedMessage("Fix it", true)]))], null, null));
    await part.toggleAsync();

    await Wait.until(() => expect(part.texts(".wake-reply-text li")).toEqual(["Fix it (not read)"]), MarkdownWait.coldImport);
    expect(part.texts(".wake-reply-heading")).toEqual(["Bob · Stopped by you"]);
  });

  it.each([
    new WakeAloneCase("its sender and the chat", "c1", null, ["From Alice", "in First"]),
    new WakeAloneCase("its sender when the chat is deleted", "c-gone", null, ["From Alice", "in a deleted chat"]),
    new WakeAloneCase("no sender when no reply came", "c1", ProtocolResources.wakeLostEnd, ["No reply", "from First"])
  ])("names $kind as the other lines of a chat do when it stands alone", async ({ chatId, end, words }) => {
    part = await WakeLinePart.createAsync(new WakeReceived(chatId, Object.isNull(end) ? [reply] : [], end, null), SampleData.userMessage, true);

    await Wait.until(() => expect([part.text(".wake-toggle"), part.text(".wake-chat, .wake-chat-gone")]).toEqual(words));
  });

  it("shows no notes under a teammate's message, only under a person's", async () => {
    const noted = new Message("m2", "c1", 1, MessageAuthor.Provider, "m1", MessageStatus.Completed,
      [new MessageDetail(0, DetailKind.Note, "Sent by the schedule.", null, SampleData.timestamp)], SampleData.provenance, SampleData.timestamp, SampleData.timestamp,
      SampleData.timestamp);
    part = await WakeLinePart.createAsync(new WakeReceived("c1", [reply], null, null), noted);

    expect([part.text(".wake-toggle"), part.texts(".wake-note")]).toEqual(["Alice", []]);
  });

  describe.each([true, false])("standing alone: %s", alone => {
    it.each([
      ["the chats a restart cut", new WakeReceived(null, [], ProtocolResources.wakeLostEnd, null, [new WakeChat("c1", 2, ProtocolResources.wakeLostEnd),
        new WakeChat("c-gone", 1, ProtocolResources.wakeChatDeletedEnd)])],
      ["a chat that is gone", new WakeReceived("c-gone", [], ProtocolResources.wakeChatDeletedEnd, null)],
      ["replies, one with no text", new WakeReceived("c1", [reply, new WakeReply("Bob", MessageStatus.Failed, null)], null, null)],
      ["a sub-agent's result", new WakeReceived(null, [], null, new WakeTask(ProtocolResources.wakeSubAgentTask, "Explore", "ended as completed", "Found **three** files."))],
      ["a command with no output", new WakeReceived(null, [], null, new WakeTask(ProtocolResources.wakeCommandTask, "npm test", "exit 0", null))]
    ])("copies %s as it is drawn, closed and open", async (_name, received) => {
      part = await WakeLinePart.createAsync(received, SampleData.userMessage, alone);
      const closed = [CopiedLine.copied(part.fixture), CopiedLine.drawn(part.fixture)];
      if (!Object.isNull(part.root.querySelector(".wake-toggle")))
        await part.toggleAsync();

      expect(closed[0]).toEqual(closed[1]);
      await Wait.until(() => expect(CopiedLine.copied(part.fixture)).toEqual(CopiedLine.drawn(part.fixture)), MarkdownWait.coldImport);
    });
  });

  const failedAsync = async (message: Message, received: WakeReceived): Promise<number> => {
    const first = new DeferredResponse();
    part = await WakeLinePart.createAsync(received, message);
    part.context.answer(MethodName.MessageContentRead, () => first.promise);
    const asked = part.context.count(MethodName.MessageContentRead);
    await part.toggleAsync();
    await Wait.until(() => expect(part.texts(".clipped-note")).toContain(Resources.loadingRestLabel));
    first.reject(new Error("Gone."));
    await Wait.until(() => expect(part.texts(".clipped-retry")).toContain(Resources.retryLabel));
    return asked;
  };
  const notes = (): readonly string[] => part.texts(".clipped-note .nol-teamrun-note-line-text");
  const threeReplies = ["Done.", "Checked twice.", "Whole."].map((text, index) => ({ name: `Agent ${index}`, status: MessageStatus.Completed, text }));
  const threeReceived = new WakeReceived("c1", threeReplies.map(t => new WakeReply(t.name, t.status, t.text)), null, null);

  it("says that it loads the rest of its replies, and how much of each cut one it shows, with Retry, once that failed", async () => {
    const message = heldInPart({ wakeChatId: "c1", wakeReplies: threeReplies },
      [9_000, 8_000].map((length, index) => new ContentClip(ContentClip.pathOf(["payload", "wakeReplies", index, "text"]), length)), []);
    const asked = await failedAsync(message, threeReceived);

    expect(asked).toBe(0);
    expect(notes()).toEqual([Resources.formatOutputShown(5, 9_000), Resources.formatOutputShown(14, 8_000)]);
    await Wait.until(() => expect([...part.root.querySelectorAll(".clipped-note")].map(t => t.previousElementSibling?.textContent.trim()))
      .toEqual(["Done.", "Checked twice."]), MarkdownWait.coldImport);
    expect(CopiedLine.isCut(part.fixture)).toBe(true);
  });

  it("says that not all is shown when another part of its replies than their texts is cut", async () => {
    await failedAsync(heldInPart({ wakeChatId: "c1", wakeReplies: threeReplies },
      [new ContentClip(ContentClip.pathOf(["payload", "wakeReplies", 0, "name"]), 9_000)], []), threeReceived);

    expect([notes(), CopiedLine.isCut(part.fixture)]).toEqual([[Resources.clippedWakeNote], true]);
  });

  it("gives no copy while the list of tasks it opened to is held only in part, and says so with Retry once loading it failed", async () => {
    const message = heldInPart({ wakeTasks: [{ kind: ProtocolResources.wakeSubAgentTask, name: "Explore", text: "Found it." }] }, [],
      [new ContentClip(ContentClip.pathOf(["payload", "wakeTasks"]), 90)]);
    const task = new WakeTask(ProtocolResources.wakeSubAgentTask, "Explore", null, "Found it.");
    part = await WakeLinePart.createAsync(new WakeReceived(null, [], null, task), message);
    const closed = CopiedLine.isCut(part.fixture);
    part.context.fail(MethodName.MessageCutRead, "The runtime is busy.");
    await part.toggleAsync();
    await Wait.until(() => expect(part.texts(".clipped-retry")).toEqual([Resources.retryLabel]));
    const failed = [notes(), CopiedLine.isCut(part.fixture)];
    part.context.answer(MethodName.MessageCutRead, () => new CutRange([], 1, true).toJson());
    PartReads.one(part.root, ".clipped-retry").click();
    await Wait.until(() => expect(part.context.count(MethodName.MessageCutRead)).toBe(2));

    expect([closed, failed]).toEqual([false, [[Resources.clippedWakeNote], true]]);
  });

  it("stays closed when its state is open but it has nothing to show", async () => {
    const state = new MessageControlState();
    state.wakeChoice.set(true);
    part = await WakeLinePart.createAsync(new WakeReceived(null, [], null, new WakeTask(ProtocolResources.wakeCommandTask, "npm test", "exit 0", null)),
      SampleData.userMessage, false, state);

    expect([part.text(".wake-label"), part.root.querySelector(".wake-replies"), part.root.querySelectorAll(".wake-toggle, .wake-chevron").length])
      .toEqual([Resources.formatTaskWakeLabel(ProtocolResources.wakeCommandTask, "npm test", "exit 0"), null, 0]);
  });

  it("gives its line the label id its row names it by", async () => {
    part = await WakeLinePart.createAsync(new WakeReceived("c1", [reply], null, null), SampleData.userMessage, false, null, "nol-teamrun-wake-m1");

    expect(PartReads.one(part.root, "p.wake-line").id).toBe("nol-teamrun-wake-m1");
  });
});
