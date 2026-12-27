/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import { BranchPullRequest, BranchQuery, CheckState, HostAccount, HostChanges, HostCheck, HostItem, HostPullRequestHeads, HostReference,
  HostSignIn, MergeMethod, MergeRule, MergeRuleKind, PullRequestActions, PullRequestHeadsQuery, ReferenceKind, ReferenceState, ReviewDecision } from "@noldova/git.hosting.protocol";
import { DiffTotals, GitRemote, GitRepositoryScan, GitStatus, RemoteTransport, ScanEnd } from "@noldova/git.protocol";
import { ChatMember, ChatWrittenFolders, CreatedPullRequestList, MethodName, PullRequestsMatch, PushedRepository, TeammateIdParams, TeammateIssueList,
  TeammatePullRequestList } from "@noldova/teamrun.protocol";
import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import type { FakeWindowPartContext } from "../fixtures/fake-window-part-context.fixture";
import { PartReads } from "../fixtures/part-reads.fixture";
import { PullRequestBatches } from "../fixtures/pull-request-batches.fixture";
import { PullRequestSamples } from "../fixtures/pull-request-samples.fixture";
import { Required } from "../fixtures/required.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { TeammateFixture } from "../fixtures/teammate.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { WorkViewComponent } from "../../src/app/components/work-view/work-view.component";
import { ChatPullRequests } from "../../src/app/services/chat-pull-requests";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { PullRequestActings } from "../../src/app/services/pull-request-actings";
import { PushedPullRequests } from "../../src/app/services/pushed-pull-requests";

describe("the git page's docs shot of a pull request's question", () => {
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<WorkViewComponent>;
  let answers: Map<string, BranchPullRequest>;
  let frame: HTMLElement;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const put = (repository: string, number: number, title: string, check: CheckState, decision: ReviewDecision = ReviewDecision.Waiting): void => {
    const url = `https://github.com/noldova-com/${repository}/pull/${number}`;
    const item = new HostItem(new HostReference("git-github", "noldova-com", repository, number), ReferenceKind.PullRequest, ReferenceState.Open, title, url,
      null, number, null, 0, new HostChanges(9, 2, 1, `b${number}`, "main", "a".repeat(40)));
    answers.set(`b${number}`, new BranchPullRequest(item, [new HostCheck("Tests", check, `${url}/checks`)], decision));
  };
  const listOf = (numbers: readonly number[]): TeammatePullRequestList => {
    const own = [...answers.values()].flatMap(t => t.pullRequest ?? []).filter(t => numbers.includes(t.reference.number));
    return new TeammatePullRequestList(own.map(t => PullRequestSamples.recorded(t.reference.repository, t.reference.number, `b${t.reference.number}`)),
      [...new Set(own.map(t => t.reference.repository))].map(t => new PushedRepository("github.com", `noldova-com/${t}`)), []);
  };

  beforeEach(() => {
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    answers = new Map();
    put("trail-notes", 231, "Keep the list's place when a note is saved", CheckState.Failed);
    put("trail-notes", 229, "Add a distance to each trail note", CheckState.Succeeded, ReviewDecision.Approved);
    context = PullRequestBatches.serve(SampleData.createContext());
    const data = new TeammateFixture(context);
    data.teammates = [TeammateFixture.plain("builder", "Builder")];
    data.members = data.teammates.map(t => new ChatMember(SampleData.conversation.id, t.id, SampleData.timestamp, null, false));
    const own = new Map([["builder", [231, 229]]]);
    const actions = new PullRequestActions("4f2c91a".padEnd(40, "0"), "main", null, null, [MergeMethod.Squash],
      [new MergeRule(MergeRuleKind.FailedCheck, "Tests"), new MergeRule(MergeRuleKind.MissingReview)], true, true, null);
    context.answer(MethodName.TeammateIssueList, () => new TeammateIssueList([]).toJson())
      .answerModule("git-github.readPullRequestActions", () => actions.toJson());
    context.answer(MethodName.PullRequestsMatch, () => new PullRequestsMatch([], []).toJson())
      .answer(MethodName.TeammatePullRequestList, t => listOf(own.get(TeammateIdParams.fromJson(t).teammateId) ?? []).toJson())
      .answerModule("git-github.readSignIn", () => HostSignIn.signedIn(new HostAccount("dev", null, null, ["repo"])).toJson())
      .answerModule("git-github.readRepositoryOrigin", PullRequestSamples.noFork)
      .answerModule("git-github.readPullRequestHeads", t => {
        const repository = PullRequestHeadsQuery.fromJson(t).path.replace("noldova-com/", "");
        const numbers = [...answers.values()].flatMap(u => u.pullRequest ?? []).filter(u => u.reference.repository === repository).map(u => u.reference.number);
        return new HostPullRequestHeads(PullRequestSamples.heads(repository, numbers).rows, false).toJson();
      })
      .answerModule("git-github.readBranchPullRequest", t => Required.of(answers.get(BranchQuery.fromJson(t).branch)).toJson());
    context.answer(MethodName.ChatWrittenFolders, () => new ChatWrittenFolders([]).toJson())
      .answer(MethodName.CreatedPullRequestList, () => new CreatedPullRequestList([]).toJson())
      .answerModule("git.scanRepositories", () => new GitRepositoryScan(ScanEnd.Repository, [SampleData.project.rootPath]).toJson())
      .answerModule("git.status", () => new GitStatus("b231", "a".repeat(40), null, [], false, "f", null,
        new GitRemote("origin", "github.com", "noldova-com/trail-notes", RemoteTransport.Https)).toJson())
      .answerModule("git.diffTotals", () => new DiffTotals(3, 41, 7).toJson());
    context.changeDependency("git", true);
    context.changeDependency("git-github", true);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context },
      { provide: WindowPartTokens.shown, useValue: signal(true).asReadonly() }, ChatStoreService.provider] });
    fixture = TestBed.createComponent(WorkViewComponent);
    frame = document.createElement("div");
    frame.style.boxSizing = "border-box";
    frame.style.width = "600px";
    frame.style.height = "400px";
    frame.style.padding = "8px";
    frame.style.zoom = "2";
    frame.append(element());
    document.body.append(frame);
    fixture.autoDetectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    frame.remove();
    PullRequestActings.release(context);
    ChatPullRequests.release(context);
    PushedPullRequests.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("names the rules a merge would skip before the person confirms it, in light and dark", async () => {
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    await store.conversationInView(SampleData.conversation.id);
    await Wait.until(() => expect(element().querySelectorAll("nol-teamrun-pull-request-row")).toHaveLength(2));
    await Wait.until(() => expect(element().querySelectorAll(".repositories > li")).toHaveLength(1));
    const row = PartReads.one(element(), "nol-teamrun-pull-request-row");
    row.dispatchEvent(new PointerEvent("pointerenter"));
    await Wait.until(() => PartReads.one(row, ".nol-teamrun-row-menu"));
    PartReads.one(row, ".nol-teamrun-row-menu").click();
    await Wait.until(() => PartReads.one(document, "nol-menu .nol-teamrun-merge"));
    PartReads.one(document, "nol-menu .nol-teamrun-merge").click();
    await Wait.until(() => PartReads.one(row, ".nol-teamrun-confirm"));
    PartReads.one(row, ".nol-teamrun-confirm").click();
    await Wait.until(() => expect(PartReads.texts(row, ".rules li")).toHaveLength(2));
    await DocsShot.takeAsync("git-pull-request-question", frame);
    expect(frame.scrollHeight).toBeLessThanOrEqual(frame.clientHeight);
  });
});
