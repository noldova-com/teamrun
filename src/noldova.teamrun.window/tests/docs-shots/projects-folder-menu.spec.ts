/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import { Chat, ChatListParams, ChatMissingFolders, ChatScratch, DataFolder, MethodName } from "@noldova/teamrun.protocol";
import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { page } from "vitest/browser";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import type { FakeWindowPartContext } from "../fixtures/fake-window-part-context.fixture";
import { FolderMenuEntry } from "../fixtures/folder-menu-entry.fixture";
import { FoldersMenu } from "../fixtures/folders-menu.fixture";
import { PartReads } from "../fixtures/part-reads.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { TeammateFixture } from "../fixtures/teammate.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { ConversationMembersComponent } from "../../src/app/components/conversation-members/conversation-members.component";
import { FolderShowLabel } from "../../src/app/models/folder-show-label";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ComposerDefaultService } from "../../src/app/services/composer-default.service";
import { Resources } from "../../src/resources";

describe("the projects page's docs shot of a chat's folder menu", () => {
  const own = "/home/ada/.noldova/teamrun/chats/c1";
  const extra = "/home/ada/work/clone";
  const chat = new Chat("c1", null, "Trail notes", SampleData.timestamp, SampleData.timestamp, false, null, null, false, own)
    .withOwnFolder(own).withExtraFolders([extra], SampleData.timestamp);
  const width = window.innerWidth;
  const height = window.innerHeight;
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ConversationMembersComponent>;
  let folders: FoldersMenu;
  let frame: HTMLElement;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;

  beforeEach(async () => {
    await page.viewport(1200, 940);
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    context = SampleData.createContext().answer(MethodName.ChatList, t => Object.isNull(ChatListParams.fromJson(t).projectId) ? [chat.toJson()] : [])
      .answer(MethodName.ChatFolderCheck, () => new ChatMissingFolders("c1", []).toJson())
      .answer(MethodName.DataFolderRead, () => new DataFolder("/home/ada/.noldova", "/home/ada/.noldova/teamrun.sqlite", "/home/ada").toJson())
      .answer(MethodName.ChatScratchRead, () => new ChatScratch("/home/ada/.noldova/teamrun/scratch/c1", true, [], 0).toJson());
    new TeammateFixture(context);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, ChatStoreService.provider] });
    fixture = TestBed.createComponent(ConversationMembersComponent);
    folders = new FoldersMenu(() => fixture, () => context);
    fixture.componentRef.setInput("conversationId", "c1");
    frame = document.createElement("div");
    frame.style.boxSizing = "border-box";
    frame.style.width = "560px";
    frame.style.height = "258px";
    frame.style.zoom = "2";
    document.body.append(frame);
    frame.append(element());
    fixture.autoDetectChanges();
  });

  afterEach(async () => {
    ChatStoreService.release(context);
    ComposerDefaultService.release(context);
    AppearanceFixture.reset();
    frame.remove();
    await page.viewport(width, height);
  });

  it("shows TeamRun's own folder for the chat, one extra folder and Attach a folder…, in light and dark", async () => {
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    await store.selectConversation("c1");
    await Wait.until(() => expect(folders.count()).toBe("+1"));
    const menu = await folders.openAsync();
    await Wait.until(() => expect(PartReads.text(menu, ".nol-menu-item-description")).toBe("~/.noldova/teamrun/chats/c1"));
    menu.style.transformOrigin = "top right";
    menu.style.transform = "scale(2)";
    await DocsShot.takeAsync("projects-folder-menu", frame);

    expect(FolderMenuEntry.mainIn(menu)).toEqual([FolderMenuEntry.main(Resources.ownFolderLabel, "~/.noldova/teamrun/chats/c1"),
      FolderMenuEntry.action(FolderShowLabel.of(navigator.platform)), FolderMenuEntry.item(Resources.attachFolderLabel)]);
  });
});
