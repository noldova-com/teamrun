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
import { GitLinkReferences } from "@noldova/git.window";
import { ChatIdParams, DetailKind, ErrorCode, EventName, LinkedFile, LinkedFileReadParams, LinkedPaths, Message, MessageStatus,
  MethodName } from "@noldova/teamrun.protocol";

import { ImageOpenMode } from "../../../src/app/enums/image-open-mode";
import { ViewedImage } from "../../../src/app/models/viewed-image";
import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { ImageViewerService } from "../../../src/app/services/image-viewer.service";
import { ReplyLinksService } from "../../../src/app/services/reply-links.service";
import { Resources } from "../../../src/resources";
import { FakeGitLinkReferences } from "../../fixtures/fake-git-link-references.fixture";
import { FakeLinkReferenceSource } from "../../fixtures/fake-link-reference-source.fixture";
import type { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { ImageViewerWalk } from "../../fixtures/image-viewer-walk.fixture";
import { RanCommand } from "../../fixtures/ran-command.fixture";
import { RefusedError } from "../../fixtures/refused-error.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("ReplyLinksService", () => {
  const linked = SampleData.withStatus(SampleData.reply, MessageStatus.Completed,
    [SampleData.detail(0, DetailKind.Text, "See [a](out/a.png), [b](out/b.png) and [the notes](docs/notes.md).")]);
  let context: FakeWindowPartContext;
  let store: ChatStoreService;
  let links: ReplyLinksService;

  beforeEach(async () => {
    context = SampleData.createContext();
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, ChatStoreService.provider, ImageViewerService.provider,
      ReplyLinksService] });
    store = TestBed.inject(ChatStoreService);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    links = TestBed.inject(ReplyLinksService);
  });

  afterEach(() => ChatStoreService.release(context));

  it("names a path by its last part on either separator, keeping a path with none", () => {
    expect([ReplyLinksService.nameOf("D:\\repo\\notes.md"), ReplyLinksService.nameOf("/repo/notes.md"), ReplyLinksService.nameOf("notes.md"),
      ReplyLinksService.nameOf("/repo/")]).toEqual(["notes.md", "notes.md", "notes.md", "/repo/"]);
  });

  it("opens a web link through the window, a chat link as its chat, and nothing for a link that names no chat id", () => {
    links.openLink("https://example.com", LinkGesture.Plain);
    links.openLink(`${Resources.chatLinkPrefix}c1`, LinkGesture.Plain);
    links.openLink(`${Resources.chatLinkPrefix}missing`, LinkGesture.Plain);

    expect([context.links, context.openedDocuments.map(t => [t.name, t.instance])])
      .toEqual([["https://example.com"], [[Resources.conversationDocumentName, "c1"]]]);
  });

  it.each([LinkGesture.Modified, LinkGesture.Middle])("keeps the tab of a chat whose link was opened with the %s gesture", gesture => {
    links.openLink(`${Resources.chatLinkPrefix}c1`, gesture);

    expect(context.openedDocuments.map(t => [t.instance, t.options?.preview])).toEqual([["c1", false]]);
  });

  it("hands a Git host's own link to Git with the chat's folder, and any link Git doesn't open, or any link without a folder, to the window", () => {
    const references = new FakeGitLinkReferences(new FakeLinkReferenceSource());
    const withdraw = GitLinkReferences.provide(references);
    const branch = `${FakeGitLinkReferences.hostScheme}create-branch?item=12`;
    try {
      links.openLink(branch, LinkGesture.Plain, "/repo");
      links.openLink("https://example.com", LinkGesture.Plain, "/repo");
      links.openLink(branch, LinkGesture.Plain, null);
    }
    finally {
      withdraw();
    }

    expect([references.opened, context.links]).toEqual([[`/repo ${branch}`], ["https://example.com", branch]]);
  });

  it("shows a chat's page in the browser under the chat's project", async () => {
    links.showChatPage("c1");

    await Wait.until(() => expect(context.ranCommands).toEqual([new RanCommand(Resources.browserOpenPageCommand,
      { [Resources.browserProfileKeyField]: "p1", [Resources.browserInstanceField]: "c1" })]));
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

  it("opens a full-path link outside the chat's folder as a full path, and refuses a link that leaves the folder", async () => {
    links.openFile("/elsewhere/shot.png", linked, "D:\\repo");
    links.openFile("/elsewhere/notes.md", linked, "D:\\repo");
    links.openFile("../outside.md", linked, "D:\\repo");

    await Wait.until(() => expect([context.shownInFolder, context.openedFiles, context.shownNotices().map(t => t.text)])
      .toEqual([["/elsewhere/shot.png"], ["/elsewhere/notes.md"], [Resources.formatLinkedFileRefused("outside.md")]]));
    expect(document.querySelector("nol-teamrun-image-viewer")).toBeNull();
  });

  it("reports a file that can't be opened or shown, and a link that names no file it may open", async () => {
    context.openFileFailure = "Not opened";
    context.showInFolderFailure = "Not shown";

    links.openFile("/elsewhere/plan.md", SampleData.userMessage, null);
    links.openFile("plan.md", SampleData.userMessage, null);

    await Wait.until(() => expect(context.shownNotices().map(t => t.text).toSorted())
      .toEqual([Resources.formatLinkedFileFailed("plan.md"), Resources.formatLinkedFileRefused("plan.md")].toSorted()));
  });

  it("opens an image the reply links to in the chat's folder in the viewer among the reply's linked images and the ones passed, each once", async () => {
    context.fail(MethodName.WrittenImageRead, "Not read");
    const path = "D:\\repo\\out/a.png";
    const copy = new ViewedImage(ViewedImage.written("c1", "m2", path).key, "c1", "copy.png", "image/png", path, null, "m2");

    links.openFile("out/b.png", linked, "D:\\repo", [copy, ViewedImage.fromData("m2-extra", "c1", "c.png", "image/png", "AAAA")]);
    await Wait.until(() => expect(ImageViewerWalk.shownName).toBe("b.png"));
    const names = await ImageViewerWalk.namesAsync();
    await ImageViewerWalk.closeAsync();

    expect([names, context.openedDocuments, context.openedFiles, context.shownInFolder]).toEqual([["a.png", "b.png", "c.png"], [], [], []]);
  });

  it("opens an image the reply links to in the chat's folder in a tab when the setting says so", () => {
    context.changeSetting(Resources.imageOpenModeSetting, ImageOpenMode.Tab);

    links.openFile("out/b.png", linked, "D:\\repo");

    expect([context.openedDocuments.map(t => [t.name, t.title]), document.querySelector("nol-teamrun-image-viewer")])
      .toEqual([[[Resources.imageDocumentName, "b.png"]], null]);
  });

  it("opens a file in the chat's folder that isn't a linked image as a file, and shows a folder in the file manager", async () => {
    const folder = "D:\\repo\\docs";
    context.answer(MethodName.LinkedFolderList, t => new LinkedPaths(LinkedPaths.fromJson(t).paths.filter(u => u === folder)).toJson());

    links.openFile("docs/notes.md", linked, "D:\\repo");
    links.openFile("out/z.png", linked, "D:\\repo");
    links.openFile("docs", linked, "D:\\repo");

    await Wait.until(() => expect([context.openedFiles.toSorted(), context.shownInFolder]).toEqual([["D:\\repo\\docs/notes.md", "D:\\repo\\out/z.png"], [folder]]));
    expect([context.openedDocuments, document.querySelector("nol-teamrun-image-viewer"), context.shownNotices()]).toEqual([[], null, []]);
  });

  it("opens a relative link from the folder Core found it in, names that file when it can't open it, and names only the paths Core looked at in the chat's"
    + " folders when none has it", async () => {
    const found = "E:\\first\\docs\\notes.md";
    const other = new Message("m9", "c9", 0, linked.author, null, MessageStatus.Completed, linked.details, linked.provenance,
      SampleData.timestamp, null, SampleData.timestamp);
    context.answer(MethodName.ChatFolderAdd, () => SampleData.conversation.withExtraFolders(["E:\\first\\", "/srv/second"], SampleData.timestamp).toJson())
      .answer(MethodName.LinkedFileRead, t => {
        const path = LinkedFileReadParams.fromJson(t).path;
        if (path === "D:\\repo\\docs/notes.md")
          return new LinkedFile("notes.md", "first/docs", "# Notes", SampleData.timestamp, found).toJson();
        throw new RefusedError("No file in the chat's folders.", ErrorCode.NotFound, path, path.replace("D:\\repo", "E:\\first"), "C:\\data\\images\\gone.md");
      });
    await store.addFolder("c1", "E:\\first\\");
    links.openFile("docs/notes.md", linked, "D:\\repo");
    await Wait.until(() => expect(context.openedFiles).toEqual([found]));
    context.openFileFailure = "Not opened";
    context.showInFolderFailure = "Not shown";

    links.openFile("docs/notes.md", linked, "D:\\repo");
    links.openFile("docs/gone.md", linked, "D:\\repo");
    links.openFile("docs/lost.md", other, "D:\\repo");

    await Wait.until(() => expect(context.shownNotices().map(t => t.text).toSorted()).toEqual([Resources.formatLinkedFileFailedAt("notes.md", [found]),
      Resources.formatLinkedFileFailedAt("gone.md", ["D:\\repo\\docs/gone.md", "E:\\first\\docs/gone.md"]),
      Resources.formatLinkedFileFailed("lost.md")].toSorted()));
    expect(context.shownInFolder.toSorted()).toEqual([found, "D:\\repo\\docs/gone.md", "D:\\repo\\docs/lost.md"].toSorted());
  });

  it("opens and reads a relative link where the chat's folders have it now, once the extra folder it was found in is removed", async () => {
    const removed = "E:\\first\\docs\\notes.md";
    let copy = removed;
    context.answer(MethodName.ChatFolderAdd, () => SampleData.conversation.withExtraFolders(["E:\\first"], SampleData.timestamp).toJson())
      .answer(MethodName.ChatFolderRemove, () => SampleData.conversation.withExtraFolders([], SampleData.timestamp).toJson())
      .answer(MethodName.LinkedFileRead, () => new LinkedFile("notes.md", "repo/docs", "# Notes", SampleData.timestamp, copy).toJson());
    await store.addFolder("c1", "E:\\first");
    const before = await store.readLinkedFileAsync("c1", "D:\\repo\\docs/notes.md");
    copy = "D:\\repo\\docs/notes.md";
    await store.removeFolder("c1", "E:\\first");

    const after = await store.readLinkedFileAsync("c1", "D:\\repo\\docs/notes.md");
    links.openFile("docs/notes.md", linked, "D:\\repo");

    await Wait.until(() => expect(context.openedFiles).toEqual([copy]));
    expect([before?.path, after?.path]).toEqual([removed, copy]);
  });

  it("opens a relative link where Core finds it as it opens, though an earlier read found it in an extra folder before the main folder had it", async () => {
    const extra = "E:\\first\\docs\\notes.md";
    let copy = extra;
    context.answer(MethodName.LinkedFileRead, () => new LinkedFile("notes.md", "first/docs", "# Notes", SampleData.timestamp, copy).toJson());
    const before = await store.readLinkedFileAsync("c1", "D:\\repo\\docs/notes.md");
    copy = "D:\\repo\\docs/notes.md";

    links.openFile("docs/notes.md", linked, "D:\\repo");

    await Wait.until(() => expect(context.openedFiles).toEqual([copy]));
    expect(before?.path).toBe(extra);
  });

  it("shows a file a reply links to in the folder of the extra folder Core found it in, as Open does", async () => {
    const found = "E:\\first\\docs\\notes.md";
    context.answer(MethodName.LinkedFileRead, () => new LinkedFile("notes.md", "first/docs", "# Notes", SampleData.timestamp, found).toJson());

    links.showInFolder("D:\\repo\\docs/notes.md", linked.chatId);

    await Wait.until(() => expect(context.shownInFolder).toEqual([found]));
  });

  it("shows a file in its folder, and reports one it can't show unless its chat was deleted", async () => {
    const user = SampleData.userMessage;
    const other = new Message("m9", "c9", 0, user.author, null, MessageStatus.Completed, user.details, null, SampleData.timestamp, null, SampleData.timestamp);
    links.showInFolder("/repo/plan.md", user.chatId);
    await Wait.until(() => expect(context.shownInFolder).toEqual(["/repo/plan.md"]));
    context.showInFolderFailure = "Not shown";
    context.emit(EventName.ChatDeleted, new ChatIdParams("c1").toJson());
    await Wait.until(() => expect(store.isDeleted("c1")).toBe(true));

    links.showInFolder("/repo/gone.md", user.chatId);
    links.showInFolder("/repo/notes.md", other.chatId);

    await Wait.until(() => expect(context.shownNotices().map(t => t.text)).toEqual([Resources.formatShowInFolderFailed("notes.md")]));
    expect(context.shownInFolder).toEqual(["/repo/plan.md", "/repo/gone.md", "/repo/notes.md"]);
  });

  it("reports nothing when a file of a deleted chat can't be opened or shown", async () => {
    context.openFileFailure = "Not opened";
    context.showInFolderFailure = "Not shown";
    const user = SampleData.userMessage;
    const other = new Message("m9", "c9", 0, user.author, null, MessageStatus.Completed, user.details, null, SampleData.timestamp, null, SampleData.timestamp);
    context.emit(EventName.ChatDeleted, new ChatIdParams("c1").toJson());
    await Wait.until(() => expect(store.isDeleted("c1")).toBe(true));

    links.openFile("/elsewhere/plan.md", linked, null);
    links.openFile("/elsewhere/other.md", other, null);

    await Wait.until(() => expect(context.shownNotices().map(t => t.text)).toEqual([Resources.formatLinkedFileFailed("other.md")]));
    expect(context.shownInFolder).toEqual(["/elsewhere/plan.md", "/elsewhere/other.md"]);
  });
});
