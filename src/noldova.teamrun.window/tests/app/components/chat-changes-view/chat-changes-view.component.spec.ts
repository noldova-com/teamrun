/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import type { JsonValue } from "@noldova/context.json";
import { WindowPartTokens } from "@noldova/desktop.window";
import { BranchPullRequest, BranchQuery, CheckState, HostAccount, HostChanges, HostCheck, HostItem, HostPerson, HostReference, HostSignIn, ReferenceKind,
  ReferenceState, ReviewDecision } from "@noldova/git.hosting.protocol";
import { DiffTotals, GitChanged, GitDiffParams, GitRemote, GitRepositoryScan, GitStatus, RemoteTransport, ScanEnd } from "@noldova/git.protocol";
import { ChatWrittenFolders, CreatedPullRequest, CreatedPullRequestList } from "@noldova/teamrun.protocol";

import { ChatChangesViewComponent } from "../../../../src/app/components/chat-changes-view/chat-changes-view.component";
import { ChatPullRequests } from "../../../../src/app/services/chat-pull-requests";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("ChatChangesViewComponent", () => {
  const folder = SampleData.project.rootPath;
  const signedIn = HostSignIn.signedIn(new HostAccount("dev", null, null, ["repo"])).toJson();
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ChatChangesViewComponent>;
  let store: ChatStoreService;
  let pullRequests: Map<string, BranchPullRequest>;
  let created: CreatedPullRequest[];
  let totals: DiffTotals;
  let signIn: JsonValue;

  const itemOf = (repository: string, number: number, state: ReferenceState, changes: HostChanges | null): HostItem =>
    new HostItem(new HostReference("git-github", "noldova-com", repository, number), ReferenceKind.PullRequest, state, `Change ${number}`,
      `https://github.com/noldova-com/${repository}/pull/${number}`, new HostPerson("dev", null, null), 2,
      state === ReferenceState.Merged || state === ReferenceState.Closed ? 3 : null, 0, changes);
  const createdOf = (repository: string, number: number, branch: string, at: string): CreatedPullRequest =>
    new CreatedPullRequest("c1", "github.com", `noldova-com/${repository}`, number, branch, `https://github.com/noldova-com/${repository}/pull/${number}`, at);
  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const texts = (selector: string): string[] => [...element().querySelectorAll(selector)].map(t => t.textContent.trim().replace(/\s+/gu, " "));
  const rows = (selector: string): string[] => [...element().querySelectorAll(selector)].map(t => [...t.children].map(u => u.textContent.trim()).join(" | "));
  const create = async (): Promise<void> => {
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }] });
    fixture = TestBed.createComponent(ChatChangesViewComponent);
    store = ChatStoreService.of(context);
    fixture.autoDetectChanges();
    await Wait.until(() => expect(store.loaded()).toBe(true));
  };
  const showAsync = async (): Promise<void> => {
    await create();
    await store.conversationInView(SampleData.conversation.id);
  };

  beforeEach(() => {
    const failing = [new HostCheck("build", CheckState.Failed, null)];
    const counted = new HostChanges(12, 4, 3, "feature", "main", "a".repeat(40));
    pullRequests = new Map([
      ["noldova-com/app:feature", new BranchPullRequest(itemOf("app", 7, ReferenceState.Open, counted), failing, ReviewDecision.ChangesRequested)],
      ["noldova-com/lib:fix", new BranchPullRequest(itemOf("lib", 3, ReferenceState.Merged, HostChanges.uncounted("fix", "main", "b".repeat(40))), [])],
      ["noldova-com/web:page", new BranchPullRequest(itemOf("web", 5, ReferenceState.Open, HostChanges.uncounted("page", "main", "c".repeat(40))), [])],
      ["noldova-com/web:draft", new BranchPullRequest(itemOf("web", 6, ReferenceState.Draft, HostChanges.uncounted("draft", "main", "d".repeat(40))), [])]
    ]);
    created = [createdOf("lib", 3, "fix", "2026-12-11T08:00:00.000Z"), createdOf("web", 5, "page", "2026-12-11T08:01:00.000Z"),
      createdOf("web", 6, "draft", "2026-12-11T08:02:00.000Z")];
    totals = new DiffTotals(2, 9, 1);
    signIn = signedIn;
    context = SampleData.createContext()
      .answerModule("git.scanRepositories", () => new GitRepositoryScan(ScanEnd.Repository, [folder]).toJson())
      .answerModule("git.status", () => new GitStatus("feature", "a".repeat(40), null, [], false, "f", null,
        new GitRemote("origin", "github.com", "noldova-com/app", RemoteTransport.Https)).toJson())
      .answerModule("git.diffTotals", t => {
        expect(GitDiffParams.fromJson(t).folder).toBe(folder);
        return totals.toJson();
      })
      .answerModule("git-github.readSignIn", () => signIn)
      .answerModule("git-github.readBranchPullRequest", t => {
        const query = BranchQuery.fromJson(t);
        return (pullRequests.get(`${query.path}:${query.branch}`) ?? new BranchPullRequest(null, [])).toJson();
      })
      .answerModule("teamrun.chatWrittenFolders", () => new ChatWrittenFolders([]).toJson())
      .answerModule("teamrun.createdPullRequestList", () => new CreatedPullRequestList(created).toJson());
    context.changeDependency("git", true);
    context.changeDependency("git-github", true);
  });

  afterEach(() => {
    fixture.destroy();
    ChatPullRequests.release(context);
    ChatStoreService.release(context);
  });

  it("says no chat is open until one is shown", async () => {
    await create();

    expect(texts(".note")).toEqual(["No chat open."]);
  });

  it("lists the shown chat's pull requests with checks, review and lines, opens one on a click and shows its repository's uncommitted lines", async () => {
    await showAsync();

    await Wait.until(() => expect(texts(".title")).toEqual(["#7 Change 7", "#5 Change 5", "#6 Change 6", "#3 Change 3"]));
    expect(rows(".pull-request .meta")).toEqual(["CI failed | Changes requested | +12 −4", "Waiting for review", "Draft", "Merged"]);
    expect([...element().querySelectorAll(".pull-request")].map(t => t.getAttribute("data-state")))
      .toEqual([ReferenceState.Open, ReferenceState.Open, ReferenceState.Draft, ReferenceState.Merged]);
    expect(element().querySelector<HTMLElement>(".pull-request .icon")?.style.maskImage).toContain("url(");
    await Wait.until(() => expect(rows(".repository")).toEqual(["repo | 2 files, +9 −1"]));

    element().querySelector<HTMLButtonElement>(".pull-request")?.click();
    expect(context.links).toEqual(["https://github.com/noldova-com/app/pull/7"]);
  });

  it("reads the uncommitted lines again when Git says the repository changed, and says when they can't be read", async () => {
    await showAsync();
    await Wait.until(() => expect(rows(".repository")).toEqual(["repo | 2 files, +9 −1"]));

    totals = new DiffTotals(1, 2, 0);
    context.emitModule("git.changed", new GitChanged("D:\\other").toJson());
    context.emitModule("git.changed", new GitChanged(folder).toJson());
    await Wait.until(() => expect(rows(".repository")).toEqual(["repo | 1 file, +2 −0"]));

    context.emitModule("git.changed", new GitChanged(folder).toJson());
    totals = new DiffTotals(0, 0, 0);
    context.emitModule("git.changed", new GitChanged(folder).toJson());
    await Wait.until(() => expect(rows(".repository")).toEqual(["repo | No uncommitted changes"]));

    context.answerModule("git.diffTotals", () => {
      throw new Error("Git failed.");
    });
    context.emitModule("git.changed", new GitChanged(folder).toJson());
    await Wait.until(() => expect(rows(".repository")).toEqual(["repo | Couldn't read the changes"]));
    expect(context.lines.some(t => t.includes("Git failed."))).toBe(true);
  });

  it("keeps the newest uncommitted lines when an older read ends later, and says why a read failed without an error", async () => {
    await showAsync();
    await Wait.until(() => expect(rows(".repository")).toEqual(["repo | 2 files, +9 −1"]));
    let answer: (value: JsonValue) => void = () => undefined;
    const reads = (): number => context.requests.filter(t => t.method === "git.diffTotals").length;
    context.answerModule("git.diffTotals", () => new Promise<JsonValue>(resolve => {
      answer = resolve;
    }));
    context.emitModule("git.changed", new GitChanged(folder).toJson());
    await Wait.until(() => expect(reads()).toBe(2));

    context.answerModule("git.diffTotals", () => Promise.reject("Git is busy."));
    context.emitModule("git.changed", new GitChanged(folder).toJson());
    await Wait.until(() => expect(rows(".repository")).toEqual(["repo | Couldn't read the changes"]));
    answer(new DiffTotals(1, 2, 0).toJson());
    expect(context.lines.some(t => t.includes("Git is busy."))).toBe(true);
  });

  it("says when the chat has no pull request, when GitHub is signed out or its module is missing, and when the pull requests can't be read", async () => {
    pullRequests.clear();
    created = [];
    await showAsync();
    await Wait.until(() => expect(texts(".group .note")).toEqual(["This chat hasn't opened or touched a pull request."]));

    signIn = HostSignIn.signedOut().toJson();
    context.emitModule("git-github.signInChanged", signIn);
    await Wait.until(() => expect(texts(".group .note")[0]).toBe("Sign in to GitHub to see pull requests"));

    context.changeDependency("git-github", false);
    await Wait.until(() => expect(texts(".group .note")[0]).toBe("The GitHub module isn't installed, so pull requests don't show."));

    context.answerModule("git-github.readSignIn", () => {
      throw new Error("GitHub can't be reached.");
    });
    context.changeDependency("git-github", true);
    await Wait.until(() => expect(texts(".group .note")[0]).toBe("GitHub can't be reached."));
  });

  it("says when no folder of the chat is in a Git repository", async () => {
    context.answerModule("git.scanRepositories", () => new GitRepositoryScan(ScanEnd.Complete, []).toJson());
    created = [];
    await showAsync();

    await Wait.until(() => expect(texts(".group .note")).toEqual(["This chat hasn't opened or touched a pull request.",
      "No Git repository in this chat's folders."]));
  });
});
