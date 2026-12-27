/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { GitLinkReferences } from "@noldova/git.window";
import {
  Chat, ChatListParams, ContentClip, ContentRange, DetailKind, ErrorCode, Message, MessageAuthor, MessageContentReadParams, MessageDetail, MessageSender, MessageStatus,
  MethodName
} from "@noldova/teamrun.protocol";
import { LinkReference, LinkReferenceColor, LinkReferenceImage, LinkReferenceState, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";
import { userEvent } from "vitest/browser";

import { KeepShortcut } from "../../../../src/app/models/keep-shortcut";
import { WakeReceived } from "../../../../src/app/models/wake-received";
import { WakeReply } from "../../../../src/app/models/wake-reply";
import { ChatDetails } from "../../../../src/app/services/chat-details";
import { ClippedContentService } from "../../../../src/app/services/clipped-content.service";
import { OrganizationCatalog } from "../../../../src/app/services/organization-catalog";
import { Resources } from "../../../../src/resources";
import { ChatNameWalk } from "../../../fixtures/chat-name-walk.fixture";
import { CopiedLine } from "../../../fixtures/copied-line.fixture";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import { FakeGitLinkReferences } from "../../../fixtures/fake-git-link-references.fixture";
import { FakeLinkReferenceSource } from "../../../fixtures/fake-link-reference-source.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OrganizationChats } from "../../../fixtures/organization-chats.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { RefusedError } from "../../../fixtures/refused-error.fixture";
import { ReplyLinePart } from "../../../fixtures/reply-line-part.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { TeammateFixture } from "../../../fixtures/teammate.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("ReplyLineComponent", () => {
  const reply = new WakeReply("Alice", MessageStatus.Completed, "Done with **the** review.");
  let part: ReplyLinePart;

  beforeEach(() => AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light));

  afterEach(() => {
    AppearanceFixture.reset();
    ChatDetails.release(part.context);
    part.release();
  });

  it("marks an opened reply that is held only in part for a copy, and a closed one not", async () => {
    const received = new WakeReceived("c2", [reply], null, null);
    const whole = ReplyLinePart.wakeOf(received);
    const cut = whole.withDetails(whole.details.map(t => new MessageDetail(t.sequence, t.kind, t.text, t.payload, t.createdAt, null,
      [new ContentClip(ContentClip.pathOf(["payload", "wakeReplies", 0, "text"]), 300_000)])));
    part = await ReplyLinePart.createAsync(received, 0, undefined, cut);
    const closed = CopiedLine.isCut(part.fixture);
    PartReads.one(part.root, ".sent-toggle").click();
    await Wait.until(() => expect(part.root.querySelector(".sent-text")).not.toBeNull());

    expect([closed, CopiedLine.isCut(part.fixture)]).toEqual([false, true]);
  });

  it("folds a reply from another chat to a From line with its chat and time, opens and folds it on a click, Enter or Space, and opens its chat", async () => {
    part = await ReplyLinePart.createAsync(new WakeReceived("c1", [reply], null, null));
    await Wait.until(() => expect(part.text(".sent-chat")).toBe("in First"));
    const toggle = PartReads.one(part.root, ".sent-toggle");
    const time = PartReads.one(part.root, ".reply-time");
    const closed = [part.text(".sent-toggle"), toggle.getAttribute("aria-expanded"), part.text(".sent-chevron"), part.root.querySelector(".sent-text"),
      PartReads.one(part.root, ".reply-line").id, time.getAttribute("datetime"), Boolean(time.textContent?.trim()), Boolean(time.getAttribute("title"))];

    await userEvent.click(toggle);
    await Wait.until(() => expect(part.text(".sent-text strong")).toBe("the"), MarkdownWait.coldImport);
    const opened = [toggle.getAttribute("aria-expanded"), part.text(".sent-chevron"), PartReads.one(part.root, ".sent-text").getAttribute("aria-label")];
    toggle.focus();
    await userEvent.keyboard("{Enter}");
    await Wait.until(() => expect(part.root.querySelector(".sent-text")).toBeNull());
    await userEvent.keyboard(" ");
    await Wait.until(() => expect(part.root.querySelector(".sent-text")).not.toBeNull());
    PartReads.one(part.root, ".sent-chevron").click();
    await Wait.until(() => expect(part.root.querySelector(".sent-text")).toBeNull());
    PartReads.one(part.root, ".sent-chat").click();

    expect(closed).toEqual(["From Alice", "false", Resources.collapsedIcon, null, "reply-label", SampleData.userMessage.createdAt, true, true]);
    expect(opened).toEqual(["true", Resources.expandedIcon, "From Alice"]);
    expect(part.context.openedDocuments.at(-1)?.instance).toBe("c1");
  });

  it("previews its chat on a click and keeps the tab on a double-click or with Ctrl or Cmd and Enter", async () => {
    part = await ReplyLinePart.createAsync(new WakeReceived("c1", [reply], null, null));
    await Wait.until(() => expect(part.text(".sent-chat")).toBe("in First"));
    const name = PartReads.one(part.root, ".sent-chat");

    expect(await new ChatNameWalk(part.context).openAsync(name)).toEqual([ChatNameWalk.previews, ["c1"]]);
    expect(name.getAttribute("aria-keyshortcuts")).toBe(KeepShortcut.current());
  });

  it("names an Organization chat a reply came from by its teammate's department", async () => {
    part = await ReplyLinePart.createAsync(new WakeReceived("org-bob", [new WakeReply("Bob", MessageStatus.Completed, "Done.")], null, null), 0, context => {
      void new TeammateFixture(context);
      OrganizationChats.answer(context);
    });
    await Wait.until(() => expect(OrganizationCatalog.of(part.context).listed()).toBe(true));

    await Wait.until(() => expect([part.text(".sent-toggle"), part.text(".sent-chat")]).toEqual(["From Bob", "· Operations"]));
  });

  it("says a reply came from a deleted chat, with no link", async () => {
    part = await ReplyLinePart.createAsync(new WakeReceived("c-gone", [reply], null, null));

    await Wait.until(() => expect(part.text(".sent-chat-gone")).toBe(Resources.sentChatGone));
    expect(part.root.querySelector(".sent-chat")).toBeNull();
  });

  it.each([
    { index: 0, outcomes: ["Bob · Failed"], texts: 0, notes: [] },
    { index: 1, outcomes: [], texts: 1, notes: ["Woken when a sub-agent or background command of this chat ended."] }
  ])("says once opened whether reply $index failed, and shows the wake's notes only under its last reply", async ({ index, outcomes, texts, notes }) => {
    const received = new WakeReceived("c1", [new WakeReply("Bob", MessageStatus.Failed, null), reply], null, null);
    part = await ReplyLinePart.createAsync(received, index, () => undefined,
      ReplyLinePart.wakeOf(received, ["Woken when a sub-agent or background command of this chat ended."]));

    await userEvent.click(PartReads.one(part.root, ".sent-toggle"));
    await Wait.until(() => expect(part.root.querySelectorAll(".sent-text .nol-markdown-view").length).toBe(texts), MarkdownWait.coldImport);

    expect([part.texts(".reply-outcome"), part.texts(".reply-note")]).toEqual([outcomes, notes]);
  });

  it("draws the links and references the chat's link references know in a reply as chips, and opens them through the app's link path", async () => {
    const pullUrl = "https://github.com/octocat/hello-world/pull/42";
    const issueUrl = "https://github.com/octocat/hello-world/issues/7";
    const icon = new LinkReferenceImage(
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEElEQVR4nGNoCrgPRwzEcQC6IhsRLJyGqgAAAABJRU5ErkJggg==");
    const open = new LinkReferenceState("Open", new LinkReferenceColor("#1A7F37", "#1A7F3724"), new LinkReferenceColor("#3FB950", "#3FB9502E"));
    const known = new Map([
      [pullUrl, new LinkReference("octocat/hello-world#42", "Pull request", icon, { state: open, title: "Fix the greeting", itemHref: pullUrl })],
      [issueUrl, new LinkReference("octocat/hello-world#7", "Issue", icon, { state: open, title: "Add a README", itemHref: issueUrl })]
    ]);
    const withdraw = GitLinkReferences.provide(new FakeGitLinkReferences(new FakeLinkReferenceSource(known, new Map([["octocat/hello-world#7", issueUrl]]))));
    try {
      part = await ReplyLinePart.createAsync(new WakeReceived("c1", [new WakeReply("Bob", MessageStatus.Completed,
        `It closes ${pullUrl}; fixed octocat/hello-world#7, as https://example.com/a says.`)], null, null), 0, context => {
        ChatDetails.register(context);
        context.changeSetting(Resources.otherChatMessagesSetting, "Open");
      });
      const chips = (): HTMLAnchorElement[] => [...part.root.querySelectorAll<HTMLAnchorElement>("a.nol-link-reference-chip")];

      await Wait.until(() => expect(chips().map(t => t.textContent?.trim()))
        .toEqual(["octocat/hello-world#42 · Fix the greeting", "octocat/hello-world#7 · Add a README"]), MarkdownWait.coldImport);
      expect(part.texts("a.nol-markdown-link:not(.nol-link-reference-chip)")).toEqual(["https://example.com/a"]);
      Required.of(chips()[0]).click();

      await Wait.until(() => expect(part.context.links).toEqual([pullUrl]));
    } finally {
      withdraw();
    }
  });

  it("sets an open text's paragraphs, lists and lines with links and icons 1.5 times their size high, a space-2 under its line and between them", async () => {
    const url = "https://github.com/octocat/hello-world/pull/42";
    const icon = new LinkReferenceImage(
      "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEElEQVR4nGNoCrgPRwzEcQC6IhsRLJyGqgAAAABJRU5ErkJggg==");
    const open = new LinkReferenceState("Open", new LinkReferenceColor("#1A7F37", "#1A7F3724"), new LinkReferenceColor("#3FB950", "#3FB9502E"));
    const known = new Map([[url, new LinkReference("octocat/hello-world#42", "Pull request", icon, { state: open, title: "Fix it", itemHref: url })]]);
    const withdraw = GitLinkReferences.provide(new FakeGitLinkReferences(new FakeLinkReferenceSource(known, new Map())));
    try {
      part = await ReplyLinePart.createAsync(new WakeReceived("c1", [new WakeReply("Bob", MessageStatus.Completed,
        `It's done.\n\nIt closes ${url}, as [the page](https://example.com/a) says.\n\n- One item.\n- See ${url} too.`)], null, null), 0,
      context => ChatDetails.register(context));
      part.root.style.width = "60rem";
      const line = PartReads.one(part.root, ".reply-line");
      const folded = line.getBoundingClientRect().height;
      await userEvent.click(PartReads.one(part.root, ".sent-toggle"));
      await Wait.until(() => expect(part.root.querySelectorAll(".sent-text a.nol-link-reference-chip")).toHaveLength(2), MarkdownWait.coldImport);
      const rows = [...part.root.querySelectorAll<HTMLElement>(".sent-text p, .sent-text li")];
      const [first, second] = rows.map(t => t.getBoundingClientRect());

      expect(rows).toHaveLength(4);
      for (const row of rows) {
        expect(getComputedStyle(row).fontSize).toBe(getComputedStyle(line).fontSize);
        AppearanceFixture.expectPixels(row.getBoundingClientRect().height, 1.5 * Number.parseFloat(getComputedStyle(row).fontSize));
      }
      AppearanceFixture.expectPixels(line.getBoundingClientRect().height, folded);
      AppearanceFixture.expectPixels(Required.of(first).top - line.getBoundingClientRect().bottom, AppearanceFixture.measureLook("space-2"));
      AppearanceFixture.expectPixels(Required.of(second).top - Required.of(first).bottom, AppearanceFixture.measureLook("space-2"));
    } finally {
      withdraw();
    }
  });

  it("opens with Messages from other chats set to Open", async () => {
    part = await ReplyLinePart.createAsync(new WakeReceived("c1", [reply], null, null), 0, context => {
      ChatDetails.register(context);
      context.changeSetting(Resources.otherChatMessagesSetting, "Open");
    });

    await Wait.until(() => expect(part.text(".sent-text strong")).toBe("the"), MarkdownWait.coldImport);
    expect(PartReads.one(part.root, ".sent-toggle").getAttribute("aria-expanded")).toBe("true");
  });

  it("opens clipped text a teammate started in another chat with each loading note under its text, and retries only the failed read", async () => {
    const first = new DeferredResponse();
    const last = new DeferredResponse();
    const reads: number[] = [];
    const full = "First".padEnd(4_096) + " **continued**";
    const clip = new ContentClip(ContentClip.pathOf(["text"]), 300_000);
    const message = new Message("m9", "c2", 8, MessageAuthor.User, null, MessageStatus.Completed, [
      new MessageDetail(0, DetailKind.Text, full.slice(0, 4_096), null, SampleData.timestamp, null, [clip]),
      SampleData.detail(1, DetailKind.Text, "Middle"),
      new MessageDetail(2, DetailKind.Text, "Last", null, SampleData.timestamp, null, [clip])
    ], null, SampleData.timestamp, null, SampleData.timestamp, [], null, null, [], new MessageSender("c1", "t1", "Code Reviewer"));
    const received = new WakeReceived("c1", [new WakeReply("Code Reviewer", MessageStatus.Completed, "First Middle Last")], null, null);
    part = await ReplyLinePart.createAsync(received, 0, t => t.answer(MethodName.MessageContentRead, u => {
      const sequence = MessageContentReadParams.fromJson(u).sequence;
      reads.push(sequence);
      if (sequence === 2)
        return last.promise;
      return reads.length === 1 ? first.promise : new ContentRange(full, full.length, true).toJson();
    }), message);
    expect(part.root.querySelector(".clipped-note")).toBeNull();
    await userEvent.click(PartReads.one(part.root, ".sent-toggle"));
    await Wait.until(() => expect(part.text(".sent-markdown")).toBe("First"), MarkdownWait.coldImport);
    expect(part.texts(".sent-text .sent-markdown, .sent-text .clipped-note")).toEqual(["First", Resources.loadingRestLabel, "Middle", "Last", Resources.loadingRestLabel]);

    first.reject(new RefusedError("Gone.", ErrorCode.NotFound, message.id));
    const content = ClippedContentService.of(part.context);
    await Wait.until(() => expect(part.text(".clipped-retry")).toBe(Resources.retryLabel));
    const preview = PartReads.one(part.root, ".sent-markdown").getBoundingClientRect();
    const note = PartReads.one(part.root, ".clipped-note").getBoundingClientRect();
    AppearanceFixture.expectPixels(note.left, preview.left);
    AppearanceFixture.expectPixels(note.top - preview.bottom, AppearanceFixture.measureLook("space-2"));
    await userEvent.click(PartReads.one(part.root, ".clipped-retry"));
    await Wait.until(() => expect(content.withLoaded(message).details[0]?.text).toBe(full));
    expect(reads).toEqual([0, 2, 0]);
    last.resolve(new ContentRange("Last line", 9, true).toJson());
    await Wait.until(() => expect(content.withLoaded(message).details[2]?.text).toBe("Last line"));
    part.fixture.componentRef.setInput("message", content.withLoaded(message));
    await Wait.until(() => expect(part.text(".sent-text strong")).toBe("continued"));
    expect(part.texts(".sent-text .sent-markdown").slice(1)).toEqual(["Middle", "Last line"]);
    expect(part.root.querySelector(".clipped-note")).toBeNull();
  });

  it("folds a message a teammate started in another chat to its From line, and opens it to each of its texts", async () => {
    const message = new Message("m9", "c2", 8, MessageAuthor.User, null, MessageStatus.Completed,
      [SampleData.detail(0, DetailKind.Text, "What changed?"), SampleData.detail(1, DetailKind.Text, "And **why**?")], null, SampleData.timestamp, null,
      SampleData.timestamp, [], null, null, [], new MessageSender("c1", "t1", "Code Reviewer"));
    part = await ReplyLinePart.createAsync(new WakeReceived("c1", [new WakeReply("Code Reviewer", MessageStatus.Completed, "What changed?\n\nAnd why?")], null, null),
      0, () => undefined, message);
    await Wait.until(() => expect(part.text(".sent-chat")).toBe("in First"));
    const closed = [part.text(".sent-toggle"), part.root.querySelector(".sent-text")];

    await userEvent.click(PartReads.one(part.root, ".sent-toggle"));
    await Wait.until(() => expect(part.text(".sent-text strong")).toBe("why"), MarkdownWait.coldImport);

    expect([closed, part.texts(".sent-text .sent-markdown")]).toEqual([[Resources.formatReplyFrom("Code Reviewer"), null], ["What changed?", "And why?"]]);
  });

  it("opens a file link in a message a teammate started in another chat from this chat's folder, links a chat id it knows by its title, and shows its note under it", async () => {
    const release = new Chat("0192e4f0-7c1a-7b2e-9d3f-5a6b7c8d9e0f", null, "Release plan", SampleData.timestamp, SampleData.timestamp);
    const unknown = "0192e4f0-7c1a-7b2e-9d3f-5a6b7c8d9e1a";
    const message = new Message("m9", "c1", 8, MessageAuthor.User, null, MessageStatus.Completed, [
      SampleData.detail(0, DetailKind.Text, `Read [the notes](src/notes.md), as chat ${release.id} says, not chat ${unknown}.`),
      SampleData.detail(1, DetailKind.Note, "Sent by the Code Reviewer.")
    ], null, SampleData.timestamp, null, SampleData.timestamp, [], null, null, [], new MessageSender("c5", "t1", "Code Reviewer"));
    part = await ReplyLinePart.createAsync(new WakeReceived("c5", [new WakeReply("Code Reviewer", MessageStatus.Completed, "Read the notes.")], null, null), 0, context => {
      void new TeammateFixture(context);
      context.answer(MethodName.ChatList, t => Object.isNull(ChatListParams.fromJson(t).projectId) ? [release.toJson()] : [SampleData.conversation.toJson()]);
    }, message);
    await userEvent.click(PartReads.one(part.root, ".sent-toggle"));
    await Wait.until(() => expect(part.text(".sent-text a.nol-markdown-link:not(.nol-markdown-file-link)")).toBe("Release plan"), MarkdownWait.coldImport);

    PartReads.one(part.root, ".sent-text a.nol-markdown-file-link").click();

    await Wait.until(() => expect(part.context.openedFiles).toEqual(["D:\\repo\\src/notes.md"]));
    expect([part.text(".sent-markdown")?.endsWith(`as chat Release plan says, not chat ${unknown}.`), part.texts(".reply-note"), part.root.querySelector(".clipped-note")])
      .toEqual([true, ["Sent by the Code Reviewer."], null]);
  });

  it("opens a reply's files and references in the folder of the chat it came from, not the receiving chat's, a picture too", async () => {
    const elsewhere = new Chat("c9", SampleData.otherProject.id, "Elsewhere", SampleData.timestamp, SampleData.timestamp);
    const text = "Read [the readme](README.md) and see [the picture](shot.png).";
    const received = new WakeReceived("c9", [new WakeReply("Alice", MessageStatus.Completed, text)], null, null);
    const git = new FakeGitLinkReferences(new FakeLinkReferenceSource(new Map()));
    const withdraw = GitLinkReferences.provide(git);
    try {
      part = await ReplyLinePart.createAsync(received, 0, context => {
        void context.answer(MethodName.ProjectList, () => [SampleData.listed(SampleData.project), SampleData.listed(SampleData.otherProject)])
          .answer(MethodName.ChatList, t => ChatListParams.fromJson(t).projectId === SampleData.otherProject.id ? [elsewhere.toJson()] : [SampleData.conversation.toJson()]);
      }, ReplyLinePart.wakeOf(received, [], "c1", `Alice replied: ${text}`));
      await Wait.until(() => expect(part.text(".sent-chat")).toBe("in Elsewhere"));
      await userEvent.click(PartReads.one(part.root, ".sent-toggle"));
      await Wait.until(() => expect(part.root.querySelectorAll(".sent-text a.nol-markdown-file-link")).toHaveLength(2), MarkdownWait.coldImport);

      for (const link of part.root.querySelectorAll<HTMLElement>(".sent-text a.nol-markdown-file-link"))
        link.click();

      await Wait.until(() => expect(part.context.openedFiles).toEqual(["D:\\other\\README.md", "D:\\other\\shot.png"]));
      expect([git.folders.at(-1), PartReads.one(part.root, ".sent-markdown").getAttribute(Resources.sourceChatAttribute), document.querySelector("nol-teamrun-image-viewer")])
        .toEqual(["D:\\other", "c9", null]);
    } finally {
      withdraw();
    }
  });

  it("opens no file of this chat's folder for a link in a reply from a chat that's gone, and says so", async () => {
    const received = new WakeReceived("c5", [new WakeReply("Alice", MessageStatus.Completed, "Read [the readme](README.md).")], null, null);
    part = await ReplyLinePart.createAsync(received, 0, () => undefined, ReplyLinePart.wakeOf(received, [], "c1"));
    await userEvent.click(PartReads.one(part.root, ".sent-toggle"));
    await Wait.until(() => expect(part.root.querySelector(".sent-text a.nol-markdown-file-link")).not.toBeNull(), MarkdownWait.coldImport);

    PartReads.one(part.root, ".sent-text a.nol-markdown-file-link").click();

    await Wait.until(() => expect(part.context.shownNotices().map(t => t.text)).toEqual([Resources.formatLinkedFileRefused("README.md")]));
    expect(part.context.openedFiles).toEqual([]);
  });

  it("names no chat for a reply whose chat it doesn't know", async () => {
    const message = new Message("m9", "c1", 8, MessageAuthor.User, null, MessageStatus.Completed, [SampleData.detail(0, DetailKind.Text, "Done.")], null,
      SampleData.timestamp, null, SampleData.timestamp, [], null, null, [], new MessageSender("c5", "t1", "Code Reviewer"));
    part = await ReplyLinePart.createAsync(new WakeReceived(null, [new WakeReply("Code Reviewer", MessageStatus.Completed, "Done.")], null, null), 0, () => undefined,
      message);

    expect([part.text(".sent-toggle"), part.root.querySelector(".sent-chat"), part.root.querySelector(".sent-chat-gone")])
      .toEqual([Resources.formatReplyFrom("Code Reviewer"), null, null]);
  });

  it("opens inside a reply when a search result lands on it, also without a list that scrolls to it", async () => {
    part = await ReplyLinePart.createAsync(new WakeReceived("c1", [reply], null, null));
    part.fixture.componentRef.setInput("replyRow", 3);
    part.fixture.componentRef.setInput("counted", true);
    part.fixture.componentRef.setInput("flashStart", new Date());

    await Wait.until(() => expect(part.text(".sent-text strong")).toBe("the"), MarkdownWait.coldImport);
    expect([part.text(".sent-toggle"), part.root.querySelector(".sent-chat"), part.root.querySelector(".reply-urgent")]).toEqual(["1 message from Alice", null, null]);
  });

  it("opens a folded From line a search result lands on, and lets the flash go on, as it does at once for a line already open", async () => {
    part = await ReplyLinePart.createAsync(new WakeReceived("c1", [reply], null, null));
    let ready = 0;
    part.fixture.componentInstance.flashReady.subscribe(() => ready++);
    expect(part.root.querySelector(".sent-text")).toBeNull();

    part.fixture.componentRef.setInput("awaitsFlash", true);
    await Wait.until(() => expect(part.text(".sent-text strong")).toBe("the"), MarkdownWait.coldImport);

    expect([PartReads.one(part.root, ".sent-toggle").getAttribute("aria-expanded"), ready]).toEqual(["true", 1]);
    part.fixture.componentRef.setInput("awaitsFlash", false);
    await part.fixture.whenStable();
    part.fixture.componentRef.setInput("awaitsFlash", true);
    await Wait.until(() => expect(ready).toBe(2));
    expect(PartReads.one(part.root, ".sent-toggle").getAttribute("aria-expanded")).toBe("true");
  });

  it("opens a folded From line its flash starts on, tints it in the accent from that start for 1.6 s, and stops the tint, staying open, once the flash ends", async () => {
    part = await ReplyLinePart.createAsync(new WakeReceived("c1", [reply], null, null));
    const flash = (): readonly unknown[] => [part.root.classList.contains("nol-teamrun-reply-line-flashing"), part.root.style.getPropertyValue("--nol-teamrun-reply-flash-delay")];
    expect(flash()).toEqual([false, ""]);

    part.fixture.componentRef.setInput("flashStart", new Date());
    await Wait.until(() => expect(part.text(".sent-text strong")).toBe("the"), MarkdownWait.coldImport);
    const tint = Required.of(part.root.getAnimations({ subtree: true })[0]);
    tint.pause();
    tint.currentTime = 0;
    const style = getComputedStyle(part.root, "::after");
    expect([PartReads.one(part.root, ".sent-toggle").getAttribute("aria-expanded"), flash()[0], style.animationName.endsWith("nol-teamrun-jump-mark"), style.animationDuration,
      Number.parseFloat(style.opacity) > 0.9]).toEqual(["true", true, true, "1.6s", true]);

    part.fixture.componentRef.setInput("flashStart", new Date(Date.now() - 5_000));
    await Wait.until(() => expect(flash()).toEqual([true, "-1600ms"]));
    part.fixture.componentRef.setInput("flashStart", null);
    await Wait.until(() => expect(flash()).toEqual([false, ""]));

    expect(PartReads.one(part.root, ".sent-toggle").getAttribute("aria-expanded")).toBe("true");
  });
});
