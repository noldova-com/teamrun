/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, signal } from "@angular/core";
import type { JsonValue } from "@noldova/context.json";
import { BranchPullRequest, BranchQuery, CheckState, HostAccount, HostChanges, HostCheck, HostReference, HostSignIn, MergeMethod, PullRequestAction,
  PullRequestActionAnswer, PullRequestActionOutcome, PullRequestActions, PullRequestBlock, PullRequestHeadsQuery, ReferenceState,
  ReviewDecision } from "@noldova/git.hosting.protocol";
import { DiffTotals, GitChanged, GitDiffParams, GitFolderParams, GitRemote, GitRepositoryScan, GitStatus, RemoteTransport, ScanEnd } from "@noldova/git.protocol";
import { ChatMember, ChatWrittenFolders, type CreatedPullRequest, CreatedPullRequestList, EventName, Harness, MethodName, PullRequestsMatch,
  PushedRepository, Teammate, TeammateIdParams, type TeammateIssue, TeammateIssueGiveParams, TeammateIssueList, type TeammatePullRequest,
  TeammatePullRequestList } from "@noldova/teamrun.protocol";
import { ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";

import { WorkViewComponent } from "../../../../src/app/components/work-view/work-view.component";
import { WorkScope } from "../../../../src/app/enums/work-scope";
import { ChatPullRequests } from "../../../../src/app/services/chat-pull-requests";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import type { PullRequestActing } from "../../../../src/app/services/pull-request-acting";
import { PullRequestActings } from "../../../../src/app/services/pull-request-actings";
import { PullRequestWatch } from "../../../../src/app/services/pull-request-watch";
import { PushedPullRequests } from "../../../../src/app/services/pushed-pull-requests";
import { TeammateOpenPullRequests } from "../../../../src/app/services/teammate-open-pull-requests";
import { WorkPanelState } from "../../../../src/app/services/work-panel-state";
import { Resources } from "../../../../src/resources";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import { EmulatedMediaFixture } from "../../../fixtures/emulated-media.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { Listed } from "../../../fixtures/listed.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { PointedRow } from "../../../fixtures/pointed-row.fixture";
import { PullRequestBatches } from "../../../fixtures/pull-request-batches.fixture";
import { PullRequestSamples } from "../../../fixtures/pull-request-samples.fixture";
import { PullRequestViewPage } from "../../../fixtures/pull-request-view-page.fixture";
import { RanCommand } from "../../../fixtures/ran-command.fixture";
import { RowSize } from "../../../fixtures/row-size.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { TokenColor } from "../../../fixtures/token-color.fixture";
import { UnhandledRejections } from "../../../fixtures/unhandled-rejections.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("WorkViewComponent", () => {
  const folder = SampleData.project.rootPath;
  const signedIn = HostSignIn.signedIn(new HostAccount("dev", null, null, ["repo"])).toJson();
  let context: FakeWindowPartContext;
  let page: PullRequestViewPage<WorkViewComponent> | null;
  let pullRequests: Map<string, BranchPullRequest>;
  let created: CreatedPullRequest[];
  let records: Map<string, readonly TeammatePullRequest[]>;
  let members: ChatMember[];
  let totals: DiffTotals;
  let signIn: JsonValue;

  const put = (repository: string, number: number, state: ReferenceState, branch: string, checks: readonly HostCheck[] = [],
    changes: HostChanges = HostChanges.uncounted(branch, "main", "c".repeat(40)), decision: ReviewDecision = ReviewDecision.Waiting): void => {
    pullRequests.set(`noldova-com/${repository}:${branch}`, new BranchPullRequest(PullRequestSamples.item(repository, number, state, number, changes), checks,
      decision));
  };
  const member = (teammateId: string): ChatMember => new ChatMember(SampleData.conversation.id, teammateId, SampleData.timestamp, null, false);
  const unreadBranch = (branch: string): void => {
    context.answerModule("git-github.readBranchPullRequest", t => {
      const query = BranchQuery.fromJson(t);
      if (query.branch === branch)
        throw PullRequestSamples.failure("GitHub's rate limit is used up.");
      return (pullRequests.get(`${query.path}:${query.branch}`) ?? new BranchPullRequest(null, [])).toJson();
    });
  };
  const holdBranch = (branch: string): DeferredResponse => {
    const answer = new DeferredResponse();
    context.answerModule("git-github.readBranchPullRequest", t => {
      const query = BranchQuery.fromJson(t);
      return query.branch === branch ? answer.promise : (pullRequests.get(`${query.path}:${query.branch}`) ?? new BranchPullRequest(null, [])).toJson();
    });
    return answer;
  };
  const branchReads = (): number => context.requestCount("git-github.readBranchPullRequest");
  const showAsync = async (isShown: Signal<boolean> = signal(true)): Promise<PullRequestViewPage<WorkViewComponent>> => {
    const shown = await PullRequestViewPage.renderAsync(WorkViewComponent, context, isShown);
    page = shown;
    await ChatStoreService.of(context).conversationInView(SampleData.conversation.id);
    return shown;
  };
  const choose = (shown: PullRequestViewPage<WorkViewComponent>, label: string): void => {
    const pill = [...shown.element.querySelectorAll<HTMLElement>("nol-choice-pills [role=radio]")].find(t => t.textContent.trim() === label);
    expect(pill, label).toBeDefined();
    pill?.click();
  };
  const shownGroups = (shown: PullRequestViewPage<WorkViewComponent>): string[] => [...shown.element.querySelectorAll(".group")].map(t => {
    const titles = [...t.querySelectorAll(".title")].map(u => u.getAttribute("aria-label") ?? u.textContent.trim());
    const counts = [...t.querySelectorAll(".count")].map(u => u.textContent.trim());
    return `${t.getAttribute("aria-label") ?? ""}: ${[...counts, ...titles].join(", ")}`;
  });
  const placesOf = (shown: PullRequestViewPage<WorkViewComponent>): string[] => [...shown.element.querySelectorAll(".place")]
    .map(t => [...t.querySelectorAll(".repository, .number, .lines")].map(u => u.textContent.trim()).join(" "));
  const headOf = (shown: PullRequestViewPage<WorkViewComponent>, name: string): HTMLButtonElement =>
    PartReads.one(shown.element, `.group[aria-label="${name}"] .head`) as HTMLButtonElement;
  const signsOf = (shown: PullRequestViewPage<WorkViewComponent>): (string | null)[] => [...shown.element.querySelectorAll(".head")]
    .map(t => t.querySelector(".chat, .nol-avatar-byline")?.textContent.trim() ?? null);
  const action = (shown: PullRequestViewPage<WorkViewComponent>, label: string): void => {
    const button = [...shown.element.querySelectorAll<HTMLButtonElement>(".action")].find(t => t.textContent.trim() === label);
    expect(button, label).toBeDefined();
    button?.click();
  };

  beforeEach(() => {
    page = null;
    pullRequests = new Map();
    put("app", 7, ReferenceState.Open, "feature", [new HostCheck("build", CheckState.Failed, "https://github.com/noldova-com/app/actions/runs/1")],
      new HostChanges(12, 4, 3, "feature", "main", "a".repeat(40)), ReviewDecision.ChangesRequested);
    put("lib", 3, ReferenceState.Merged, "fix");
    put("web", 5, ReferenceState.Open, "page", [new HostCheck("build", CheckState.Succeeded, null)]);
    put("web", 6, ReferenceState.Draft, "draft");
    created = [PullRequestSamples.created("c1", "lib", 3, "fix"), PullRequestSamples.created("c1", "web", 5, "page"),
      PullRequestSamples.created("c1", "web", 6, "draft")];
    records = new Map([["t1", [PullRequestSamples.recorded("app", 7, "feature")]]]);
    members = [member("t1")];
    totals = new DiffTotals(2, 9, 1);
    signIn = signedIn;
    context = PullRequestBatches.serve(SampleData.createContext())
      .answerModule("git.scanRepositories", () => new GitRepositoryScan(ScanEnd.Repository, [folder]).toJson())
      .answerModule("git.status", () => new GitStatus("feature", "a".repeat(40), null, [], false, "f", null,
        new GitRemote("origin", "github.com", "noldova-com/app", RemoteTransport.Https)).toJson())
      .answerModule("git.diffTotals", t => {
        expect(GitDiffParams.fromJson(t).folder).toBe(folder);
        return totals.toJson();
      })
      .answerModule("git-github.readSignIn", () => signIn)
      .answerModule("git-github.readRepositoryOrigin", PullRequestSamples.noFork)
      .answerModule("git-github.readPullRequestHeads", t => {
        const repository = PullRequestHeadsQuery.fromJson(t).path.replace("noldova-com/", "");
        const numbers = [...pullRequests].filter(([key]) => key.startsWith(`noldova-com/${repository}:`)).map(([, u]) => u.pullRequest)
          .filter(u => u?.state === ReferenceState.Open || u?.state === ReferenceState.Draft).map(u => u?.reference.number ?? 0);
        return PullRequestSamples.heads(repository, numbers).toJson();
      })
      .answer(MethodName.TeammateList, () => [new Teammate("t1", "Scout", null, "a1", Harness.Provider, null, null, SampleData.timestamp, SampleData.timestamp),
        new Teammate("t2", "Builder", null, "a1", Harness.Provider, null, null, SampleData.timestamp, SampleData.timestamp)].map(t => t.toJson()))
      .answer(MethodName.ChatListMembers, () => members.map(t => t.toJson()))
      .answer(MethodName.TeammatePullRequestList, t => new TeammatePullRequestList(records.get(TeammateIdParams.fromJson(t).teammateId) ?? [], [], []).toJson())
      .answer(MethodName.PullRequestsMatch, () => new PullRequestsMatch([], []).toJson())
      .answer(MethodName.ChatWrittenFolders, () => new ChatWrittenFolders([]).toJson())
      .answer(MethodName.CreatedPullRequestList, () => new CreatedPullRequestList(created).toJson());
    unreadBranch("none");
    context.changeDependency("git", true);
    context.changeDependency("git-github", true);
  });

  afterEach(() => {
    page?.fixture.destroy();
    PullRequestActings.release(context);
    ChatPullRequests.release(context);
    PushedPullRequests.release(context);
    ChatStoreService.release(context);
  });

  it("moves, hides and covers nothing in a row under the pointer", async () => {
    PointedRow.applyLook();
    context.answer(MethodName.TeammateIssueList, () => new TeammateIssueList([PullRequestSamples.namedIssue("t1", "app", 21)]).toJson())
      .answerModule("git-github.readReferences", PullRequestSamples.issuesTogether);
    const shown = await showAsync();
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["Scout: Change 7, Issue 21", "First: Change 5, Change 6"]));

    PartReads.one(shown.element, ".add-issue");
    for (const row of shown.element.querySelectorAll<HTMLElement>(".top, nol-teamrun-pull-request-row, nol-teamrun-issue-row"))
      expect(await PointedRow.changesAsync(row)).toEqual([]);

    headOf(shown, "Scout").click();
    headOf(shown, "First").click();
    await Wait.until(() => expect(shown.element.querySelectorAll(".counts .icon")).toHaveLength(4));
    for (const row of shown.element.querySelectorAll<HTMLElement>(".top"))
      expect(await PointedRow.changesAsync(row)).toEqual([]);
  });

  it("adds an issue at a teammate's name and takes one away in its row, but not in a chat's own group", async () => {
    let numbers = [21];
    context.answer(MethodName.TeammateIssueList, () => new TeammateIssueList(numbers.map(t => PullRequestSamples.namedIssue("t1", "app", t))).toJson())
      .answerModule("git-github.readReferences", PullRequestSamples.issuesTogether)
      .answerModule("git-github.readReference", () => PullRequestSamples.issue("app", 22).toJson())
      .answer(MethodName.TeammateIssueGive, t => {
        numbers = Object.isNull(TeammateIssueGiveParams.fromJson(t).teammateId) ? [22] : [21, 22];
        return null;
      });
    const shown = await showAsync();
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["Scout: Change 7, Issue 21", "First: Change 5, Change 6"]));
    const buttons = [...shown.element.querySelectorAll<HTMLElement>(".add-issue")];
    expect(buttons.map(t => t.getAttribute("aria-label"))).toEqual(["Add issue to Scout"]);

    buttons[0]?.click();
    const field = await Wait.until(() => PartReads.inputOf(PartReads.one(shown.element, "nol-teamrun-issue-add input")));
    await Wait.until(() => expect(document.activeElement).toBe(field));
    field.value = "noldova-com/app#22";
    field.dispatchEvent(new Event("input"));
    PartReads.one(shown.element, "nol-teamrun-issue-add button").click();
    await Wait.until(() => expect(shownGroups(shown)[0]).toBe("Scout: Change 7, Issue 21, Issue 22"));
    await Wait.until(() => expect([shown.element.querySelector("nol-teamrun-issue-add"), document.activeElement]).toEqual([null, buttons[0]]));

    PartReads.one(shown.element, "nol-teamrun-issue-row .actions").click();
    (await Wait.until(() => PartReads.one(document, "[role=menuitem]"))).click();
    await Wait.until(() => expect(shownGroups(shown)[0]).toBe("Scout: Change 7, Issue 22"));
    headOf(shown, "Scout").click();
    await Wait.until(() => expect(shown.element.querySelector(".add-issue")).toBeNull());
  });

  const giveAsync = async (shown: PullRequestViewPage<WorkViewComponent>, repository: string, number: number): Promise<void> => {
    const listed: TeammateIssue[] = [];
    context.answer(MethodName.TeammateIssueList, () => new TeammateIssueList(listed).toJson())
      .answerModule("git-github.readReference", () => PullRequestSamples.issue(repository, number).toJson())
      .answerModule("git-github.readReferences", PullRequestSamples.issuesTogether)
      .answer(MethodName.TeammateIssueGive, () => {
        listed.push(PullRequestSamples.namedIssue("t1", repository, number));
        return null;
      });
    (await Wait.until(() => PartReads.one(shown.element, ".add-issue"))).click();
    const field = await Wait.until(() => PartReads.inputOf(PartReads.one(shown.element, "nol-teamrun-issue-add input")));
    field.value = `noldova-com/${repository}#${number}`;
    field.dispatchEvent(new Event("input"));
    PartReads.one(shown.element, "nol-teamrun-issue-add button").click();
    await Wait.until(() => expect(shown.element.querySelector("nol-teamrun-issue-add")).toBeNull());
  };
  const notesOf = (shown: PullRequestViewPage<WorkViewComponent>): readonly string[] => shown.texts("[role=status]").filter(t => t.includes("is given."));

  it("shows an issue of a repository without a checked-out branch, and doesn't say that it shows elsewhere", async () => {
    records.set("t1", [PullRequestSamples.recorded("web", 5, "page")]);
    context.answerModule("git.status", () => new GitStatus(null, "a".repeat(40), null, [], false, "f", null,
      new GitRemote("origin", "github.com", "noldova-com/app", RemoteTransport.Https)).toJson());
    const shown = await showAsync();
    await giveAsync(shown, "app", 12);

    await Wait.until(() => expect(shownGroups(shown).join()).toContain("Issue 12"));
    expect(notesOf(shown)).toEqual([]);
  });

  it("doesn't say that an issue shows elsewhere while one of the chat's repositories couldn't be read", async () => {
    records.set("t1", [PullRequestSamples.recorded("web", 5, "page")]);
    context.answerModule("git.status", () => Promise.reject(PullRequestSamples.failure("The folder is locked.")));
    const shown = await showAsync();
    await giveAsync(shown, "app", 12);

    expect(notesOf(shown)).toEqual([]);
  });

  it("says where an issue of another repository shows once it is given, until the field opens again", async () => {
    const shown = await showAsync();
    await giveAsync(shown, "other", 22);

    await Wait.until(() => expect(shown.texts("[role=status]"))
      .toEqual(["noldova-com/other#22 is given. This chat doesn't work in its repository, so it shows under All chats."]));
    PartReads.one(shown.element, ".add-issue").click();
    await Wait.until(() => expect(shown.element.querySelector("nol-teamrun-issue-add")).not.toBeNull());
    expect(shown.texts("[role=status]")).toEqual([]);
  });

  it("keeps the field and its text while the teammate's list changes", async () => {
    const issues: TeammateIssue[] = [];
    context.answer(MethodName.TeammateIssueList, () => new TeammateIssueList(issues).toJson())
      .answerModule("git-github.readReferences", PullRequestSamples.issuesTogether);
    const shown = await showAsync();
    (await Wait.until(() => PartReads.one(shown.element, ".add-issue"))).click();
    const field = await Wait.until(() => PartReads.inputOf(PartReads.one(shown.element, "nol-teamrun-issue-add input")));
    field.value = "noldova-com/app#1";
    field.dispatchEvent(new Event("input"));

    issues.push(PullRequestSamples.namedIssue("t1", "app", 21));
    context.emit(EventName.TeammateIssuesChanged, null);
    await Wait.until(() => expect(shownGroups(shown).join()).toContain("Issue 21"));

    expect([PartReads.one(shown.element, "nol-teamrun-issue-add input"), field.value]).toEqual([field, "noldova-com/app#1"]);
  });

  it("closes the field of a group that is folded, and leaves it closed when the group opens again", async () => {
    const shown = await showAsync();
    (await Wait.until(() => PartReads.one(shown.element, ".add-issue"))).click();
    await Wait.until(() => expect(shown.element.querySelector("nol-teamrun-issue-add")).not.toBeNull());

    headOf(shown, "Scout").click();
    await Wait.until(() => expect(shown.element.querySelector(".add-issue")).toBeNull());
    headOf(shown, "Scout").click();
    await Wait.until(() => expect(shown.element.querySelector(".add-issue")).not.toBeNull());

    expect(shown.element.querySelector("nol-teamrun-issue-add")).toBeNull();
  });

  it("says no chat is open until one is shown", async () => {
    page = await PullRequestViewPage.renderAsync(WorkViewComponent, context);

    expect(page.texts(".note")).toEqual(["No chat open."]);
  });

  it("groups the shown chat's open pull requests by teammate, failing ones first, and the rest under the chat's title, with lines and local changes",
    async () => {
      const shown = await showAsync();

      await Wait.until(() => expect(shownGroups(shown)).toEqual(["Scout: Change 7", "First: Change 5, Change 6"]));
      expect(placesOf(shown)).toEqual(["app #7 +12 −4", "web #5", "web #6"]);
      expect(shown.rows(".state")).toEqual(["build failed | Changes requested", "Checks passed | Waiting for review", "Draft"]);
      await Wait.until(() => expect(shown.rows(".repositories > li")).toEqual(["repo | 2 files, +9 −1"]));
      expect(shown.texts(".heading")).toEqual(["Uncommitted changes"]);

      shown.element.querySelector<HTMLButtonElement>(".title")?.click();
      shown.element.querySelector<HTMLButtonElement>(".check-link")?.click();
      expect(context.links).toEqual(["https://github.com/noldova-com/app/pull/7", "https://github.com/noldova-com/app/actions/runs/1"]);
      headOf(shown, "Scout").click();
      await Wait.until(() => expect(shownGroups(shown)).toEqual(["Scout: 1 failed, 1", "First: Change 5, Change 6"]));
      expect(signsOf(shown)).toEqual(["S", Resources.workChatIcon]);
      expect(PartReads.one(headOf(shown, "First"), ".chat").getAttribute("aria-hidden")).toBe("true");
      expect(headOf(shown, "First").getAttribute("aria-label")).toBe("First");
      expect(headOf(shown, "Scout").getAttribute("aria-label")).toBe("Scout: 1 pull request, 1 failing");
      headOf(shown, "Scout").click();
      await Wait.until(() => expect(shownGroups(shown)[0]).toBe("Scout: Change 7"));
    });

  it("lists each teammate's open issues under the pull requests, in this chat only those of its branches' repositories, with their count in a folded group",
    async () => {
      const issues = [PullRequestSamples.namedIssue("t1", "app", 21), PullRequestSamples.namedIssue("t1", "other", 22),
        PullRequestSamples.namedIssue("t2", "other", 23)];
      context.answer(MethodName.TeammateIssueList, () => new TeammateIssueList(issues).toJson())
        .answerModule("git-github.readReferences", PullRequestSamples.issuesTogether);
      const shown = await showAsync();
      await Wait.until(() => expect(shownGroups(shown)).toEqual(["Scout: Change 7, Issue 21", "First: Change 5, Change 6"]));
      expect(placesOf(shown)).toEqual(["app #7 +12 −4", "app #21", "web #5", "web #6"]);

      choose(shown, "All chats");
      await Wait.until(() => expect(shownGroups(shown)).toEqual(["Scout: Change 7, Issue 21, Issue 22", "Builder: 1", "First: 2"]));
      expect(headOf(shown, "Builder").getAttribute("aria-label")).toBe("Builder: 1 issue");
      headOf(shown, "Scout").click();
      await Wait.until(() => expect(shownGroups(shown)[0]).toBe("Scout: 1 failed, 2, 1"));

      context.fail(MethodName.TeammateIssueList, "closed");
      context.emit(EventName.TeammateIssuesChanged, null);
      await Wait.until(() => expect(headOf(shown, "Builder").getAttribute("aria-label")).toBe("Builder: 1 issue, some issues couldn't be read"));
      choose(shown, "This chat");
      await Wait.until(() => expect(shown.texts(".note")).toEqual(["Couldn't read the teammates' issues: closed Try again"]));
    });

  it("counts a folded group's issues only once all of them are read", async () => {
    const held = new DeferredResponse();
    const issues = [PullRequestSamples.namedIssue("t1", "app", 21)];
    context.answer(MethodName.TeammateIssueList, () => new TeammateIssueList(issues).toJson())
      .answerModule("git-github.readReferences", PullRequestSamples.issuesTogether);
    const shown = await showAsync();
    choose(shown, "All chats");
    await Wait.until(() => expect(shownGroups(shown)[0]).toBe("Scout: Change 7, Issue 21"));
    headOf(shown, "Scout").click();
    await Wait.until(() => expect(shownGroups(shown)[0]).toBe("Scout: 1 failed, 1, 1"));

    let asked: JsonValue = null;
    context.answerModule("git-github.readReferences", t => {
      asked = t;
      return held.promise;
    });
    issues.push(PullRequestSamples.namedIssue("t1", "other", 22));
    context.emit(EventName.TeammateIssuesChanged, null);
    await Wait.until(() => expect(shownGroups(shown)[0]).toBe("Scout: 1 failed, 1"));

    held.resolve(PullRequestSamples.issuesTogether(asked));
    await Wait.until(() => expect(shownGroups(shown)[0]).toBe("Scout: 1 failed, 2, 1"));
  });

  it("shows no line counts for a pull request and a repository whose changed files have no lines", async () => {
    created = [];
    put("app", 7, ReferenceState.Open, "feature", [], new HostChanges(0, 0, 1, "feature", "main", "a".repeat(40)));
    totals = new DiffTotals(1, 0, 0);
    const shown = await showAsync();

    await Wait.until(() => expect(shown.rows(".repositories > li")).toEqual(["repo | 1 file"]));
    await Wait.until(() => expect(placesOf(shown)).toEqual(["app #7"]));
  });

  it("has no heading for a lone teammate in this chat", async () => {
    created = [];
    const shown = await showAsync();

    await Wait.until(() => expect(shownGroups(shown)).toEqual(["Scout: Change 7"]));
    expect(shown.element.querySelector(".head")).toBeNull();
  });

  it("shows every teammate's and every chat's open work, failing groups open and the others folded, and keeps the person's choice", async () => {
    records.set("t2", [PullRequestSamples.recorded("web", 5, "page")]);
    put("web", 8, ReferenceState.Open, "other");
    created.push(PullRequestSamples.created("c9", "web", 8, "other"));
    const shown = await showAsync();
    choose(shown, "All chats");

    await Wait.until(() => expect(shownGroups(shown)).toEqual(["Scout: Change 7", "Builder: 1", "First: 1", "Untitled: 1"]));
    expect(signsOf(shown)).toEqual(["S", "B", Resources.workChatIcon, Resources.workChatIcon]);
    await Wait.until(() => expect(shown.texts(".heading")).toEqual(["Uncommitted changes · This chat"]));
    headOf(shown, "Builder").click();
    await Wait.until(() => expect(shownGroups(shown)[1]).toBe("Builder: Change 5"));

    put("app", 7, ReferenceState.Open, "feature");
    put("web", 5, ReferenceState.Open, "page", [new HostCheck("build", CheckState.Running, null)]);
    context.emitModule("git-github.signInChanged", signedIn);
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["Builder: Change 5", "First: 1", "Scout: Change 7", "Untitled: 1"]));
    expect(shown.texts(".checks-state")).toEqual(["Checks running"]);

    created = created.filter(t => t.chatId !== "c9");
    context.emit(EventName.ChatDeleted, { chatId: "c9" });
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["Builder: Change 5", "First: 1", "Scout: Change 7"]));
    choose(shown, "This chat");
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["First: Change 5, Change 6", "Scout: Change 7"]));
  });

  it("shows a teammate's new name, and names one it doesn't know Default", async () => {
    created = [];
    members = [member("t1"), member("t9")];
    records.set("t9", [PullRequestSamples.recorded("web", 5, "page")]);
    created.push(PullRequestSamples.created("c1", "web", 5, "page"));
    const shown = await showAsync();
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["Scout: Change 7", "Default: Change 5"]));
    expect(signsOf(shown)).toEqual(["S", "D"]);

    choose(shown, "All chats");
    await Wait.until(() => expect(shownGroups(shown)[0]).toBe("Scout: Change 7"));
    context.answer(MethodName.TeammateList, () => ["Ranger", "Builder"].map((name, index) =>
      new Teammate(`t${index + 1}`, name, null, "a1", Harness.Provider, null, null, SampleData.timestamp, SampleData.timestamp).toJson()));
    context.emit(EventName.StateInvalidated, null);
    await Wait.until(() => expect(shownGroups(shown)[0]).toBe("Ranger: Change 7"));
  });

  it("holds back a pull request until it knows whose it is, and says why when it can't know", async () => {
    const asked = new DeferredResponse();
    context.answer(MethodName.TeammatePullRequestList, () => asked.promise);
    const shown = await showAsync();
    await Wait.until(() => expect(context.requestCount("git-github.readBranchPullRequest")).toBe(4));
    await Wait.until(() => expect(shown.rows(".repositories > li")).toHaveLength(1));
    expect([shownGroups(shown), shown.texts(".note")]).toEqual([[], []]);

    context.answer(MethodName.TeammatePullRequestList, () => {
      throw PullRequestSamples.failure("closed");
    });
    context.emit(EventName.TeammatePullRequestsChanged, null);
    await Wait.until(() => expect(shown.texts(".note")).toEqual(["Scout: Couldn't read this teammate's pull requests: closed Try again"]));
    expect(shownGroups(shown)).toEqual(["First: Change 7, Change 5, Change 6"]);

    context.answer(MethodName.TeammatePullRequestList, () => new TeammatePullRequestList(records.get("t1") ?? [], [], []).toJson());
    action(shown, "Try again");
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["Scout: Change 7", "First: Change 5, Change 6"]));
    expect(shown.texts(".note")).toEqual([]);
  });

  it("puts no pull request under a chat's name while the chat's teammates are still read", async () => {
    const asked = new DeferredResponse();
    context.answer(MethodName.ChatListMembers, () => asked.promise);
    const shown = await PullRequestViewPage.renderAsync(WorkViewComponent, context);
    page = shown;
    const opening = ChatStoreService.of(context).conversationInView(SampleData.conversation.id);
    await Wait.until(() => expect(shown.rows(".repositories > li")).toEqual(["repo | 2 files, +9 −1"]));
    await Wait.until(() => expect(branchReads()).toBe(4));
    expect([shownGroups(shown), shown.texts(".note")]).toEqual([[], []]);

    asked.resolve(members.map(t => t.toJson()));
    await opening;
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["Scout: Change 7", "First: Change 5, Change 6"]));
  });

  it("puts no teammate's pull request under a chat's name while the teammates are still read", async () => {
    const asked = new DeferredResponse();
    created = [PullRequestSamples.created("c1", "app", 7, "feature")];
    const teammate = new Teammate("t1", "Scout", null, "a1", Harness.Provider, null, null, SampleData.timestamp, SampleData.timestamp);
    context.answer(MethodName.TeammateList, () => asked.promise);
    WorkPanelState.of(context).choose(WorkScope.AllChats);
    const rendering = PullRequestViewPage.renderAsync(WorkViewComponent, context);
    await Wait.until(() => expect(branchReads()).toBe(1));
    await Wait.until(() => expect(document.querySelector(".scopes [role=radio][aria-checked=true]")?.textContent.trim()).toBe("All chats"));
    expect(document.querySelector(".group, .note")).toBeNull();

    asked.resolve([teammate.toJson()]);
    const shown = await rendering;
    page = shown;
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["Scout: Change 7"]));
  });

  it("lists only repositories with local changes or whose state can't be read, and reads them again", async () => {
    const shown = await showAsync();
    await Wait.until(() => expect(shown.rows(".repositories > li")).toEqual(["repo | 2 files, +9 −1"]));

    totals = new DiffTotals(1, 2, 0);
    context.emitModule("git.changed", new GitChanged("D:\\other").toJson());
    context.emitModule("git.changed", new GitChanged(folder).toJson());
    await Wait.until(() => expect(shown.rows(".repositories > li")).toEqual(["repo | 1 file, +2 −0"]));
    totals = new DiffTotals(0, 0, 0);
    context.emitModule("git.changed", new GitChanged(folder).toJson());
    await Wait.until(() => expect(shown.element.querySelector(".uncommitted")).toBeNull());

    context.answerModule("git.diffTotals", () => {
      throw PullRequestSamples.failure("Git failed.");
    });
    context.emitModule("git.changed", new GitChanged(folder).toJson());
    await Wait.until(() => expect(shown.rows(".repositories > li")).toEqual(["repo | Couldn't read changes. Try again"]));
    expect(context.lines.some(t => t.includes("Git failed."))).toBe(true);
    context.answerModule("git.diffTotals", () => new DiffTotals(4, 4, 4).toJson());
    action(shown, "Try again");
    await Wait.until(() => expect(shown.rows(".repositories > li")).toEqual(["repo | 4 files, +4 −4"]));
  });

  it("keeps the newest uncommitted lines when an older read ends later", async () => {
    const shown = await showAsync();
    await Wait.until(() => expect(shown.rows(".repositories > li")).toEqual(["repo | 2 files, +9 −1"]));
    const answer = new DeferredResponse();
    const reads = context.requestCount("git.diffTotals");
    context.answerModule("git.diffTotals", () => answer.promise);
    context.emitModule("git.changed", new GitChanged(folder).toJson());
    await Wait.until(() => expect(context.requestCount("git.diffTotals")).toBe(reads + 1));

    context.answerModule("git.diffTotals", () => new DiffTotals(3, 4, 5).toJson());
    context.emitModule("git.changed", new GitChanged(folder).toJson());
    await Wait.until(() => expect(shown.rows(".repositories > li")).toEqual(["repo | 3 files, +4 −5"]));
    answer.resolve(new DiffTotals(1, 2, 0).toJson());
    await answer.promise;
    expect(shown.rows(".repositories > li")).toEqual(["repo | 3 files, +4 −5"]);
  });

  it("passes on a failure of the uncommitted lines that isn't a read's", async () => {
    const failures = UnhandledRejections.catch();
    try {
      context.answerModule("git.diffTotals", () => Promise.reject(new TypeError("diffTotals is not a function")));
      await showAsync();

      await Wait.until(() => expect(failures.reasons.map(t => t instanceof TypeError)).toEqual([true]));
    }
    finally {
      failures.stop();
    }
  });

  it("says when nothing is open, and opens the accounts when GitHub is signed out", async () => {
    pullRequests.clear();
    created = [];
    records.clear();
    const shown = await showAsync();
    await Wait.until(() => expect(shown.texts(".note")).toEqual(["No open issues or pull requests."]));
    choose(shown, "All chats");
    await Wait.until(() => expect(context.count(MethodName.TeammatePullRequestList)).toBe(2));
    await Wait.until(() => expect(shown.texts(".note")).toEqual(["No open issues or pull requests."]));

    signIn = HostSignIn.signedOut().toJson();
    context.emitModule("git-github.signInChanged", signIn);
    await Wait.until(() => expect(shown.texts(".note")).toEqual(["You're signed out of GitHub. Sign in"]));
    expect(shown.rows(".repositories > li")).toEqual(["repo | 2 files, +9 −1"]);
    action(shown, "Sign in");
    expect(context.ranCommands).toEqual([new RanCommand("desktop.openSettings", { page: "git.accounts" })]);
  });

  it("says which module is missing and why the sign-in can't be read, and reads the sign-in again", async () => {
    context.changeDependency("git-github", false);
    const shown = await showAsync();
    await Wait.until(() => expect(shown.texts(".note")).toEqual(["The GitHub module isn't installed, so pull requests don't show."]));
    expect(shown.element.querySelector(".action")).toBeNull();

    context.answerModule("git-github.readSignIn", () => {
      throw PullRequestSamples.failure("GitHub can't be reached.");
    });
    context.changeDependency("git-github", true);
    await Wait.until(() => expect(shown.texts(".note")).toEqual(["GitHub can't be reached. Try again"]));
    context.answerModule("git-github.readSignIn", () => signedIn);
    action(shown, "Try again");
    await Wait.until(() => expect(shown.texts(".note")).toEqual([]));
  });

  it("says a read failed beside the pull requests it could read, in this chat and in a folded group, and reads only that again", async () => {
    unreadBranch("feature");
    const shown = await showAsync();
    const unread = "Couldn't read the pull request of noldova-com/app feature: GitHub gave no usable answer.";
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["First: Change 5, Change 6", "Scout: app #7"]));
    expect(shown.texts(".note")).toEqual([`${unread} Try again`]);

    choose(shown, "All chats");
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["First: 2", "Scout: 1"]));
    expect(shown.element.querySelectorAll(".unread")).toHaveLength(1);
    expect(headOf(shown, "Scout").getAttribute("aria-label")).toBe("Scout: 1 pull request, some pull requests couldn't be read");
    headOf(shown, "Scout").click();
    await Wait.until(() => expect([shown.texts(".in-group"), shownGroups(shown)[1]]).toEqual([[`${unread} Try again`], "Scout: app #7"]));
    unreadBranch("none");
    action(shown, "Try again");
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["Scout: Change 7", "First: 2"]));

    choose(shown, "This chat");
    unreadBranch("feature");
    context.emitModule("git-github.signInChanged", signedIn);
    await Wait.until(() => expect(shown.texts(".note")).toEqual([`${unread} Try again`]));
    unreadBranch("none");
    action(shown, "Try again");
    await Wait.until(() => expect(shown.texts(".note")).toEqual([]));
  });

  it("says the chats' own pull requests can't be read, and shows an open pull request its branch no longer names by its number", async () => {
    context.answer(MethodName.CreatedPullRequestList, () => {
      throw PullRequestSamples.failure("closed");
    });
    context.answerModule("git-github.readReference", () => null);
    records.set("t1", [PullRequestSamples.recorded("app", 7, "feature"), PullRequestSamples.recorded("web", 5, "draft")]);
    const shown = await showAsync();
    await Wait.until(() => expect(shown.texts(".note")).toEqual(["Couldn't read the pull requests teammates opened: closed Try again"]));
    choose(shown, "All chats");

    await Wait.until(() => expect([shown.texts(".note"), shownGroups(shown)]).toEqual([["Couldn't read the pull requests teammates opened: closed Try again"],
      ["Scout: Change 7, web #5"]]));
    expect(PartReads.one(shown.element, ".group").querySelectorAll("li")).toHaveLength(2);
    expect(shown.element.querySelectorAll(".head .nol-avatar-byline")).toHaveLength(1);
    context.answer(MethodName.CreatedPullRequestList, () => new CreatedPullRequestList(created).toJson());
    action(shown, "Try again");
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["Scout: Change 7, web #5", "First: 1"]));
  });

  it("shows a branch's second open pull request and one whose branch was renamed in this chat too, with their numbers alone when unread", async () => {
    let isAnswered = true;
    context.answerModule("git-github.readReference", t => {
      const { repository, number } = HostReference.fromJson(t);
      return isAnswered ? PullRequestSamples.item(repository, number, ReferenceState.Open).toJson() : null;
    });
    put("app", 9, ReferenceState.Open, "other-base");
    records.set("t1", [PullRequestSamples.recorded("app", 7, "feature"), PullRequestSamples.recorded("app", 9, "feature")]);
    created = [PullRequestSamples.created("c1", "web", 5, "old-page")];
    const shown = await showAsync();
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["Scout: Change 7, Change 9", "First: Change 5"]));
    choose(shown, "All chats");
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["Scout: Change 7, Change 9", "First: 1"]));

    isAnswered = false;
    signIn = HostSignIn.signedIn(new HostAccount("other", null, null, ["repo"])).toJson();
    context.emitModule("git-github.signInChanged", signIn);
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["Scout: Change 7, app #9", "First: 1"]));
    choose(shown, "This chat");
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["Scout: Change 7, app #9", "First: web #5"]));
  });

  it("shows a number recorded since on a branch it already read only once its read ends, with its number alone when that fails, in both scopes", async () => {
    put("app", 8, ReferenceState.Open, "base-8");
    put("app", 9, ReferenceState.Open, "base-9");
    const shown = await showAsync();
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["Scout: Change 7", "First: Change 5, Change 6"]));
    const held = new Map([[8, new DeferredResponse()], [9, new DeferredResponse()]]);
    context.answerModule("git-github.readReference", t => (held.get(HostReference.fromJson(t).number) as DeferredResponse).promise);

    records.set("t1", [7, 8].map(t => PullRequestSamples.recorded("app", t, "feature")));
    context.emit(EventName.TeammatePullRequestsChanged, null);
    await Wait.until(() => expect(context.requestCount("git-github.readReference")).toBeGreaterThan(0));
    expect(shownGroups(shown)).toEqual(["Scout: Change 7", "First: Change 5, Change 6"]);
    choose(shown, "All chats");
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["Scout: Change 7", "First: 2"]));
    held.get(8)?.resolve(PullRequestSamples.item("app", 8, ReferenceState.Open).toJson());
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["Scout: Change 7, Change 8", "First: 2"]));

    const count = context.requestCount("git-github.readReference");
    records.set("t1", [7, 8, 9].map(t => PullRequestSamples.recorded("app", t, "feature")));
    context.emit(EventName.TeammatePullRequestsChanged, null);
    await Wait.until(() => expect(context.requestCount("git-github.readReference")).toBeGreaterThan(count + 1));
    expect(shownGroups(shown)).toEqual(["Scout: Change 7, Change 8", "First: 2"]);
    held.get(9)?.reject(PullRequestSamples.failure("offline"));
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["Scout: Change 7, Change 8, app #9", "First: 2"]));
    choose(shown, "This chat");
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["Scout: Change 7, Change 8, app #9", "First: Change 5, Change 6"]));
    expect(shown.texts(".note").filter(t => t.includes("app #9"))).toHaveLength(1);
  });

  it("says nothing is open only once every read has ended, and counts a group only then", async () => {
    pullRequests.clear();
    records.clear();
    put("lib", 3, ReferenceState.Merged, "fix");
    put("web", 5, ReferenceState.Open, "page");
    created = [PullRequestSamples.created("c1", "lib", 3, "fix"), PullRequestSamples.created("c1", "web", 5, "page")];
    const merged = holdBranch("page");
    const shown = await showAsync();
    await Wait.until(() => expect(branchReads()).toBe(3));
    await Wait.until(() => expect(shown.rows(".repositories > li")).toHaveLength(1));
    expect(shown.texts(".note")).toEqual([]);
    merged.resolve(new BranchPullRequest(PullRequestSamples.item("web", 5, ReferenceState.Merged), []).toJson());
    await Wait.until(() => expect(shown.texts(".note")).toEqual(["No open issues or pull requests."]));

    put("web", 8, ReferenceState.Open, "other");
    created = [PullRequestSamples.created("c9", "web", 8, "other")];
    choose(shown, "All chats");
    context.emit(EventName.PullRequestCreated, PullRequestSamples.created("c9", "web", 8, "other").toJson());
    context.emit(EventName.BranchPushed, new PushedRepository("github.com", "noldova-com/web").toJson());
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["Untitled: 1"]));

    put("web", 9, ReferenceState.Open, "last");
    created = [...created, PullRequestSamples.created("c9", "web", 9, "last")];
    const last = holdBranch("last");
    context.emit(EventName.PullRequestCreated, PullRequestSamples.created("c9", "web", 9, "last").toJson());
    context.emit(EventName.BranchPushed, new PushedRepository("github.com", "noldova-com/web").toJson());
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["Untitled: "]));
    expect([shown.texts(".note"), headOf(shown, "Untitled").getAttribute("aria-label")]).toEqual([[], "Untitled"]);
    last.reject(PullRequestSamples.failure("offline"));
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["Untitled: 2"]));
    expect(headOf(shown, "Untitled").getAttribute("aria-label")).toBe("Untitled: 2 pull requests, some pull requests couldn't be read");
  });

  it("stops reading while it is hidden, even with its change detection off, leaves another reader's alone, and shows its answers on return", async () => {
    const isShown = signal(true);
    const shown = await showAsync(isShown);
    const groups = ["Scout: Change 7", "First: Change 5, Change 6"];
    await Wait.until(() => expect(shownGroups(shown)).toEqual(groups));
    await Wait.until(() => expect(shown.rows(".repositories > li")).toHaveLength(1));
    expect(branchReads()).toBe(4);
    TeammateOpenPullRequests.of(context).follow("t1");

    shown.fixture.changeDetectorRef.detach();
    isShown.set(false);
    await Wait.until(async () => {
      const reads = branchReads();
      PullRequestWatch.of(context).readAll();
      await Promise.resolve();
      expect(branchReads() - reads).toBe(1);
    });
    const asks = [context.requestCount("git.diffTotals"), context.requestCount("git.status")];
    context.emitModule("git.changed", new GitChanged(folder).toJson());
    context.emit(EventName.PullRequestCreated, PullRequestSamples.created("c1", "web", 5, "page").toJson());
    expect([context.requestCount("git.diffTotals"), context.requestCount("git.status")]).toEqual(asks);

    const reads = branchReads();
    isShown.set(true);
    shown.fixture.changeDetectorRef.reattach();
    await Wait.until(() => expect(context.requestCount("git.diffTotals")).toBe((asks[0] ?? 0) + 1));
    await Wait.until(() => expect(shownGroups(shown)).toEqual(groups));
    expect(branchReads()).toBe(reads);
  });

  const commit = "a".repeat(40);
  const mayAct = new PullRequestActions(commit, "main", null, null, [MergeMethod.Squash], [], true, true, null);
  const refresh = (repository: string): void => {
    context.emit(EventName.BranchPushed, new PushedRepository("github.com", `noldova-com/${repository}`).toJson());
    PullRequestWatch.of(context).readAll();
  };
  const askAsync = async (repository: string, number: number): Promise<PullRequestActing> => {
    context.answerModule("git-github.readPullRequestActions", () => mayAct.toJson())
      .answerModule("git-github.changePullRequest", () => new PullRequestActionAnswer(PullRequestActionOutcome.Unanswered).toJson());
    const acting = PullRequestActings.of(context).actingOf(new HostReference("git-github", "noldova-com", repository, number));
    await acting.readAsync();
    acting.ask(PullRequestAction.RequestChanges);
    acting.comment.set("Name the port.");
    return acting;
  };
  const askedIn = (shown: PullRequestViewPage<WorkViewComponent>): readonly unknown[] =>
    [PartReads.text(shown.element, "nol-teamrun-pull-request-question .notice"),
      (shown.element.querySelector("nol-teamrun-pull-request-question textarea") as HTMLTextAreaElement | null)?.value];

  it("keeps a question whose answer was lost, uncounted, when its pull request ends, before and after it was looked at, until it is canceled", async () => {
    const shown = await showAsync();
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["Scout: Change 7", "First: Change 5, Change 6"]));
    const looked = new DeferredResponse();
    const ended = new PullRequestActions(commit, "main", PullRequestBlock.NotOpen, PullRequestBlock.NotOpen, [], [], false, false, null);
    const acting = await askAsync("app", 7);
    context.answerModule("git-github.readPullRequestActions", () => looked.promise);
    const sending = acting.confirmAsync();

    put("app", 7, ReferenceState.Merged, "feature");
    refresh("app");
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["First: Change 5, Change 6", "Scout: Change 7"]));
    await Wait.until(() => expect(askedIn(shown)).toEqual([`${Resources.actingUnsure} ${Resources.actingEnded}`, "Name the port."]));
    looked.resolve(ended.toJson());
    await sending;
    const heads = context.requestCount("git-github.readPullRequestHeads");
    refresh("app");
    await Wait.until(() => expect(context.requestCount("git-github.readPullRequestHeads")).toBeGreaterThan(heads));
    await Wait.until(() => expect(askedIn(shown)).toEqual([`${Resources.actingUntold} ${Resources.actingEnded}`, "Name the port."]));

    choose(shown, "All chats");
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["First: 2", "Scout: "]));
    headOf(shown, "Scout").click();
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["First: 2", "Scout: Change 7"]));
    PartReads.one(shown.element, "nol-teamrun-pull-request-question .nol-teamrun-cancel").click();
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["First: 2"]));
    choose(shown, "This chat");
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["First: Change 5, Change 6"]));
  });

  it("finds a question on an ended pull request again after its list was left and read anew, in its own scope only", async () => {
    put("web", 8, ReferenceState.Open, "other");
    created.push(PullRequestSamples.created("c9", "web", 8, "other"));
    const shown = await showAsync();
    choose(shown, "All chats");
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["Scout: Change 7", "First: 2", "Untitled: 1"]));
    headOf(shown, "Untitled").click();
    await Wait.until(() => expect(shownGroups(shown)[2]).toBe("Untitled: Change 8"));
    await (await askAsync("web", 8)).confirmAsync();
    put("web", 8, ReferenceState.Closed, "other");
    refresh("web");
    const kept = [`${Resources.actingUntold} ${Resources.actingEnded}`, "Name the port."];
    await Wait.until(() => expect(askedIn(shown)).toEqual(kept));

    choose(shown, "This chat");
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["Scout: Change 7", "First: Change 5, Change 6"]));
    expect(askedIn(shown)).toEqual([undefined, undefined]);
    choose(shown, "All chats");
    await Wait.until(() => expect([shownGroups(shown)[2], askedIn(shown)]).toEqual(["Untitled: Change 8", kept]));

    created = created.filter(t => t.chatId !== "c9");
    context.emit(EventName.ChatDeleted, { chatId: "c9" });
    await Wait.until(() => expect([shownGroups(shown), askedIn(shown)]).toEqual([["Scout: Change 7", "First: 2"], kept]));
    choose(shown, "This chat");
    await Wait.until(() => expect(askedIn(shown)).toEqual([undefined, undefined]));
    choose(shown, "All chats");
    await Wait.until(() => expect(askedIn(shown)).toEqual(kept));
    PartReads.one(shown.element, "nol-teamrun-pull-request-question .nol-teamrun-cancel").click();
    await Wait.until(() => expect(shown.element.querySelector("nol-teamrun-pull-request-question")).toBeNull());
    expect(shownGroups(shown)).toEqual(["Scout: Change 7", "First: 2"]);
  });

  it("keeps a question on a branch's pull request when a newer one takes the branch, also after the person was in all chats", async () => {
    records.clear();
    created = [];
    const shown = await showAsync();
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["First: Change 7"]));
    const acting = await askAsync("app", 7);
    put("app", 9, ReferenceState.Open, "feature");
    refresh("app");
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["First: Change 9, Change 7"]));
    expect(askedIn(shown)).toEqual([Resources.actingUnlisted, "Name the port."]);

    choose(shown, "All chats");
    await Wait.until(() => expect(shownGroups(shown)).toEqual([]));
    choose(shown, "This chat");
    await Wait.until(() => expect([shownGroups(shown), askedIn(shown)]).toEqual([["First: Change 9, Change 7"],
      [Resources.actingUnlisted, "Name the port."]]));
    acting.cancel();
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["First: Change 9"]));
  });

  it("counts a pull request with a question no more, offers no confirmation, and drops it on Cancel once only its repository was read again", async () => {
    const shown = await showAsync();
    choose(shown, "All chats");
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["Scout: Change 7", "First: 2"]));
    const acting = await askAsync("app", 7);
    await Wait.until(() => PartReads.one(shown.element, ".nol-teamrun-confirm"));
    const branch = holdBranch("feature");
    put("app", 7, ReferenceState.Closed, "feature");
    context.emit(EventName.BranchPushed, new PushedRepository("github.com", "noldova-com/app").toJson());
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["First: 2", "Scout: Change 7"]));

    await Wait.until(() => expect(askedIn(shown)).toEqual([Resources.actingUnlisted, "Name the port."]));
    expect([shown.element.querySelector(".nol-teamrun-confirm"), PartReads.text(shown.element, ".nol-teamrun-look-again")])
      .toEqual([null, Resources.actingLookLabel]);
    headOf(shown, "Scout").click();
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["First: 2", "Scout: "]));
    await acting.confirmAsync();
    acting.cancel();
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["First: 2"]));
    expect(context.requestCount("git-github.changePullRequest")).toBe(0);
    branch.resolve(new BranchPullRequest(null, []).toJson());
  });

  it("keeps each branch's answer while the person changes between this chat and all chats", async () => {
    const shown = await showAsync();
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["Scout: Change 7", "First: Change 5, Change 6"]));
    for (const scope of ["All chats", "This chat", "All chats"]) {
      choose(shown, scope);
      await Wait.until(() => expect(shownGroups(shown)).toEqual(["Scout: Change 7", scope === "All chats" ? "First: 2" : "First: Change 5, Change 6"]));
    }

    expect(branchReads()).toBe(4);
  });

  it("drops the former account's pull requests when another account signs in, though it can't read them", async () => {
    const shown = await showAsync();
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["Scout: Change 7", "First: Change 5, Change 6"]));
    const deny = (): never => {
      throw PullRequestSamples.failure("Not Found");
    };
    context.answerModule("git-github.readBranchPullRequest", deny).answerModule("git-github.readPullRequestHeads", deny);
    signIn = HostSignIn.signedIn(new HostAccount("other", null, null, ["repo"])).toJson();
    context.emitModule("git-github.signInChanged", signIn);

    await Wait.until(() => expect(shown.texts(".note")).toHaveLength(7));
    expect(shown.texts(".note").map(t => / of (noldova-com\/\S+(?: \w+(?=:))?)/u.exec(t)?.[1]).sort()).toEqual(["noldova-com/app", "noldova-com/app feature",
      "noldova-com/lib", "noldova-com/lib fix", "noldova-com/web", "noldova-com/web draft", "noldova-com/web page"]);
    expect(shownGroups(shown)).toEqual([]);
    choose(shown, "All chats");
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["First: ", "Scout: "]));
  });

  it("asks for a repository's uncommitted lines once per change of it, not for each read of its pull requests", async () => {
    const shown = await showAsync();
    await Wait.until(() => expect(shown.rows(".repositories > li")).toHaveLength(1));
    await Wait.until(() => expect(shownGroups(shown)).toHaveLength(2));
    put("app", 7, ReferenceState.Open, "feature");
    PullRequestWatch.of(context).readAll();
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["First: Change 5, Change 6", "Scout: Change 7"]));
    expect(context.requestCount("git.diffTotals")).toBe(1);

    const statuses = context.requestCount("git.status");
    totals = new DiffTotals(3, 1, 1);
    context.emitModule("git.changed", new GitChanged(folder).toJson());
    await Wait.until(() => expect(shown.rows(".repositories > li")).toEqual(["repo | 3 files, +1 −1"]));
    await Wait.until(() => expect(context.requestCount("git.status")).toBe(statuses + 1));
    expect(context.requestCount("git.diffTotals")).toBe(2);
  });

  it("names the source of each Try again, also when two teammates' reads fail alike", async () => {
    members = [member("t1"), member("t2")];
    context.answer(MethodName.TeammatePullRequestList, () => {
      throw PullRequestSamples.failure("closed");
    }).answerModule("git.diffTotals", () => {
      throw PullRequestSamples.failure("Git failed.");
    });
    const names = (shown: PullRequestViewPage<WorkViewComponent>): (string | null)[] => [...shown.element.querySelectorAll(".action")]
      .map(t => t.getAttribute("aria-label"));
    const unread = "Couldn't read this teammate's pull requests: closed";
    const shown = await showAsync();
    await Wait.until(() => expect(names(shown)).toEqual([`Try again: Scout: ${unread}`, `Try again: Builder: ${unread}`, `Try again: ${folder}`]));

    choose(shown, "All chats");
    await Wait.until(() => expect(shownGroups(shown)).toEqual(["Builder: ", "First: 2", "Scout: "]));
    headOf(shown, "Scout").click();
    headOf(shown, "Builder").click();
    await Wait.until(() => expect(names(shown)).toEqual([`Try again: Builder: ${unread}`, `Try again: Scout: ${unread}`, `Try again: ${folder}`]));
  });

  describe.each([
    { look: "the fixture theme", mode: ThemeMode.Light, forcedColors: "none" },
    { look: "dark", mode: ThemeMode.Dark, forcedColors: "none" },
    { look: "forced colors", mode: ThemeMode.Light, forcedColors: "active" }
  ])("in $look", ({ mode, forcedColors }) => {
    beforeAll(() => EmulatedMediaFixture.emulateAsync("forced-colors", forcedColors));

    beforeEach(() => AppearanceFixture.apply(FixtureTheme.theme, mode));

    afterEach(() => AppearanceFixture.reset());

    afterAll(() => EmulatedMediaFixture.resetAsync());

    it("keeps the kit's row height, corners and gap in a wide panel, for a group's header, its pull requests and the uncommitted changes", async () => {
      const shown = await showAsync();
      shown.element.style.width = "70rem";
      await Wait.until(() => expect(shownGroups(shown)).toEqual(["Scout: Change 7", "First: Change 5, Change 6"]));
      await Wait.until(() => expect(shown.element.querySelectorAll(".repositories > li")).toHaveLength(1));
      const rows = [...PartReads.one(shown.element, ".group[aria-label=\"First\"]").querySelectorAll(".rows > li")];
      const [first, second] = [Listed.at(rows, 0), Listed.at(rows, 1)];

      for (const row of [headOf(shown, "First"), first, second, PartReads.one(shown.element, ".repositories > li")])
        RowSize.expectHeight(row);
      RowSize.expectCorners(headOf(shown, "First"));
      RowSize.expectGap(headOf(shown, "First"), first);
      RowSize.expectGap(first, second);
    });

    it.each([["20rem", "space-4"], ["70rem", "space-2"]])("stands folded groups the kit's row gap apart as rows of one list, and an opened one further from the next, in a panel of %s",
      async (width, end) => {
        const shown = await showAsync();
        shown.element.style.width = width;
        await Wait.until(() => expect(shownGroups(shown)).toEqual(["Scout: Change 7", "First: Change 5, Change 6"]));
        await Wait.until(() => expect(shown.element.querySelectorAll(".repositories > li")).toHaveLength(1));
        const [scout, first] = [headOf(shown, "Scout"), headOf(shown, "First")];
        const gapBelow = (upper: string, lower: string): number =>
          PartReads.one(shown.element, lower).getBoundingClientRect().top - PartReads.one(shown.element, upper).getBoundingClientRect().bottom;

        AppearanceFixture.expectPixels(gapBelow(".group[aria-label=\"Scout\"]", ".group[aria-label=\"First\"]"), AppearanceFixture.measureLook(end));
        first.click();
        scout.click();
        await Wait.until(() => expect(shownGroups(shown)).toEqual(["Scout: 1 failed, 1", "First: 2"]));

        for (const head of [scout, first])
          RowSize.expectHeight(head);
        RowSize.expectGap(scout, first);
        RowSize.expectGapAnswers(scout, first);
        AppearanceFixture.expectPixels(gapBelow(".scopes", ".groups"), AppearanceFixture.measureLook("space-4"));
        AppearanceFixture.expectPixels(gapBelow(".groups", ".uncommitted"), AppearanceFixture.measureLook("space-4"));
      });

    it.each(["20rem", "70rem"])("stands two repositories with uncommitted changes the kit's row gap apart, each at its row height, in a panel of %s", async width => {
      const folders = [folder, `${folder}-docs`];
      context.answerModule("git.scanRepositories", t => new GitRepositoryScan(ScanEnd.Repository, [GitFolderParams.fromJson(t).folder]).toJson())
        .answerModule("git.diffTotals", () => totals.toJson())
        .answer(MethodName.ChatWrittenFolders, () => new ChatWrittenFolders(folders).toJson());
      const shown = await showAsync();
      shown.element.style.width = width;
      await Wait.until(() => expect(shown.element.querySelectorAll(".repositories > li .totals")).toHaveLength(2));
      const rows = [...shown.element.querySelectorAll(".repositories > li")];

      for (const row of rows)
        RowSize.expectHeight(row);
      RowSize.expectGap(Listed.at(rows, 0), Listed.at(rows, 1));
    });

    it.each(["20rem", "70rem"])("colors the added and removed lines of a pull request and of the uncommitted changes, and nothing beside them, in a panel of %s", async width => {
      const shown = await showAsync();
      shown.element.style.width = width;
      await Wait.until(() => expect(placesOf(shown)).toEqual(["app #7 +12 −4", "web #5", "web #6"]));
      await Wait.until(() => expect(shown.rows(".repositories > li")).toEqual(["repo | 2 files, +9 −1"]));
      const colorOf = (selector: string): string => getComputedStyle(PartReads.one(shown.element, selector)).color;
      const token = (name: string, within: string): string => forcedColors === "active" ? colorOf(within) : TokenColor.read(name, shown.element);

      for (const place of [".lines", ".totals"])
        expect([place, `${place} .added`, `${place} .removed`].map(colorOf))
          .toEqual([token("--nol-text-muted", place), token("--nol-added", place), token("--nol-removed", place)]);
    });

    it("puts a chat's sign in the place of a teammate's avatar, as wide, centred on its line and in the icon color, or in the text's colour when forced", async () => {
      const shown = await showAsync();
      await Wait.until(() => expect(shownGroups(shown)).toEqual(["Scout: Change 7", "First: Change 5, Change 6"]));
      const sign = PartReads.one(headOf(shown, "First"), ".chat");
      const avatarBox = PartReads.one(headOf(shown, "Scout"), ".nol-avatar-byline").getBoundingClientRect();
      const signBox = sign.getBoundingClientRect();
      const headBox = headOf(shown, "First").getBoundingClientRect();

      AppearanceFixture.expectPixels(signBox.left, avatarBox.left);
      AppearanceFixture.expectPixels(signBox.width, avatarBox.width);
      AppearanceFixture.expectPixels(signBox.height, AppearanceFixture.measureLook("icon"));
      AppearanceFixture.expectPixels(signBox.top + signBox.height / 2, headBox.top + headBox.height / 2);
      const text = PartReads.one(headOf(shown, "First"), ".name");
      expect(getComputedStyle(sign).color).toBe(forcedColors === "active" ? getComputedStyle(text).color : TokenColor.read("--nol-icon-color", sign));
    });
  });
});
