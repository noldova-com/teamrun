/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */


import type { JsonValue } from "@noldova/context.json";
import { BranchPullRequest, BranchQuery, CheckState, HostAccount, HostChanges, HostCheck, HostSignIn, ReferenceState,
  ReviewDecision } from "@noldova/git.hosting.protocol";
import { DiffTotals, GitChanged, GitDiffParams, GitRemote, GitRepositoryScan, GitStatus, RemoteTransport, ScanEnd } from "@noldova/git.protocol";
import { ChatWrittenFolders, type CreatedPullRequest, CreatedPullRequestList } from "@noldova/teamrun.protocol";

import { ChatChangesViewComponent } from "../../../../src/app/components/chat-changes-view/chat-changes-view.component";
import { ChatPullRequests } from "../../../../src/app/services/chat-pull-requests";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { PullRequestSamples } from "../../../fixtures/pull-request-samples.fixture";
import { PullRequestViewPage } from "../../../fixtures/pull-request-view-page.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { UnhandledRejections } from "../../../fixtures/unhandled-rejections.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("ChatChangesViewComponent", () => {
  const folder = SampleData.project.rootPath;
  const signedIn = HostSignIn.signedIn(new HostAccount("dev", null, null, ["repo"])).toJson();
  let context: FakeWindowPartContext;
  let page: PullRequestViewPage<ChatChangesViewComponent> | null;
  let pullRequests: Map<string, BranchPullRequest>;
  let created: CreatedPullRequest[];
  let totals: DiffTotals;
  let signIn: JsonValue;

  beforeEach(() => {
    page = null;
    const failing = [new HostCheck("build", CheckState.Failed, null)];
    const counted = new HostChanges(12, 4, 3, "feature", "main", "a".repeat(40));
    pullRequests = new Map([
      ["noldova-com/app:feature", new BranchPullRequest(PullRequestSamples.item("app", 7, ReferenceState.Open, 2, counted), failing,
        ReviewDecision.ChangesRequested)],
      ["noldova-com/lib:fix", new BranchPullRequest(PullRequestSamples.item("lib", 3, ReferenceState.Merged, 2, HostChanges.uncounted("fix", "main",
        "b".repeat(40))), [])],
      ["noldova-com/web:page", new BranchPullRequest(PullRequestSamples.item("web", 5, ReferenceState.Open, 2, HostChanges.uncounted("page", "main",
        "c".repeat(40))), [])],
      ["noldova-com/web:draft", new BranchPullRequest(PullRequestSamples.item("web", 6, ReferenceState.Draft, 2, HostChanges.uncounted("draft", "main",
        "d".repeat(40))), [])]
    ]);
    created = [PullRequestSamples.created("c1", "lib", 3, "fix", "2026-12-11T08:00:00.000Z"), PullRequestSamples.created("c1", "web", 5, "page",
      "2026-12-11T08:01:00.000Z"), PullRequestSamples.created("c1", "web", 6, "draft", "2026-12-11T08:02:00.000Z")];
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
    page?.fixture.destroy();
    ChatPullRequests.release(context);
    ChatStoreService.release(context);
  });

  it("says no chat is open until one is shown", async () => {
    page = await PullRequestViewPage.renderAsync(ChatChangesViewComponent, context);

    expect(page.texts(".note")).toEqual(["No chat open."]);
  });

  it("lists the shown chat's pull requests with checks, review and lines, opens one on a click and shows its repository's uncommitted lines", async () => {
    const shown = await PullRequestViewPage.renderAsync(ChatChangesViewComponent, context);
    page = shown;
    await ChatStoreService.of(context).conversationInView(SampleData.conversation.id);

    await Wait.until(() => expect(shown.texts(".title")).toEqual(["#7 Change 7", "#5 Change 5", "#6 Change 6", "#3 Change 3"]));
    expect(shown.rows(".pull-request .meta")).toEqual(["CI failed | Changes requested | +12 −4", "Waiting for review", "Draft", "Merged"]);
    expect([...shown.element.querySelectorAll(".pull-request")].map(t => t.getAttribute("data-state")))
      .toEqual([ReferenceState.Open, ReferenceState.Open, ReferenceState.Draft, ReferenceState.Merged]);
    expect(shown.element.querySelector<HTMLElement>(".pull-request .icon")?.style.maskImage).toContain("url(");
    await Wait.until(() => expect(shown.rows(".repository")).toEqual(["repo | 2 files, +9 −1"]));

    shown.element.querySelector<HTMLButtonElement>(".pull-request")?.click();
    expect(context.links).toEqual(["https://github.com/noldova-com/app/pull/7"]);
  });

  it("shows no line counts for a pull request and a repository whose changed files have no lines", async () => {
    pullRequests.set("noldova-com/app:feature", new BranchPullRequest(PullRequestSamples.item("app", 7, ReferenceState.Open, 2,
      new HostChanges(0, 0, 1, "feature", "main", "a".repeat(40))), []));
    totals = new DiffTotals(1, 0, 0);
    const shown = await PullRequestViewPage.renderAsync(ChatChangesViewComponent, context);
    page = shown;
    await ChatStoreService.of(context).conversationInView(SampleData.conversation.id);

    await Wait.until(() => expect([shown.texts(".title")[0], shown.rows(".repository")]).toEqual(["#7 Change 7", ["repo | 1 file"]]));
    expect(shown.rows(".pull-request .meta")[0]).toBe("Waiting for review");
  });

  it("reads the uncommitted lines again when Git says the repository changed, and says when they can't be read", async () => {
    const shown = await PullRequestViewPage.renderAsync(ChatChangesViewComponent, context);
    page = shown;
    await ChatStoreService.of(context).conversationInView(SampleData.conversation.id);
    await Wait.until(() => expect(shown.rows(".repository")).toEqual(["repo | 2 files, +9 −1"]));

    totals = new DiffTotals(1, 2, 0);
    context.emitModule("git.changed", new GitChanged("D:\\other").toJson());
    context.emitModule("git.changed", new GitChanged(folder).toJson());
    await Wait.until(() => expect(shown.rows(".repository")).toEqual(["repo | 1 file, +2 −0"]));

    context.emitModule("git.changed", new GitChanged(folder).toJson());
    totals = new DiffTotals(0, 0, 0);
    context.emitModule("git.changed", new GitChanged(folder).toJson());
    await Wait.until(() => expect(shown.rows(".repository")).toEqual(["repo | No uncommitted changes"]));

    context.answerModule("git.diffTotals", () => {
      throw PullRequestSamples.failure("Git failed.");
    });
    context.emitModule("git.changed", new GitChanged(folder).toJson());
    await Wait.until(() => expect(shown.rows(".repository")).toEqual(["repo | Couldn't read the changes"]));
    expect(context.lines.some(t => t.includes("Git failed."))).toBe(true);
  });

  it("keeps the newest uncommitted lines when an older read ends later", async () => {
    const shown = await PullRequestViewPage.renderAsync(ChatChangesViewComponent, context);
    page = shown;
    await ChatStoreService.of(context).conversationInView(SampleData.conversation.id);
    await Wait.until(() => expect(shown.rows(".repository")).toEqual(["repo | 2 files, +9 −1"]));
    const answer = new DeferredResponse();
    context.answerModule("git.diffTotals", () => answer.promise);
    context.emitModule("git.changed", new GitChanged(folder).toJson());
    await Wait.until(() => expect(context.requestCount("git.diffTotals")).toBe(2));

    context.answerModule("git.diffTotals", () => new DiffTotals(3, 4, 5).toJson());
    context.emitModule("git.changed", new GitChanged(folder).toJson());
    await Wait.until(() => expect(shown.rows(".repository")).toEqual(["repo | 3 files, +4 −5"]));
    answer.resolve(new DiffTotals(1, 2, 0).toJson());
    await answer.promise;
    expect(shown.rows(".repository")).toEqual(["repo | 3 files, +4 −5"]);
  });

  it("passes on a failure of the uncommitted lines that isn't a read's", async () => {
    const failures = UnhandledRejections.catch();
    try {
      context.answerModule("git.diffTotals", () => Promise.reject(new TypeError("diffTotals is not a function")));
      page = await PullRequestViewPage.renderAsync(ChatChangesViewComponent, context);
      await ChatStoreService.of(context).conversationInView(SampleData.conversation.id);

      await Wait.until(() => expect(failures.reasons.map(t => t instanceof TypeError)).toEqual([true]));
    }
    finally {
      failures.stop();
    }
  });

  it("says when the chat has no pull request, when GitHub is signed out or a module is missing, and when the pull requests can't be read", async () => {
    pullRequests.clear();
    created = [];
    const shown = await PullRequestViewPage.renderAsync(ChatChangesViewComponent, context);
    page = shown;
    await ChatStoreService.of(context).conversationInView(SampleData.conversation.id);
    await Wait.until(() => expect(shown.texts(".group .note")).toEqual(["This chat hasn't opened or touched a pull request."]));

    signIn = HostSignIn.signedOut().toJson();
    context.emitModule("git-github.signInChanged", signIn);
    await Wait.until(() => expect(shown.texts(".group .note")[0]).toBe("Sign in to GitHub to see pull requests"));

    context.changeDependency("git-github", false);
    await Wait.until(() => expect(shown.texts(".group .note")[0]).toBe("The GitHub module isn't installed, so pull requests don't show."));

    context.answerModule("git-github.readSignIn", () => {
      throw PullRequestSamples.failure("GitHub can't be reached.");
    });
    context.changeDependency("git-github", true);
    await Wait.until(() => expect(shown.texts(".group .note")[0]).toBe("GitHub can't be reached."));
  });

  it("says a read failed under the pull requests it could read", async () => {
    context.answerModule("git-github.readBranchPullRequest", t => {
      const query = BranchQuery.fromJson(t);
      if (query.branch === "feature")
        throw PullRequestSamples.failure("GitHub's rate limit is used up.");
      return (pullRequests.get(`${query.path}:${query.branch}`) ?? new BranchPullRequest(null, [])).toJson();
    });
    const shown = await PullRequestViewPage.renderAsync(ChatChangesViewComponent, context);
    page = shown;
    await ChatStoreService.of(context).conversationInView(SampleData.conversation.id);

    await Wait.until(() => expect(shown.texts(".title")).toEqual(["#5 Change 5", "#6 Change 6", "#3 Change 3"]));
    expect(shown.texts(".group .note")).toEqual(["Couldn't read the pull request of noldova-com/app feature: GitHub's rate limit is used up."]);
  });

  it("says when no folder of the chat is in a Git repository, and not when its folders couldn't be read", async () => {
    context.answerModule("git.scanRepositories", () => new GitRepositoryScan(ScanEnd.Complete, []).toJson());
    created = [];
    const shown = await PullRequestViewPage.renderAsync(ChatChangesViewComponent, context);
    page = shown;
    await ChatStoreService.of(context).conversationInView(SampleData.conversation.id);

    await Wait.until(() => expect(shown.texts(".group .note")).toEqual(["This chat hasn't opened or touched a pull request.",
      "No Git repository in this chat's folders."]));

    context.answerModule("git.scanRepositories", () => {
      throw PullRequestSamples.failure("The folder is gone.");
    });
    context.changeDependency("git", true);
    await Wait.until(() => expect(shown.texts(".group .note")).toEqual([`Couldn't read the Git repository of ${folder}: The folder is gone.`]));
  });
});
