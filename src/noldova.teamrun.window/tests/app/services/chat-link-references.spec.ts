/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, signal } from "@angular/core";

import "@noldova/context.core";
import { GitLinkReferences } from "@noldova/git.window";
import { type ILinkReferenceSource, LinkReference, LinkReferenceImage, LinkReferenceMatch } from "@noldova/ui.components.angular";

import { ChatLinkReferences } from "../../../src/app/services/chat-link-references";
import { FakeGitLinkReferences } from "../../fixtures/fake-git-link-references.fixture";
import { FakeLinkReferenceSource } from "../../fixtures/fake-link-reference-source.fixture";

class FileSource implements ILinkReferenceSource {
  public static readonly notes: LinkReference = new LinkReference("notes.md", "File", new LinkReferenceImage("data:image/svg+xml,%3Csvg/%3E"));

  public find(url: string): Signal<LinkReference | null> | null {
    return url === "notes.md" ? signal(FileSource.notes) : null;
  }
}

describe("ChatLinkReferences", () => {
  const pullUrl = "https://code.example/octocat/hello-world/pull/42";
  const pull = new LinkReference("octocat/hello-world#42", "Pull request", new LinkReferenceImage("data:image/svg+xml,%3Csvg/%3E"));
  it("gives Git's own source when the chat has no file references, and none without either", () => {
    const git = new FakeLinkReferenceSource();
    const withdraw = GitLinkReferences.provide(new FakeGitLinkReferences(git));
    const withGit = ChatLinkReferences.of(signal("D:\\repo"))();
    withdraw();

    expect([withGit === git, ChatLinkReferences.of(signal(null))()]).toEqual([true, null]);
  });

  it("finds a link in Git's references first, then in the chat's files, and marks text only through the sources that do", () => {
    const withdraw = GitLinkReferences.provide(new FakeGitLinkReferences(new FakeLinkReferenceSource(new Map([[pullUrl, pull]]), new Map([["#42", pullUrl]]))));
    const both = ChatLinkReferences.of(signal("D:\\repo"), signal(new FileSource()))();
    withdraw();

    expect([both?.find(pullUrl, pullUrl)?.(), both?.find("notes.md", "notes.md")?.(), both?.find("other.md", "other.md")])
      .toEqual([pull, FileSource.notes, null]);
    expect(both?.findText?.("See #42.")).toEqual([new LinkReferenceMatch(4, 3, pullUrl)]);
  });

  it("finds a chat's files alone when no hosting module gives link references", () => {
    const files = ChatLinkReferences.of(signal("D:\\repo"), signal(new FileSource()))();

    expect([files?.find("notes.md", "notes.md")?.(), files?.findText?.("See #42.")]).toEqual([FileSource.notes, []]);
  });
});
