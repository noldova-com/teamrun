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
import { BranchPullRequest, BranchQuery, CheckState, HostAccount, HostChanges, HostCheck, HostItem, HostItemList, HostPullRequestHeads, HostReference,
  HostSignIn, PullRequestHeadsQuery, ReferenceKind, ReferenceState, ReviewDecision } from "@noldova/git.hosting.protocol";
import { DiffTotals, GitRemote, GitRepositoryScan, GitStatus, RemoteTransport, ScanEnd } from "@noldova/git.protocol";
import { ChatMember, ChatWrittenFolders, CreatedPullRequestList, MethodName, PullRequestsMatch, PushedRepository, TeammateIdParams, TeammateIssueList,
  TeammatePullRequestList } from "@noldova/teamrun.protocol";
import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import type { FakeWindowPartContext } from "../fixtures/fake-window-part-context.fixture";
import { PullRequestBatches } from "../fixtures/pull-request-batches.fixture";
import { PullRequestSamples } from "../fixtures/pull-request-samples.fixture";
import { Required } from "../fixtures/required.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";
import { TeammateFixture } from "../fixtures/teammate.fixture";
import { Wait } from "../fixtures/wait.fixture";
import { WorkViewComponent } from "../../src/app/components/work-view/work-view.component";
import { ChatPullRequests } from "../../src/app/services/chat-pull-requests";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { PushedPullRequests } from "../../src/app/services/pushed-pull-requests";

describe("the git page's docs shot of the Work view", () => {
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
  const press = (selector: string, text: string): void => {
    const found = [...element().querySelectorAll<HTMLElement>(selector)].find(t => t.textContent.trim().startsWith(text));
    Required.of(found).click();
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
    put("trail-notes", 230, "Read the notes once", CheckState.Running);
    put("trail-notes", 229, "Add a distance to each trail note", CheckState.Succeeded, ReviewDecision.Approved);
    put("trail-notes", 228, "Name each photo", CheckState.Succeeded);
    put("trail-api", 64, "Answer faster when a trail has many notes", CheckState.Running);
    put("trail-api", 62, "Return the trail's bounds with its notes", CheckState.Succeeded);
    put("trail-docs", 12, "Say how to record a trail", CheckState.Succeeded);
    context = PullRequestBatches.serve(SampleData.createContext());
    const data = new TeammateFixture(context);
    data.teammates = [TeammateFixture.plain("builder", "Builder"), TeammateFixture.plain("reviewer", "Reviewer"), TeammateFixture.plain("tester", "Tester")];
    data.members = data.teammates.map(t => new ChatMember(SampleData.conversation.id, t.id, SampleData.timestamp, null, false));
    const own = new Map([["builder", [231, 64, 229, 62]], ["reviewer", [230, 228]]]);
    const issues = [PullRequestSamples.issue("trail-notes", 214, ReferenceState.Open, "Keep a note's photos when its trail is renamed"),
      PullRequestSamples.issue("trail-notes", 209, ReferenceState.Open, "Show the distance in miles for people who choose it"),
      PullRequestSamples.issue("trail-api", 61, ReferenceState.Open, "List the rules a note must follow")];
    context.answer(MethodName.TeammateIssueList, () => new TeammateIssueList(issues.map(t =>
      PullRequestSamples.namedIssue(t.reference.number === 61 ? "reviewer" : "builder", t.reference.repository, t.reference.number))).toJson())
      .answerModule("git-github.readReferences", () => new HostItemList(issues).toJson());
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
      .answer(MethodName.CreatedPullRequestList, () => new CreatedPullRequestList([
        PullRequestSamples.created(SampleData.conversation.id, "trail-docs", 12, "b12")]).toJson())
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
    frame.style.height = "610px";
    frame.style.padding = "8px";
    frame.style.zoom = "2";
    frame.append(element());
    document.body.append(frame);
    fixture.autoDetectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    frame.remove();
    ChatPullRequests.release(context);
    PushedPullRequests.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("shows every chat's open work, the failing group open and the others folded, in light and dark", async () => {
    const store = ChatStoreService.of(context);
    await Wait.until(() => expect(store.loaded()).toBe(true));
    await store.conversationInView(SampleData.conversation.id);
    press("[role=radio]", "All chats");
    await Wait.until(() => expect([...element().querySelectorAll(".group")].map(t => t.querySelectorAll(".title").length)).toEqual([6, 0, 0]));
    await Wait.until(() => expect(element().querySelectorAll(".count")).toHaveLength(3));
    await Wait.until(() => expect(element().querySelectorAll(".repositories > li")).toHaveLength(1));
    await DocsShot.takeAsync("git-work-view", frame);
    expect(frame.scrollHeight).toBeLessThanOrEqual(frame.clientHeight);
  });
});
