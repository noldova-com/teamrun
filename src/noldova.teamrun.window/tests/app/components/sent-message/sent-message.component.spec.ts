/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { userEvent } from "vitest/browser";

import "@noldova/context.core";
import { Chat, ChatListParams, ContentClip, DetailKind, MessageDetail, MethodName } from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { KeepShortcut } from "../../../../src/app/models/keep-shortcut";
import { MessageControlState } from "../../../../src/app/models/message-control-state";
import { SentMessage } from "../../../../src/app/models/sent-message";
import { Resources } from "../../../../src/resources";
import { FormatterService } from "../../../../src/app/services/formatter.service";
import { OrganizationCatalog } from "../../../../src/app/services/organization-catalog";
import { ChatNameWalk } from "../../../fixtures/chat-name-walk.fixture";
import { CopiedLine } from "../../../fixtures/copied-line.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OrganizationChats } from "../../../fixtures/organization-chats.fixture";
import { OrganizationPlaceCase } from "../../../fixtures/organization-place-case.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { RecordedSends } from "../../../fixtures/recorded-sends.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { SendSteps } from "../../../fixtures/send-steps.fixture";
import { SentMessagePart } from "../../../fixtures/sent-message-part.fixture";
import { TeammateFixture } from "../../../fixtures/teammate.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("SentMessageComponent", () => {
  const toFirst = new SentMessage(3, "c1", null, ["Bob", "Carol"], ["bob", "carol"], "@Bob check the release");
  let part: SentMessagePart;

  afterEach(() => {
    part.release();
  });

  it("names where the message went, links its chat, and opens that chat from the link", async () => {
    part = await SentMessagePart.createAsync(toFirst);
    const opened = part.context.openedDocuments.length;

    PartReads.one(part.root, ".sent-chat").click();

    await Wait.until(() => expect(part.context.openedDocuments.length).toBe(opened + 1));
    expect([part.text(".sent-toggle"), part.text(".sent-chat"), part.text(".sent-chevron"), PartReads.one(part.root, ".sent-toggle").getAttribute("aria-label"),
      part.context.openedDocuments.at(-1)?.instance]).toEqual(["To Bob, Carol", "in First", Resources.collapsedIcon, "Message to First", "c1"]);
  });

  it("previews its chat on a click and keeps the tab on a double-click or with Ctrl or Cmd and Enter", async () => {
    part = await SentMessagePart.createAsync(toFirst);
    const name = PartReads.one(part.root, ".sent-chat");

    expect(await new ChatNameWalk(part.context).openAsync(name)).toEqual([ChatNameWalk.previews, ["c1"]]);
    expect(name.getAttribute("aria-keyshortcuts")).toBe(KeepShortcut.current());
  });

  it.each(RecordedSends.providers)("names on its To line who got a long message %s sent", async provider => {
    const reply = SendSteps.reply([RecordedSends.of(provider)]);
    const formatter = new FormatterService();
    const [sent] = formatter.sentOf(reply, formatter.activity(reply));
    part = await SentMessagePart.createAsync(sent ?? toFirst);

    expect([sent?.teammateIds, part.text(".sent-toggle")]).toEqual([["bob", "carol"], "To Bob, Carol"]);
  });

  it("draws its names muted at the line's weight, not bold, with its names, chat link and chevron one space-1 apart, as the approved design does", async () => {
    part = await SentMessagePart.createAsync(toFirst);
    const line = PartReads.one(part.root, ".sent-line");
    const toggle = PartReads.one(part.root, ".sent-toggle");
    const chat = PartReads.one(part.root, ".sent-chat");
    const chevron = PartReads.one(part.root, ".sent-chevron");
    const probe = line.appendChild(document.createElement("span"));
    probe.style.color = "var(--nol-text-muted)";
    const park = await AppearanceFixture.parkPointerAsync();

    try {
      expect([getComputedStyle(toggle).color, getComputedStyle(toggle).fontWeight, getComputedStyle(toggle).textDecorationLine])
        .toEqual([getComputedStyle(probe).color, getComputedStyle(line).fontWeight, "none"]);
      AppearanceFixture.expectPixels(chat.getBoundingClientRect().left - toggle.getBoundingClientRect().right, AppearanceFixture.measureLook("space-1"));
      AppearanceFixture.expectPixels(chevron.getBoundingClientRect().left - chat.getBoundingClientRect().right, AppearanceFixture.measureLook("space-1"));
    }
    finally {
      probe.remove();
      park.remove();
    }
  });

  it("sets an open text's paragraphs and lists 1.5 times their size high, a space-2 under its line, whose height stays", async () => {
    const text = "It's ready.\n\nPlease check:\n\n1. The release.\n2. Its notes.";
    part = await SentMessagePart.createAsync(new SentMessage(3, "c1", null, ["Bob"], ["bob"], text));
    const line = PartReads.one(part.root, ".sent-line");
    const folded = line.getBoundingClientRect().height;
    await part.toggleAsync();
    const rows = (): HTMLElement[] => [...part.root.querySelectorAll<HTMLElement>(".sent-text p, .sent-text li")];
    await Wait.until(() => expect(rows()).toHaveLength(4), MarkdownWait.coldImport);

    for (const row of rows()) {
      expect(getComputedStyle(row).fontSize).toBe(getComputedStyle(line).fontSize);
      AppearanceFixture.expectPixels(row.getBoundingClientRect().height, 1.5 * Number.parseFloat(getComputedStyle(row).fontSize));
    }
    AppearanceFixture.expectPixels(line.getBoundingClientRect().height, folded);
    AppearanceFixture.expectPixels(PartReads.one(part.root, ".sent-text").getBoundingClientRect().top - line.getBoundingClientRect().bottom,
      AppearanceFixture.measureLook("space-2"));
  });

  it("folds to its line, and opens and folds from its names with a click or Enter, or from its chevron", async () => {
    part = await SentMessagePart.createAsync(toFirst);
    const folded = [part.isOpen, part.root.querySelector(".sent-text")];

    await part.toggleAsync();
    await Wait.until(() => expect(part.text(".sent-text")).toBe("@Bob check the release"), MarkdownWait.coldImport);
    const opened = [part.isOpen, part.text(".sent-chevron"), PartReads.one(part.root, ".sent-text").getAttribute("aria-label")];
    PartReads.one(part.root, ".sent-toggle").focus();
    await userEvent.keyboard("{Enter}");
    await Wait.until(() => expect(part.isOpen).toBe(false));
    PartReads.one(part.root, ".sent-chevron").click();
    await Wait.until(() => expect(part.isOpen).toBe(true));

    expect([folded, opened, part.state.sentChoices().get(3)]).toEqual([[false, null], [true, Resources.expandedIcon, Resources.sentRegionLabel], true]);
  });

  it("opens with Messages from other chats set to Open, follows the setting, and keeps a choice made by hand", async () => {
    part = await SentMessagePart.createAsync(toFirst);
    part.context.changeSetting(Resources.otherChatMessagesSetting, "Open");
    await Wait.until(() => expect(part.isOpen).toBe(true));
    part.context.changeSetting(Resources.otherChatMessagesSetting, "Folded");
    await Wait.until(() => expect(part.isOpen).toBe(false));

    await part.toggleAsync();
    part.context.changeSetting(Resources.otherChatMessagesSetting, "Open");
    part.context.changeSetting(Resources.otherChatMessagesSetting, "Folded");

    await Wait.until(() => expect(part.isOpen).toBe(true));
  });

  it("opens on the state its reply hands it", async () => {
    const state = new MessageControlState();
    state.sentChoices.set(new Map([[3, true]]));

    part = await SentMessagePart.createAsync(toFirst, undefined, state);

    expect(part.isOpen).toBe(true);
  });

  it.each([
    ["a chat", toFirst],
    ["a chat that is gone", new SentMessage(0, "c-gone", null, ["Bob"], ["bob"], "Is **anybody** there?")],
    ["a chat that isn't known yet", new SentMessage(0, null, null, [], [], "Hi")]
  ])("copies a message to %s as it is drawn, closed and open", async (_name, sent) => {
    part = await SentMessagePart.createAsync(sent);
    const closed = [CopiedLine.copied(part.fixture), CopiedLine.drawn(part.fixture)];
    await part.toggleAsync();

    expect(closed[0]).toEqual(closed[1]);
    await Wait.until(() => expect(CopiedLine.copied(part.fixture)).toEqual(CopiedLine.drawn(part.fixture)), MarkdownWait.coldImport);
    expect(CopiedLine.copied(part.fixture)).not.toEqual(closed[0]);
  });

  it("marks an opened message whose text is held only in part, and a closed one not", async () => {
    part = await SentMessagePart.createAsync(toFirst);
    part.fixture.componentRef.setInput("message", SampleData.reply.withDetails([new MessageDetail(toFirst.sequence, DetailKind.Note, "Sent.", null, SampleData.timestamp, null,
      [new ContentClip(ContentClip.pathOf(["text"]), 300_000)])]));
    const closed = CopiedLine.isCut(part.fixture);
    await part.toggleAsync();

    expect([closed, CopiedLine.isCut(part.fixture)]).toEqual([false, true]);
  });

  it("says a deleted chat in place of the link", async () => {
    part = await SentMessagePart.createAsync(new SentMessage(0, "c-gone", null, ["Bob"], ["bob"], "Hi"));

    expect([part.text(".sent-chat-gone"), part.root.querySelector(".sent-chat"), PartReads.one(part.root, ".sent-toggle").getAttribute("aria-label")])
      .toEqual([Resources.sentChatGone, null, "Message to a deleted chat"]);
  });

  it("names a teammate and leaves the chat out while the send's result isn't known", async () => {
    part = await SentMessagePart.createAsync(new SentMessage(0, null, null, [], [], "Hi"));

    expect([part.text(".sent-toggle"), part.root.querySelector(".sent-chat, .sent-chat-gone")]).toEqual(["To a teammate", null]);
  });

  it("names a report the hand-off went to by its teammate when the result named no one", async () => {
    part = await SentMessagePart.createAsync(new SentMessage(0, null, "bob", [], [], "Take the release"), t => void new TeammateFixture(t));

    await Wait.until(() => expect(part.text(".sent-toggle")).toBe("To Bob"));
  });

  it("links a chat id in the message by the chat's title and opens that chat, and opens a file link from the chat's folder", async () => {
    const release = new Chat("0192e4f0-7c1a-7b2e-9d3f-5a6b7c8d9e0f", null, "Release plan", SampleData.timestamp, SampleData.timestamp);
    const text = "See chat 0192e4f0-7c1a-7b2e-9d3f-5a6b7c8d9e0f and [the notes](src/notes.md).";
    part = await SentMessagePart.createAsync(new SentMessage(0, "c1", null, ["Bob"], ["bob"], text), t => void t.answer(MethodName.ChatList,
      u => Object.isNull(ChatListParams.fromJson(u).projectId) ? [release.toJson()] : [SampleData.conversation.toJson()]));
    await part.toggleAsync();
    await Wait.until(() => expect(part.root.querySelector(".sent-text a.nol-markdown-file-link")).not.toBeNull(), MarkdownWait.coldImport);
    const opened = part.context.openedDocuments.length;

    PartReads.one(part.root, ".sent-text a.nol-markdown-link").click();
    PartReads.one(part.root, ".sent-text a.nol-markdown-file-link").click();

    await Wait.until(() => expect([part.context.openedDocuments.length, part.context.openedFiles]).toEqual([opened + 1, ["D:\\repo\\src/notes.md"]]));
    expect([part.text(".sent-text a.nol-markdown-link"), part.context.links]).toEqual(["Release plan", []]);
  });

  it("leaves a chat id the store doesn't know as plain text", async () => {
    const text = "See chat 0192e4f0-7c1a-7b2e-9d3f-5a6b7c8d9e0f for the plan.";
    part = await SentMessagePart.createAsync(new SentMessage(0, "c1", null, ["Bob"], ["bob"], text), t => void t.answer(MethodName.ChatList,
      () => [SampleData.conversation.toJson()]));
    await part.toggleAsync();

    await Wait.until(() => expect(part.text(".sent-text")).toBe(text), MarkdownWait.coldImport);
    expect(part.root.querySelector(".sent-text a")).toBeNull();
  });

  it("marks the teammates the message names as mentions", async () => {
    part = await SentMessagePart.createAsync(new SentMessage(0, "c1", null, ["Bob"], ["bob"], "Ask @Bob, then @Offline."), t => void new TeammateFixture(t));
    await Wait.until(() => expect(part.store.teammates()).toHaveLength(3));
    await part.toggleAsync();

    await Wait.until(() => expect(part.root.querySelector(".sent-text .nol-markdown-mention")).not.toBeNull(), MarkdownWait.coldImport);

    const mentions = [...part.root.querySelectorAll(".sent-text .nol-markdown-mention")];
    expect(mentions.map(t => [t.textContent?.trim(), t.classList.contains("nol-markdown-mention-unavailable")]))
      .toEqual([["@Bob", false], ["@Offline", true]]);
  });

  it("names the teammate's place in the organization in place of its own Organization chat's title, and opens that chat from it", async () => {
    part = await SentMessagePart.createAsync(new SentMessage(0, "org-bob", null, ["Bob"], ["bob"], "Hi"), t => {
      new TeammateFixture(t);
      OrganizationChats.answer(t);
    });
    await Wait.until(() => expect(part.text(".sent-chat")).toBe("· Operations"));
    const opened = part.context.openedDocuments.length;

    PartReads.one(part.root, ".sent-chat").click();

    await Wait.until(() => expect(part.context.openedDocuments.length).toBe(opened + 1));
    expect([part.text(".sent-toggle"), PartReads.one(part.root, ".sent-toggle").getAttribute("aria-label"), part.context.openedDocuments.at(-1)?.instance])
      .toEqual(["To Bob", "Message to Organization · Bob", "org-bob"]);
  });

  it.each([
    new OrganizationPlaceCase("a report to a teammate in no department, by the organization's name", "org-alice", "alice", [], [], "· My organization"),
    new OrganizationPlaceCase("its teammate under the name it had then, by its department", "org-bob", null, ["Robert"], ["bob"], "· Operations"),
    new OrganizationPlaceCase("more than the chat's teammate, by the chat's title", "org-bob", null, ["Bob", "Alice"], ["bob", "alice"],
      "in Organization · Bob"),
    new OrganizationPlaceCase("another teammate than the chat's, by the chat's title", "org-bob", null, ["Alice"], ["alice"], "in Organization · Bob"),
    new OrganizationPlaceCase("a teammate no longer in the organization, without the chat's title", "org-offline", null, ["Offline"], ["offline"],
      "· Organization"),
    new OrganizationPlaceCase("an organization that isn't listed, without the chat's title", "org-elsewhere", null, ["Bob"], ["bob"],
      "· Organization"),
    new OrganizationPlaceCase("a chat the person renamed, by that title", "org-renamed", null, ["Bob"], ["bob"], "in Bob's desk")
  ])("names an Organization chat a message went to for $shown", async ({ chatId, teammateId, names, teammateIds, label }) => {
    part = await SentMessagePart.createAsync(new SentMessage(0, chatId, teammateId, names, teammateIds, "Hi"), t => {
      new TeammateFixture(t);
      OrganizationChats.answer(t, [OrganizationChats.renamed]);
    });
    await Wait.until(() => expect([OrganizationCatalog.of(part.context).organizations().length, part.store.teammates().length]).toEqual([1, 3]));

    await Wait.until(() => expect(part.text(".sent-chat")).toBe(label));
  });
});
