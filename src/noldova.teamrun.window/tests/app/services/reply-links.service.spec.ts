/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { LinkGesture, WindowPartTokens } from "@noldova/desktop.window";

import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { ImageViewerService } from "../../../src/app/services/image-viewer.service";
import { ReplyLinksService } from "../../../src/app/services/reply-links.service";
import { Resources } from "../../../src/resources";
import type { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("ReplyLinksService", () => {
  let context: FakeWindowPartContext;
  let links: ReplyLinksService;

  beforeEach(async () => {
    context = SampleData.createContext();
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, ChatStoreService.provider, ImageViewerService.provider,
      ReplyLinksService] });
    const store = TestBed.inject(ChatStoreService);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    links = TestBed.inject(ReplyLinksService);
  });

  afterEach(() => ChatStoreService.release(context));

  it("names a path by its last part on either separator, keeping a path with none", () => {
    expect([ReplyLinksService.nameOf("D:\\repo\\notes.md"), ReplyLinksService.nameOf("/repo/notes.md"), ReplyLinksService.nameOf("notes.md"),
      ReplyLinksService.nameOf("/repo/")]).toEqual(["notes.md", "notes.md", "notes.md", "/repo/"]);
  });

  it("finds a link's path in the chat's folder first, then as a full path, and none for a relative link without a folder", () => {
    expect([ReplyLinksService.pathOf("/elsewhere/a.md", "/repo"), ReplyLinksService.pathOf("a.md", null)]).toEqual(["/elsewhere/a.md", null]);
  });

  it("opens a web link through the window, a chat link as its chat, and nothing for an unknown chat", () => {
    links.openLink("https://example.com", LinkGesture.Plain);
    links.openLink(`${Resources.chatLinkPrefix}c1`, LinkGesture.Plain);
    links.openLink(`${Resources.chatLinkPrefix}missing`, LinkGesture.Plain);

    expect([context.links, context.openedDocuments.map(t => [t.name, t.instance])]).toEqual([["https://example.com"], [[Resources.conversationDocumentName, "c1"]]]);
  });

  it("only shows a full-path image in its folder, opens another file, and shows the file when it can't be opened", async () => {
    links.openFile("/elsewhere/shot.png", SampleData.userMessage, null);
    links.openFile("/elsewhere/notes.md", SampleData.userMessage, null);
    await Wait.until(() => expect([context.shownInFolder, context.openedFiles]).toEqual([["/elsewhere/shot.png"], ["/elsewhere/notes.md"]]));
    context.openFileFailure = "Not opened";

    links.openFile("/elsewhere/plan.md", SampleData.userMessage, null);

    await Wait.until(() => expect(context.shownInFolder).toEqual(["/elsewhere/shot.png", "/elsewhere/plan.md"]));
    expect(context.shownNotices()).toEqual([]);
  });

  it("reports a file that can't be opened or shown, and a link that names no file it may open", async () => {
    context.openFileFailure = "Not opened";
    context.showInFolderFailure = "Not shown";

    links.openFile("/elsewhere/plan.md", SampleData.userMessage, null);
    links.openFile("plan.md", SampleData.userMessage, null);

    await Wait.until(() => expect(context.shownNotices().map(t => t.text).toSorted())
      .toEqual([Resources.formatLinkedFileFailed("plan.md"), Resources.formatLinkedFileRefused("plan.md")].toSorted()));
  });
});
