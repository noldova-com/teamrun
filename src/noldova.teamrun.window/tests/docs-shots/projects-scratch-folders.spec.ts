/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";
import { page } from "vitest/browser";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import { Chat, ChatListParams, DataFolder, MethodName, Project, ScratchRules, UnusedCheckpoints, UnusedFilesKind } from "@noldova/teamrun.protocol";
import { DefaultTheme, DialogService, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import type { FakeWindowPartContext } from "../fixtures/fake-window-part-context.fixture";
import { PartReads } from "../fixtures/part-reads.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { ScratchChat } from "../fixtures/scratch-chat.fixture";
import { ScratchDialogPart } from "../fixtures/scratch-dialog-part.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { ConversationMembersComponent } from "../../src/app/components/conversation-members/conversation-members.component";
import { ScratchDialogComponent } from "../../src/app/components/scratch-dialog/scratch-dialog.component";
import { ScratchFoldersPageComponent } from "../../src/app/components/scratch-folders-page/scratch-folders-page.component";
import { UnusedFilesComponent } from "../../src/app/components/unused-files/unused-files.component";
import { ChatStoreService } from "../../src/app/services/chat-store.service";

describe("the scratch folder docs shots of the projects and settings pages", () => {
  const gigabyte = 1024 * ScratchChat.megabyte;
  const used = "2026-03-05T10:00:00";
  const width = window.innerWidth;
  const height = window.innerHeight;
  let context: FakeWindowPartContext;
  let store: ChatStoreService;
  let chat: ScratchChat;

  const prepareAsync = async (configure: () => void): Promise<void> => {
    chat = new ScratchChat();
    chat.items = [ScratchChat.folder("map-builds"), ScratchChat.folder("photos-full-size"), ScratchChat.file("trail-map.zip", Math.round(1.2 * gigabyte)),
      ScratchChat.file("visitors.csv", 212 * ScratchChat.megabyte), ScratchChat.file("probe.log", 38 * ScratchChat.megabyte),
      ScratchChat.file("notes.md", 12 * 1024), ScratchChat.link("website")];
    chat.folderSizes = new Map([["map-builds", Math.round(14.8 * gigabyte)], ["photos-full-size", Math.round(6.1 * gigabyte)]]);
    context = SampleData.createContext();
    chat.answerOn(context);
    configure();
    store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
  };

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.parse("2026-03-06T12:00:00"));
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    await page.viewport(1100, 820);
  });

  afterEach(async () => {
    ChatStoreService.release(context);
    AppearanceFixture.reset();
    vi.useRealTimers();
    await page.viewport(width, height);
  });

  it("shows the folder menu with the scratch folder's size, in light and dark", async () => {
    const project = new Project(SampleData.project.id, "trail-site", "/home/ada/work/trail-site", SampleData.timestamp);
    await prepareAsync(() => context.answer(MethodName.ProjectList, () => [SampleData.listed(project)])
      .answer(MethodName.DataFolderRead, () => new DataFolder("/home/ada/.noldova", "/home/ada/.noldova/teamrun.sqlite", "/home/ada").toJson()));
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, ChatStoreService.provider] });
    const fixture = TestBed.createComponent(ConversationMembersComponent);
    fixture.componentRef.setInput("conversationId", SampleData.conversation.id);
    PartReads.elementOf(fixture.nativeElement).style.width = "15rem";
    fixture.autoDetectChanges();
    await store.selectConversation(SampleData.conversation.id);
    await fixture.whenStable();
    PartReads.one(document, ".nol-teamrun-folders").click();
    await Wait.until(() => expect(PartReads.text(document, ".nol-teamrun-scratch-folder .nol-menu-item-description")).toBe("22.3 GB in 7 items"));

    await DocsShot.takeAsync("projects-scratch-menu", PartReads.one(document, "nol-menu.nol-teamrun-folders-menu"));
  });

  it("shows what the folder holds with two items chosen, in light and dark", async () => {
    await prepareAsync(() => undefined);
    const dialog = TestBed.inject(DialogService).open(ScratchDialogComponent, ".nol-teamrun-cancel");
    dialog.componentRef?.setInput("context", context);
    dialog.componentRef?.setInput("store", store);
    dialog.componentRef?.setInput("conversationId", "c1");
    await ScratchDialogPart.countedAsync();
    await ScratchDialogPart.pickAsync("map-builds", "photos-full-size");

    await DocsShot.takeAsync("projects-scratch-contents", PartReads.one(ScratchDialogPart.element(), "nol-dialog"));
    dialog.close();
  });

  it("shows every chat's scratch folder, their total and the cleanup rules on Settings' page, in light and dark", async () => {
    const projects = ["trail-notes", "council-site"].map((t, index) => new Project(`r${index}`, t, `/home/ada/work/${t}`, SampleData.timestamp));
    const chats = ["Trail map for visitors", "Resize the photo archive", "Try the new map tiles", "Visitor numbers for the council", "Newsletter for spring"]
      .map((t, index) => new Chat(`n${index}`, index === 2 ? null : projects[index % 2]?.id ?? null, t, used, used));
    await page.viewport(1100, 1000);
    const sizes = [22.3 * gigabyte, 6.8 * gigabyte, 1.4 * gigabyte, 212 * ScratchChat.megabyte, 12 * 1024];
    await prepareAsync(() => {
      chat.chats = new Map(chats.map((t, index) => [t.id, Math.round(sizes[index] ?? 0)]));
      chat.uses = new Map(chats.map((t, index) => [t.id, `2026-0${3 - index % 2}-0${5 - index}T10:00:00`]));
      chat.rules = new ScratchRules(false, ScratchRules.usual.unusedDays, true, 10, false);
      chat.planned = new Map([...chat.chats].slice(0, 1));
      context.answer(MethodName.ProjectList, () => projects.map(t => SampleData.listed(t)));
      context.answer(MethodName.ChatList, t => chats.filter(u => u.projectId === ChatListParams.fromJson(t).projectId).map(u => u.toJson()));
    });
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }] });
    const fixture = TestBed.createComponent(ScratchFoldersPageComponent);
    fixture.autoDetectChanges();
    const element = PartReads.elementOf(fixture.nativeElement);
    Object.assign(element.style, { display: "block", width: "46rem", padding: "1rem", background: "Canvas" });
    await Wait.until(() => expect(PartReads.text(element, ".nol-teamrun-scratch-total")).toMatch(/^[0-9.]+ GB in 5 chats$/u));
    await Wait.until(() => expect(PartReads.text(element, ".nol-teamrun-scratch-now .nol-teamrun-scratch-rule-text")).toContain("22.3 GB from 1 chat"));

    await DocsShot.takeAsync("settings-scratch-folders", element);
  });

  it("shows the files no chat uses under the chats, in light and dark", async () => {
    await page.viewport(1100, 1000);
    await prepareAsync(() => {
      chat.unused = new Map([
        [UnusedFilesKind.Attachments, [ScratchChat.unusedOf("harbour.png", Math.round(1.2 * gigabyte), 48, "2026-02-12T10:05:00")]],
        [UnusedFilesKind.ChatFolders, [ScratchChat.unusedOf("c8", 310 * ScratchChat.megabyte, 126, "2026-01-20T10:05:00")]],
        [UnusedFilesKind.Scratch, [ScratchChat.unusedOf("c9", 84 * ScratchChat.megabyte, 17, "2026-02-03T10:05:00")]],
        [UnusedFilesKind.Pages, [ScratchChat.unusedOf("c7", 640 * 1024, 5, "2025-12-18T10:05:00")]]
      ]);
      chat.checkpoints = [new UnusedCheckpoints("p9", "/home/ada/work/old-trail-site", 300 * ScratchChat.megabyte)];
    });
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, ChatStoreService.provider] });
    const fixture = TestBed.createComponent(UnusedFilesComponent);
    fixture.autoDetectChanges();
    const element = PartReads.elementOf(fixture.nativeElement);
    Object.assign(element.style, { display: "block", width: "46rem", padding: "1rem", background: "Canvas" });
    await Wait.until(() => expect(PartReads.text(element, ".nol-teamrun-scratch-total")).toBe("1.6 GB in 196 files, 300 MB in checkpoints"));

    await DocsShot.takeAsync("settings-unused-files", element);
  });
});
