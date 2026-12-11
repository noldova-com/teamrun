/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, signal, type WritableSignal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import { BranchPullRequest, BranchQuery, HostAccount, HostChanges, HostItem, HostPerson, HostReference, HostSignIn, ReferenceKind,
  ReferenceState } from "@noldova/git.hosting.protocol";
import { GitRemote, GitRepositoryScan, GitStatus, RemoteTransport, ScanEnd } from "@noldova/git.protocol";
import { GitLinkReferences } from "@noldova/git.window";
import { ChatWrittenFolders, CreatedPullRequest, CreatedPullRequestList } from "@noldova/teamrun.protocol";
import { LinkReference, LinkReferenceColor, LinkReferenceImage, LinkReferenceState } from "@noldova/ui.components.angular";

import { ChatPullRequestIconsComponent } from "../../../../src/app/components/chat-pull-request-icons/chat-pull-request-icons.component";
import { ChatPullRequests } from "../../../../src/app/services/chat-pull-requests";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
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
  let fixture: ComponentFixture<IconsHostComponent>;
  let pullRequests: Map<string, HostItem>;
  let created: CreatedPullRequest[];
  let releaseReferences: (() => void) | null;

  const itemOf = (repository: string, number: number, state: ReferenceState): HostItem =>
    new HostItem(new HostReference("git-github", "noldova-com", repository, number), ReferenceKind.PullRequest, state, `Change ${number}`,
      `https://github.com/noldova-com/${repository}/pull/${number}`, new HostPerson("dev", null, null), number,
      state === ReferenceState.Merged || state === ReferenceState.Closed ? number + 1 : null, 0, new HostChanges(1, 1, 1, "b", "main", "a".repeat(40)));
  const createdOf = (chatId: string, repository: string, number: number, branch: string): CreatedPullRequest =>
    new CreatedPullRequest(chatId, "github.com", `noldova-com/${repository}`, number, branch, `https://github.com/noldova-com/${repository}/pull/${number}`,
      "2026-12-11T08:00:00.000Z");
  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const groups = (): string[] => [...element().querySelectorAll(".group")].map(t => `${t.getAttribute("data-state") ?? ""} ${t.textContent.trim()}`.trim());
  const create = async (): Promise<void> => {
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }] });
    fixture = TestBed.createComponent(IconsHostComponent);
    await Wait.until(() => expect(ChatStoreService.of(context).loaded()).toBe(true));
    fixture.autoDetectChanges();
  };
  const openCards = (): HTMLElement => {
    const icons = element().querySelector<HTMLElement>(".icons");
    if (Object.isNull(icons))
      throw new Error("No pull request icons show.");
    icons.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    const cards = document.querySelector<HTMLElement>(".cards");
    if (Object.isNull(cards))
      throw new Error("The cards didn't open.");
    return cards;
  };

  beforeEach(() => {
    releaseReferences = null;
    pullRequests = new Map([["noldova-com/app:feature", itemOf("app", 7, ReferenceState.Open)],
      ["noldova-com/lib:fix", itemOf("lib", 3, ReferenceState.Merged)], ["noldova-com/web:page", itemOf("web", 4, ReferenceState.Open)],
      ["noldova-com/web:old", itemOf("web", 2, ReferenceState.Closed)]]);
    created = [createdOf("c1", "lib", 3, "fix"), createdOf("c2", "web", 4, "page"), createdOf("c2", "app", 7, "feature"), createdOf("c2", "web", 2, "old")];
    context = SampleData.createContext()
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
    fixture.destroy();
    releaseReferences?.();
    ChatPullRequests.release(context);
    ChatStoreService.release(context);
  });

  it("shows an icon for each state of the chats' pull requests, each pull request once, with its count above one, and says them all in its label", async () => {
    await create();

    await Wait.until(() => expect(groups()).toEqual(["Open 2", "Merged", "Closed"]));
    const icons = element().querySelector(".icons");
    expect(icons?.getAttribute("aria-label")).toBe("2 open pull requests, 1 merged pull request, 1 closed pull request");
    expect([...element().querySelectorAll<HTMLElement>(".icon")].every(t => t.style.maskImage.startsWith("url(") && t.style.backgroundColor !== "")).toBe(true);
    const cards = openCards();
    await Wait.until(() => expect(cards.querySelectorAll(".fallback")).toHaveLength(4));
  });

  it("follows the chats it's given, and shows nothing for a chat without pull requests", async () => {
    await create();
    await Wait.until(() => expect(groups()).toEqual(["Open 2", "Merged", "Closed"]));

    fixture.componentInstance.chatIds.set(["c1"]);
    await Wait.until(() => expect(groups()).toEqual(["Open", "Merged"]));
    fixture.componentInstance.chatIds.set(["c1"]);
    created = [];
    pullRequests.clear();
    fixture.componentInstance.chatIds.set(["c3"]);
    await Wait.until(() => expect(element().querySelector(".icons")).toBeNull());
  });

  it("opens a card for each pull request, the GitHub module's when it has one and otherwise its number and title, and each opens it", async () => {
    const references = signal(new LinkReference("noldova-com/app#7", "Pull request", new LinkReferenceImage("data:image/svg+xml,x"),
      { title: "Change 7", itemHref: "https://github.com/noldova-com/app/pull/7", state: new LinkReferenceState("Open",
        new LinkReferenceColor("#1a7f37", "#dafbe1"), new LinkReferenceColor("#3fb950", "#033a16")) }));
    releaseReferences = GitLinkReferences.provide({
      referencesFor: () => ({ find: (url: string) => url.endsWith("/app/pull/7") ? references : null })
    });
    await create();
    await Wait.until(() => expect(groups()).toEqual(["Open 2", "Merged", "Closed"]));

    const cards = openCards();
    await Wait.until(() => expect(cards.querySelectorAll("nol-teamrun-pull-request-card")).toHaveLength(4));
    expect(cards.getAttribute("aria-label")).toBe("Pull requests");
    expect(cards.querySelectorAll("nol-link-reference-card")).toHaveLength(1);
    expect([...cards.querySelectorAll(".fallback")].map(t => t.textContent.trim())).toEqual(["#4 Change 4", "#3 Change 3", "#2 Change 2"]);

    cards.querySelector<HTMLButtonElement>(".fallback")?.click();
    cards.querySelector<HTMLAnchorElement>("nol-link-reference-card a[href]")?.click();
    expect(context.links).toEqual(["https://github.com/noldova-com/web/pull/4", "https://github.com/noldova-com/app/pull/7"]);
  });
});
