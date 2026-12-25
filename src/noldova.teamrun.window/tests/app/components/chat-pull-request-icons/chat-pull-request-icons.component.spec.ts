/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import { Component, signal, type WritableSignal } from "@angular/core";
import { BranchPullRequest, BranchQuery, HostAccount, type HostItem, HostSignIn, ReferenceState } from "@noldova/git.hosting.protocol";
import { GitRemote, GitRepositoryScan, GitStatus, RemoteTransport, ScanEnd } from "@noldova/git.protocol";
import { GitLinkReferences } from "@noldova/git.window";
import { ChatWrittenFolders, type CreatedPullRequest, CreatedPullRequestList } from "@noldova/teamrun.protocol";
import { LinkReference, LinkReferenceColor, LinkReferenceImage, LinkReferenceState } from "@noldova/ui.components.angular";

import { ChatPullRequestIconsComponent } from "../../../../src/app/components/chat-pull-request-icons/chat-pull-request-icons.component";
import { ChatPullRequests } from "../../../../src/app/services/chat-pull-requests";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { FakeGitLinkReferences } from "../../../fixtures/fake-git-link-references.fixture";
import { FakeLinkReferenceSource } from "../../../fixtures/fake-link-reference-source.fixture";
import { PullRequestBatches } from "../../../fixtures/pull-request-batches.fixture";
import { PullRequestSamples } from "../../../fixtures/pull-request-samples.fixture";
import { PullRequestViewPage } from "../../../fixtures/pull-request-view-page.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

@Component({
  imports: [ChatPullRequestIconsComponent],
  template: "<nol-teamrun-chat-pull-request-icons [chatIds]=\"chatIds()\" />"
})
class IconsHostComponent {
  public readonly chatIds: WritableSignal<readonly string[]> = signal(["c1", "c2"]);
}

