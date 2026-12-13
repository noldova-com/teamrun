/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import { LinkedFile, LinkedFileReadParams, MethodName } from "@noldova/teamrun.protocol";

import { FolderShowLabel } from "../../../src/app/models/folder-show-label";
import { ChatFileReferences } from "../../../src/app/services/chat-file-references";
import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import type { FakeWindowPartContext } from "../../fixtures/fake-window-part-context.fixture";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { Wait } from "../../fixtures/wait.fixture";

describe("ChatFileReferences", () => {
  const root = SampleData.project.rootPath;
  const architecture = new LinkedFile("ARCHITECTURE.md", "repo/documents", "\n# Architecture\n\nThe app has three parts.", "2026-12-09T15:30:00.000Z",
    "D:\\repo\\documents/ARCHITECTURE.md");
  let context: FakeWindowPartContext;
  let store: ChatStoreService;
  let files: ChatFileReferences;

  beforeEach(async () => {
    context = SampleData.createContext();
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, ChatStoreService.provider] });
    store = TestBed.inject(ChatStoreService);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    files = new ChatFileReferences(store, "c1", root);
  });

  afterEach(() => ChatStoreService.release(context));

  it("resolves a relative link, a file address and an absolute path to a file's path, and no web address or broken escape", () => {
    const paths = ["documents/ARCHITECTURE.md", "file:///D:/repo/notes.md", "E:\\other\\notes.md", "https://example.com/a.md", "docs/%E0.md"];

    expect(paths.map(t => ChatFileReferences.pathOf(t, root)))
      .toEqual(["D:\\repo\\documents/ARCHITECTURE.md", "D:/repo/notes.md", "E:\\other\\notes.md", null, null]);
  });

  it("finds a file link as being read, then as the file's reference with its name, folder, lines from the first with text, time, link,"
    + " and the folder's link and tooltip", async () => {
    context.answer(MethodName.LinkedFileRead, () => architecture.toJson());

    const found = files.find("documents/ARCHITECTURE.md");
    const reading = found?.();
    await Wait.until(() => expect(found?.()).not.toBeNull());
    const reference = found?.();

    expect(reading).toBeNull();
    expect([reference?.reference, reference?.kind, reference?.title, reference?.location, reference?.excerpt, reference?.time?.toISOString(),
      reference?.itemHref, reference?.locationHref, reference?.locationTooltip, reference?.state?.label])
      .toEqual(["repo/documents", "File", "ARCHITECTURE.md", "repo/documents", "# Architecture\n\nThe app has three parts.", "2026-12-09T15:30:00.000Z",
      "documents/ARCHITECTURE.md", "D:\\repo\\documents", FolderShowLabel.of(navigator.platform), "File"]);
    expect(context.requests.filter(t => t.method === "teamrun.linkedFileRead").map(t => LinkedFileReadParams.fromJson(t.parameters).path))
      .toEqual(["D:\\repo\\documents/ARCHITECTURE.md"]);
  });

  it("reads a file link again once the chat's folders change, so its reference names where the file is now", async () => {
    let folder = "first/documents";
    context.answer(MethodName.ChatFolderAdd, () => SampleData.conversation.withExtraFolders(["E:\\first"], SampleData.timestamp).toJson())
      .answer(MethodName.ChatFolderRemove, () => SampleData.conversation.withExtraFolders([], SampleData.timestamp).toJson())
      .answer(MethodName.LinkedFileRead, u => new LinkedFile("ARCHITECTURE.md", folder, "# Architecture", "2026-12-09T15:30:00.000Z",
        LinkedFileReadParams.fromJson(u).path).toJson());
    await store.addFolder("c1", "E:\\first");
    const before = files.find("documents/ARCHITECTURE.md");
    await Wait.until(() => expect(before?.()?.reference).toBe("first/documents"));
    folder = "repo/documents";
    await store.removeFolder("c1", "E:\\first");

    const after = files.find("documents/ARCHITECTURE.md");

    await Wait.until(() => expect(after?.()?.reference).toBe("repo/documents"));
    expect(context.requests.filter(t => t.method === "teamrun.linkedFileRead")).toHaveLength(2);
  });

  it("names a file at a drive's top by its name alone, with no place, folder tooltip or lines for a file with no text, and reads a link once", async () => {
    context.answer(MethodName.LinkedFileRead, u => new LinkedFile("blank.txt", "", null, "2026-12-09T15:30:00.000Z",
      LinkedFileReadParams.fromJson(u).path).toJson());

    const found = files.find("D:\\blank.txt");
    await Wait.until(() => expect(found?.()).not.toBeNull());
    const again = new ChatFileReferences(store, "c1", root).find("D:\\blank.txt");
    await Wait.until(() => expect(again?.()).not.toBeNull());

    expect([found?.()?.reference, found?.()?.title, found?.()?.location, found?.()?.locationHref, found?.()?.locationTooltip, found?.()?.excerpt,
      files.find("D:\\blank.txt") === found, context.requests.filter(t => t.method === "teamrun.linkedFileRead").length])
      .toEqual(["blank.txt", null, null, null, null, null, true, 1]);
  });

  it("gives no folder link or tooltip for a folder whose path has a percent sign, which a link's address would read as an escape", async () => {
    context.answer(MethodName.LinkedFileRead, u => new LinkedFile("notes.md", "repo/100%", "# Notes", "2026-12-09T15:30:00.000Z",
      LinkedFileReadParams.fromJson(u).path).toJson());

    const found = files.find("100%25/notes.md");
    await Wait.until(() => expect(found?.()).not.toBeNull());
    const read = context.requests.filter(t => t.method === "teamrun.linkedFileRead").map(t => LinkedFileReadParams.fromJson(t.parameters).path);

    expect([found?.()?.location, found?.()?.locationHref, found?.()?.locationTooltip, read]).toEqual(["repo/100%", null, null, ["D:\\repo\\100%/notes.md"]]);
  });

  it("leaves a web address to the other sources and a file Core can't read as a plain link, and reads it again for a message shown anew", async () => {
    const found = files.find("gone.md");
    await store.readLinkedFileAsync("c1", "D:\\repo\\gone.md");
    const reads = context.requests.filter(t => t.method === "teamrun.linkedFileRead").length;
    context.answer(MethodName.LinkedFileRead, u => new LinkedFile("gone.md", "repo", "# Back", "2026-12-09T15:30:00.000Z",
      LinkedFileReadParams.fromJson(u).path).toJson());
    const again = new ChatFileReferences(store, "c1", root).find("gone.md");
    await Wait.until(() => expect(again?.()).not.toBeNull());

    const readsAgain = context.requests.filter(t => t.method === "teamrun.linkedFileRead").length;

    expect([files.find("https://example.com/a.md"), found?.(), reads, again?.()?.title, readsAgain]).toEqual([null, null, 1, "gone.md", 2]);
  });
});