describe("ChatPullRequestIconsComponent", () => {
  const signedIn = HostSignIn.signedIn(new HostAccount("dev", null, null, ["repo"])).toJson();
  let context: FakeWindowPartContext;
  let page: PullRequestViewPage<IconsHostComponent> | null;
  let pullRequests: Map<string, HostItem>;
  let created: CreatedPullRequest[];
  let releaseReferences: (() => void) | null;

  beforeEach(() => {
    page = null;
    releaseReferences = null;
    pullRequests = new Map([["noldova-com/app:feature", PullRequestSamples.item("app", 7, ReferenceState.Open)],
      ["noldova-com/lib:fix", PullRequestSamples.item("lib", 3, ReferenceState.Merged)], ["noldova-com/web:page", PullRequestSamples.item("web", 4,
        ReferenceState.Open)], ["noldova-com/web:old", PullRequestSamples.item("web", 2, ReferenceState.Closed)]]);
    created = [PullRequestSamples.created("c1", "lib", 3, "fix"), PullRequestSamples.created("c2", "web", 4, "page"),
      PullRequestSamples.created("c2", "app", 7, "feature"), PullRequestSamples.created("c2", "web", 2, "old")];
    context = PullRequestBatches.serve(SampleData.createContext())
      .answerModule("git.scanRepositories", () => new GitRepositoryScan(ScanEnd.Repository, [SampleData.project.rootPath]).toJson())
      .answerModule("git.status", () => new GitStatus("feature", "a".repeat(40), null, [], false, "f", null,
        new GitRemote("origin", "github.com", "noldova-com/app", RemoteTransport.Https)).toJson())
      .answerModule("git-github.readSignIn", () => signedIn)
      .answerModule("git-github.readBranchPullRequest", t => {
        const query = BranchQuery.fromJson(t);
        return new BranchPullRequest(pullRequests.get(`${query.path}:${query.branch}`) ?? null, []).toJson();
      })
      .answerModule("teamrun.chatWrittenFolders", () => new ChatWrittenFolders([]).toJson())
      .answerModule("teamrun.createdPullRequestList", () => new CreatedPullRequestList(created).toJson());
    context.changeDependency("git", true);
    context.changeDependency("git-github", true);
  });

  afterEach(() => {
    page?.fixture.destroy();
    releaseReferences?.();
    ChatPullRequests.release(context);
    ChatStoreService.release(context);
  });

  it("shows an icon for each state of the chats' pull requests, each pull request once, with its count above one, and says them all in its label", async () => {
    const shown = await PullRequestViewPage.renderAsync(IconsHostComponent, context);
    page = shown;

    await Wait.until(() => expect(shown.groups()).toEqual(["Open 2", "Merged", "Closed"]));
    expect(shown.element.querySelector(".icons")?.getAttribute("aria-label")).toBe("2 open pull requests, 1 merged pull request, 1 closed pull request");
    expect([...shown.element.querySelectorAll<HTMLElement>(".icon")].every(t => t.style.maskImage.startsWith("url(") && t.style.backgroundColor !== ""))
      .toBe(true);
    const cards = shown.openCards();
    await Wait.until(() => expect(cards.querySelectorAll(".fallback")).toHaveLength(4));
  });

  it("shows an icon for a pull request from a fork", async () => {
    created = [PullRequestSamples.created("c1", "lib", 3, "dev/lib:fix")];
    pullRequests.clear();
    context.answerModule("git-github.readReference", () => PullRequestSamples.item("lib", 3, ReferenceState.Open).toJson());
    const shown = await PullRequestViewPage.renderAsync(IconsHostComponent, context);
    page = shown;

    await Wait.until(() => expect(shown.groups()).toEqual(["Open"]));
  });

  it("follows the chats it's given, and shows nothing for a chat without pull requests", async () => {
    const shown = await PullRequestViewPage.renderAsync(IconsHostComponent, context);
    page = shown;
    await Wait.until(() => expect(shown.groups()).toEqual(["Open 2", "Merged", "Closed"]));

    shown.fixture.componentInstance.chatIds.set(["c1"]);
    await Wait.until(() => expect(shown.groups()).toEqual(["Open", "Merged"]));
    shown.fixture.componentInstance.chatIds.set(["c1"]);
    created = [];
    pullRequests.clear();
    shown.fixture.componentInstance.chatIds.set(["c3"]);
    await Wait.until(() => expect(shown.element.querySelector(".icons")).toBeNull());
  });

  it("opens a card for each pull request, the GitHub module's when it has one and otherwise its number and title, and each opens it", async () => {
    const reference = new LinkReference("noldova-com/app#7", "Pull request", new LinkReferenceImage("data:image/svg+xml,x"),
      { title: "Change 7", itemHref: "https://github.com/noldova-com/app/pull/7", state: new LinkReferenceState("Open",
        new LinkReferenceColor("#1a7f37", "#dafbe1"), new LinkReferenceColor("#3fb950", "#033a16")) });
    releaseReferences = GitLinkReferences.provide(new FakeGitLinkReferences(new FakeLinkReferenceSource(new Map([
      ["https://github.com/noldova-com/app/pull/7", reference]]))));
    const shown = await PullRequestViewPage.renderAsync(IconsHostComponent, context);
    page = shown;
    await Wait.until(() => expect(shown.groups()).toEqual(["Open 2", "Merged", "Closed"]));

    const cards = shown.openCards();
    await Wait.until(() => expect(cards.querySelectorAll("nol-teamrun-pull-request-card")).toHaveLength(4));
    expect(cards.getAttribute("aria-label")).toBe("Pull requests");
    expect(cards.querySelectorAll("nol-link-reference-card")).toHaveLength(1);
    expect([...cards.querySelectorAll(".fallback")].map(t => t.textContent.trim())).toEqual(["#4 Change 4", "#3 Change 3", "#2 Change 2"]);

    cards.querySelector<HTMLButtonElement>(".fallback")?.click();
    cards.querySelector<HTMLAnchorElement>("nol-link-reference-card a[href]")?.click();
    expect(context.links).toEqual(["https://github.com/noldova-com/web/pull/4", "https://github.com/noldova-com/app/pull/7"]);
  });
});
