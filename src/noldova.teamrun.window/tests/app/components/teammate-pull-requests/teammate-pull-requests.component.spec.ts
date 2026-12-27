/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, signal, type WritableSignal } from "@angular/core";
import { RuntimeRequestException } from "@noldova/desktop.window";
import { BranchPullRequest, BranchQuery, CheckState, HostAccount, HostChanges, HostItem, HostPullRequestHeads, HostReference, HostSignIn, MergeMethod,
  PullRequestAction, PullRequestActions, ReferenceKind, ReferenceState, ReviewDecision } from "@noldova/git.hosting.protocol";
import { ErrorCode, EventName, MethodName, PullRequestsMatch, PushedRepository, TeammateIssueList, TeammatePullRequestList } from "@noldova/teamrun.protocol";
import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { page as screen, userEvent } from "vitest/browser";

import { TeammatePullRequestsComponent } from "../../../../src/app/components/teammate-pull-requests/teammate-pull-requests.component";
import { ChatPullRequests } from "../../../../src/app/services/chat-pull-requests";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { PullRequestActings } from "../../../../src/app/services/pull-request-actings";
import { PushedPullRequests } from "../../../../src/app/services/pushed-pull-requests";
import { TeammateOpenPullRequests } from "../../../../src/app/services/teammate-open-pull-requests";
import { Resources } from "../../../../src/resources";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { PullRequestBatches } from "../../../fixtures/pull-request-batches.fixture";
import { PullRequestSamples } from "../../../fixtures/pull-request-samples.fixture";
import { PullRequestViewPage } from "../../../fixtures/pull-request-view-page.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

@Component({
  imports: [TeammatePullRequestsComponent],
  template: "<nol-teamrun-teammate-pull-requests #work [teammateId]=\"teammateId()\" name=\"Builder\" />"
    + "<button class=\"avatar\" #avatar (click)=\"work.addIssue(avatar)\">B</button>"
})
class CountsHostComponent {
  public readonly teammateId: WritableSignal<string> = signal("t1");
}

describe("TeammatePullRequestsComponent", () => {
  const app = new PushedRepository("github.com", "noldova-com/app");
  let context: FakeWindowPartContext;
  let page: PullRequestViewPage<CountsHostComponent>;
  let answers: Map<string, BranchPullRequest>;
  let heads: HostPullRequestHeads;
  let signIn: HostSignIn;

  const record = (): void => {
    const recorded = [...answers.keys()].map(t => PullRequestSamples.recorded("app", Number(t.slice(1)), t));
    context.answer(MethodName.TeammatePullRequestList, t => (JSON.stringify(t).includes("t1") ? new TeammatePullRequestList(recorded, [app], [])
      : new TeammatePullRequestList([], [], [])).toJson());
  };
  const put = (number: number, checks: readonly CheckState[], decision?: ReviewDecision, state: ReferenceState = ReferenceState.Open): void => {
    answers.set(`b${number}`, PullRequestSamples.answer(PullRequestSamples.item("app", number, state), checks, decision));
  };
  const nameIssues = (...numbers: readonly number[]): readonly string[] => {
    context.answer(MethodName.TeammateIssueList, () => new TeammateIssueList(numbers.map(t => PullRequestSamples.namedIssue("t1", "app", t))).toJson())
      .answerModule("git-github.readReferences", PullRequestSamples.issuesTogether);
    return numbers.map(t => `Issue ${t}`);
  };
  const counts = (): string[] => [...page.element.querySelectorAll(".group")].map(t => `${t.getAttribute("data-count") ?? ""} ${t.textContent.trim()}`.trim());
  const button = (): HTMLElement => PartReads.one(page.element, ".counts");
  const openCard = (): HTMLElement => {
    button().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    return PartReads.one(document, ".card");
  };
  const texts = (root: ParentNode, selector: string): string[] => [...root.querySelectorAll(selector)].map(t => t.textContent.trim().replace(/\s+/gu, " "));
  const gotMeanwhile = new RuntimeRequestException(ErrorCode.Conflict, "Bob got it in the meantime.");
  const notices = (): readonly string[] => context.shownNotices(Resources.chatActionFailedNotice).map(t => `${t.title}: ${t.text ?? ""}`);
  const nameHeld = (...numbers: readonly number[]): string[] => {
    const holders = numbers.map(() => "t1");
    nameIssues(...numbers);
    context.answer(MethodName.TeammateIssueList, () =>
      new TeammateIssueList(numbers.map((t, index) => PullRequestSamples.namedIssue(holders[index] ?? "", "app", t))).toJson());
    return holders;
  };
  const removeFirstAsync = async (): Promise<HTMLElement> => {
    await showAsync();
    await Wait.until(() => expect(counts()).not.toEqual([]));
    const card = openCard();
    await Wait.until(() => expect(document.activeElement).toBe(card));
    PartReads.one(card, "nol-teamrun-issue-row .actions").focus();
    await userEvent.keyboard("{Enter}");
    await Wait.until(() => expect(document.activeElement?.textContent.trim()).toBe("Remove from Builder"));
    await userEvent.keyboard("{Enter}");
    return card;
  };
  const showAsync = async (): Promise<void> => {
    record();
    heads = PullRequestSamples.heads("app", [...answers.keys()].map(t => Number(t.slice(1))));
    page = await PullRequestViewPage.renderAsync(CountsHostComponent, context);
  };

  beforeEach(() => {
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    answers = new Map();
    signIn = HostSignIn.signedIn(new HostAccount("dev", null, null, ["repo"]));
    context = PullRequestBatches.serve(SampleData.createContext())
      .answer(MethodName.PullRequestsMatch, () => new PullRequestsMatch([], []).toJson())
      .answerModule("git-github.readSignIn", () => signIn.toJson())
      .answerModule("git-github.readRepositoryOrigin", PullRequestSamples.noFork)
      .answerModule("git-github.readPullRequestHeads", () => heads.toJson())
      .answerModule("git-github.readBranchPullRequest", t => (answers.get(BranchQuery.fromJson(t).branch) ?? new BranchPullRequest(null, [])).toJson());
    context.changeDependency("git", true);
    context.changeDependency("git-github", true);
  });

  afterEach(() => {
    page.fixture.destroy();
    PullRequestActings.release(context);
    ChatPullRequests.release(context);
    PushedPullRequests.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("shows how many pull requests a teammate has and how many run, then how many fail, and nothing for a teammate with none", async () => {
    put(1, [CheckState.Running]);
    put(2, [CheckState.Queued]);
    put(3, [CheckState.Succeeded]);
    await showAsync();

    await Wait.until(() => expect(counts()).toEqual(["open 3", "running 2"]));
    expect(button().getAttribute("aria-label")).toBe("Builder: 3 pull requests, 2 running");
    put(3, [CheckState.Failed]);
    context.emitModule("git-github.signInChanged", signIn.toJson());
    await Wait.until(() => expect(counts()).toEqual(["open 3", "failing 1"]));
    expect(button().getAttribute("aria-label")).toBe("Builder: 3 pull requests, 1 failing");

    page.fixture.componentInstance.teammateId.set("t2");
    await Wait.until(() => expect(page.element.querySelector(".counts")).toBeNull());
  });

  it("lists failing pull requests first, each with its repository, number, checks and review, and opens what is pressed", async () => {
    put(1, [], ReviewDecision.Waiting, ReferenceState.Draft);
    put(2, [CheckState.Succeeded], ReviewDecision.Approved);
    put(3, [CheckState.Neutral], ReviewDecision.ChangesRequested);
    put(4, [CheckState.Running]);
    put(5, [CheckState.Failed, CheckState.Failed]);
    await showAsync();
    await Wait.until(() => expect(counts()).toEqual(["open 5", "failing 1"]));

    const card = openCard();

    expect([card.getAttribute("aria-label"), PartReads.text(card, ".name"), PartReads.text(card, ".total")]).toEqual(["Builder", "Builder", "5 pull requests"]);
    expect(texts(card, ".heading")).toEqual(["Failing", "Pull requests", "Issues"]);
    expect(texts(card, ".title")).toEqual(["Change 5", "Change 4", "Change 3", "Change 2", "Change 1"]);
    expect(texts(card, ".place")).toEqual(["app#5", "app#4", "app#3", "app#2", "app#1"]);
    expect([...card.querySelectorAll(".state")].map(t => texts(t, ".check, .checks-state, .review"))).toEqual([
      ["Check 1 failed", "Check 2 failed", "Waiting for review"], ["Checks running", "Waiting for review"], ["Changes requested"],
      ["Checks passed", "Approved"], ["Draft"]]);
    expect(card.querySelector(".more")).toBeNull();
    PartReads.one(card, ".title").click();
    PartReads.one(card, ".check-link").click();
    expect(context.links).toEqual(["https://github.com/noldova-com/app/pull/5", "https://github.com/noldova-com/app/actions/runs/5"]);
    expect(texts(card, ".check-name")).toEqual(["Check 2 failed"]);
  });

  it("keeps the only pull request in its card, uncounted and without actions, while a question on it is open after it ended", async () => {
    put(1, [CheckState.Succeeded]);
    await showAsync();
    await Wait.until(() => expect(counts()).toEqual(["open 1"]));
    const actions = new PullRequestActions("a".repeat(40), "main", null, null, [MergeMethod.Squash], [], true, true, null);
    context.answerModule("git-github.readPullRequestActions", () => actions.toJson());
    const acting = PullRequestActings.of(context).actingOf(new HostReference("git-github", "noldova-com", "app", 1));
    await acting.readAsync();
    acting.ask(PullRequestAction.Approve);

    put(1, [], ReviewDecision.Waiting, ReferenceState.Closed);
    heads = PullRequestSamples.heads("app", []);
    context.emit(EventName.BranchPushed, app.toJson());
    context.emitModule("git-github.signInChanged", signIn.toJson());
    await Wait.until(() => expect(counts()).toEqual(["open"]));
    const card = openCard();
    expect([texts(card, ".title"), texts(card, ".total"), card.querySelectorAll("nol-teamrun-pull-request-question").length,
      card.querySelector("nol-teamrun-pull-request-actions")]).toEqual([["Change 1"], [], 1, null]);
    PartReads.one(card, ".nol-teamrun-cancel").click();
    await Wait.until(() => expect(page.element.querySelector(".counts")).toBeNull());
  });

  it("asks for recent answers of its own teammate when its card opens", async () => {
    put(1, [CheckState.Succeeded]);
    await showAsync();
    await Wait.until(() => expect(counts()).toEqual(["open 1"]));
    const readRecent = vi.spyOn(TeammateOpenPullRequests.of(context), "readRecent");

    const card = openCard();
    expect(readRecent.mock.calls).toEqual([["t1"]]);
    expect(texts(card, ".name, .total, .title")).toEqual(["Builder", "1 pull request", "Change 1"]);
  });

  it("shows five pull requests, 16 px apart, and the rest after a press, moving the focus to the first of them", async () => {
    for (let number = 1; number <= 7; number++)
      put(number, [CheckState.Succeeded]);
    await showAsync();
    await Wait.until(() => expect(counts()).toEqual(["open 7"]));
    let card = openCard();

    const rows = [...card.querySelectorAll("nol-teamrun-pull-request-row")].map(t => t.getBoundingClientRect());
    expect(rows).toHaveLength(5);
    expect(rows.slice(1).map((t, index) => Math.round(t.top - (rows[index]?.bottom ?? 0)))).toEqual([16, 16, 16, 16]);
    expect(PartReads.text(card, ".more")).toBe("Show 2 more pull requests");
    PartReads.one(card, ".more").click();
    await Wait.until(() => expect(document.activeElement?.textContent).toBe("Change 2"));
    expect([card.querySelectorAll("nol-teamrun-pull-request-row").length, card.querySelector(".more")]).toEqual([7, null]);

    await userEvent.keyboard("{Escape}");
    await Wait.until(() => expect(document.querySelector(".card")).toBeNull());
    answers.delete("b7");
    record();
    context.emit(EventName.TeammatePullRequestsChanged, null);
    await Wait.until(() => expect(counts()).toEqual(["open 6"]));
    card = openCard();
    await Wait.until(() => expect(PartReads.text(card, ".more")).toBe("Show 1 more pull request"));
  });

  it("counts a teammate's open issues before the pull requests, and lists them last in the card, each opened by a press", async () => {
    put(1, [CheckState.Succeeded]);
    const names = nameIssues(7, 8);
    await showAsync();

    await Wait.until(() => expect(counts()).toEqual(["issues 2", "open 1"]));
    expect(button().getAttribute("aria-label")).toBe("Builder: 2 issues, 1 pull request");
    const card = openCard();
    expect([PartReads.text(card, ".total"), texts(card, ".heading"), texts(card, ".title"), texts(card, "nol-teamrun-issue-row .place"), card.querySelector(".more")])
      .toEqual(["2 issues · 1 pull request", ["Pull requests", "Issues"], ["Change 1", ...names], ["app#7", "app#8"], null]);
    PartReads.one(card, "nol-teamrun-issue-row .title").click();
    expect(context.links).toEqual(["https://github.com/noldova-com/app/issues/7"]);
  });

  it("shows five rows in all, pull requests first, and the rest after a press", async () => {
    for (let number = 1; number <= 4; number++)
      put(number, [CheckState.Succeeded]);
    nameIssues(7, 8, 9);
    await showAsync();
    await Wait.until(() => expect(counts()).toEqual(["issues 3", "open 4"]));

    const card = openCard();
    expect([texts(card, ".title"), PartReads.text(card, ".more")])
      .toEqual([["Change 4", "Change 3", "Change 2", "Change 1", "Issue 7"], "Show 2 more issues"]);
    PartReads.one(card, ".more").click();
    await Wait.until(() => expect([card.querySelectorAll("nol-teamrun-issue-row").length, card.querySelector(".more")]).toEqual([3, null]));
    await Wait.until(() => expect(document.activeElement?.textContent).toBe("Issue 8"));
  });

  it("adds an issue from the card, whose field takes the place of its button and keeps the card open, and shows it at once", async () => {
    let numbers = [7];
    nameIssues(7);
    context.answer(MethodName.TeammateIssueList, () => new TeammateIssueList(numbers.map(t => PullRequestSamples.namedIssue("t1", "app", t))).toJson())
      .answerModule("git-github.readReference", () => PullRequestSamples.issue("app", 8).toJson())
      .answer(MethodName.TeammateIssueGive, () => {
        numbers = [7, 8];
        return null;
      });
    await showAsync();
    await Wait.until(() => expect(counts()).toEqual(["issues 1"]));
    await screen.elementLocator(button()).hover();
    const card = await Wait.until(() => PartReads.one(document, ".card"));
    const add = PartReads.one(card, ".add-issue");
    expect([add.getAttribute("aria-label"), card.querySelector("input")]).toEqual(["Add issue", null]);

    await screen.elementLocator(add).click();
    const field = await Wait.until(() => PartReads.inputOf(PartReads.one(card, "input")));
    await Wait.until(() => expect([document.activeElement, getComputedStyle(add).visibility]).toEqual([field, "hidden"]));
    await screen.elementLocator(PartReads.one(page.element, ".avatar")).hover();
    await userEvent.fill(field, "noldova-com/app#8");
    await userEvent.keyboard("{Enter}");

    await Wait.until(() => expect([texts(card, ".title"), card.querySelector("input"), document.activeElement]).toEqual([["Issue 7", "Issue 8"], null, add]));
    expect([context.requestCount("git-github.readReference"), document.querySelector(".card")]).toEqual([1, card]);
    await screen.elementLocator(add).click();
    await Wait.until(() => expect(document.activeElement).toBe(card.querySelector("input")));
    await screen.elementLocator(PartReads.one(page.element, ".avatar")).hover();
    await userEvent.keyboard("{Escape}");
    await Wait.until(() => expect([card.querySelector("input"), document.activeElement, document.querySelector(".card")]).toEqual([null, add, card]));
    await Wait.until(() => expect(document.querySelector("[role=tooltip]")?.textContent.trim()).toBe("Add issue"));
    await userEvent.keyboard("{Escape}");
    await Wait.until(() => expect([document.querySelector("[role=tooltip]"), document.querySelector(".card")]).toEqual([null, card]));
    await userEvent.keyboard("{Escape}");
    await Wait.until(() => expect(document.querySelector(".card")).toBeNull());
  });

  it("opens a card with the field for a teammate that has nothing yet, and goes away again on Escape and on a press beside it", async () => {
    nameIssues();
    await showAsync();
    const avatar = PartReads.one(page.element, ".avatar");
    expect(page.element.querySelector(".counts")).toBeNull();

    avatar.click();
    await Wait.until(() => expect(document.activeElement).toBe(PartReads.one(PartReads.one(document, ".card"), "input")));
    expect([counts(), button().getAttribute("aria-label"), texts(document, ".card .heading")]).toEqual([["issues"], "Builder", ["Issues"]]);
    await userEvent.keyboard("{Escape}");

    await Wait.until(() => expect([page.element.querySelector(".counts"), document.querySelector(".card"), document.activeElement]).toEqual([null, null, avatar]));
    avatar.click();
    await Wait.until(() => expect(document.activeElement).toBe(PartReads.one(PartReads.one(document, ".card"), "input")));
    document.body.click();

    await Wait.until(() => expect([page.element.querySelector(".counts"), document.querySelector(".card")]).toEqual([null, null]));
  });

  it("takes an issue from the teammate in a row's menu and moves the focus to the button that adds one", async () => {
    let numbers = [7, 8];
    nameIssues(7, 8);
    context.answer(MethodName.TeammateIssueList, () => new TeammateIssueList(numbers.map(t => PullRequestSamples.namedIssue("t1", "app", t))).toJson())
      .answer(MethodName.TeammateIssueGive, () => {
        numbers = [8];
        return null;
      });
    await showAsync();
    await Wait.until(() => expect(counts()).toEqual(["issues 2"]));
    const card = openCard();
    await Wait.until(() => expect(document.activeElement).toBe(card));

    PartReads.one(card, "nol-teamrun-issue-row .actions").focus();
    await userEvent.keyboard("{Enter}");
    await Wait.until(() => expect(document.activeElement?.textContent.trim()).toBe("Remove from Builder"));
    await userEvent.keyboard("{Enter}");

    await Wait.until(() => expect(texts(card, ".title")).toEqual(["Issue 8"]));
    await Wait.until(() => expect(document.activeElement).toBe(PartReads.one(card, ".add-issue")));
  });

  it("leaves an issue with the teammate that got it meanwhile, says so in a notification, and moves the focus on from the row that goes", async () => {
    const holders = nameHeld(7, 8);
    context.answer(MethodName.TeammateIssueGive, () => {
      holders[0] = "t2";
      return Promise.reject(gotMeanwhile);
    });
    const card = await removeFirstAsync();

    await Wait.until(() => expect(texts(card, ".title")).toEqual(["Issue 8"]));
    await Wait.until(() => expect(document.activeElement).toBe(PartReads.one(card, ".add-issue")));
    expect([notices(), card.querySelector("[role=alert]")]).toEqual([["Couldn't remove the issue: Bob got it in the meantime."], null]);
  });

  it("says that another teammate got the issue meanwhile also when it was the last one here", async () => {
    const holders = nameHeld(7);
    context.answer(MethodName.TeammateIssueGive, () => {
      holders[0] = "t2";
      return Promise.reject(gotMeanwhile);
    });
    await removeFirstAsync();

    await Wait.until(() => expect(document.querySelector("nol-teamrun-issue-row")).toBeNull());
    await Wait.until(() => expect(notices()).toEqual(["Couldn't remove the issue: Bob got it in the meantime."]));
  });

  it.each([{ outcome: "the issue is taken", isTaken: true }, { outcome: "another teammate got it", isTaken: false }])(
    "leaves the focus where the person moved it before the answer that $outcome", async ({ isTaken }) => {
      const holders = nameHeld(7, 8);
      const answer = new DeferredResponse();
      context.answer(MethodName.TeammateIssueGive, () => answer.promise);
      const card = await removeFirstAsync();
      await Wait.until(() => expect(context.requestCount(Resources.formatQualifiedName(MethodName.TeammateIssueGive))).toBe(1));
      const other = Required.of(card.querySelectorAll<HTMLElement>("nol-teamrun-issue-row .title")[1]);
      other.focus();
      holders[0] = "t2";
      if (isTaken)
        answer.resolve(null);
      else
        answer.reject(gotMeanwhile);

      await Wait.until(() => expect(texts(card, ".title")).toEqual(["Issue 8"]));
      await Wait.until(() => expect(notices()).toHaveLength(isTaken ? 0 : 1));
      await page.fixture.whenStable();
      expect(document.activeElement).toBe(other);
    });

  it("shows only issues for a teammate with no pull request, and says when they couldn't be read", async () => {
    nameIssues(7);
    await showAsync();
    await Wait.until(() => expect([counts(), button().getAttribute("aria-label")]).toEqual([["issues 1"], "Builder: 1 issue"]));
    expect(PartReads.text(openCard(), ".total")).toBe("1 issue");

    context.fail(MethodName.TeammateIssueList, "closed");
    context.emit(EventName.TeammateIssuesChanged, null);
    await Wait.until(() => expect(button().getAttribute("aria-label")).toBe("Builder: 1 issue, some issues couldn't be read"));
    expect(page.element.querySelectorAll(".unread")).toHaveLength(1);
  });

  it("counts no issues until they are read, beside the pull requests it has", async () => {
    put(1, [CheckState.Succeeded]);
    nameIssues(7);
    const listed = new DeferredResponse();
    context.answer(MethodName.TeammateIssueList, () => listed.promise);
    await showAsync();
    await Wait.until(() => expect([counts(), button().getAttribute("aria-label")]).toEqual([["open 1"], "Builder: 1 pull request"]));

    listed.resolve(new TeammateIssueList([PullRequestSamples.namedIssue("t1", "app", 7)]).toJson());
    await Wait.until(() => expect(button().getAttribute("aria-label")).toBe("Builder: 1 issue, 1 pull request"));
  });

  it("says a signed-out GitHub in the card and shows no number", async () => {
    put(1, []);
    signIn = HostSignIn.signedOut();
    await showAsync();

    await Wait.until(() => expect(page.element.querySelector(".unread")).not.toBeNull());
    expect([counts(), button().getAttribute("aria-label")]).toEqual([["open"], "Builder: some pull requests couldn't be read"]);
    const card = openCard();
    expect([texts(card, ".note"), card.querySelector(".total")]).toEqual([["Sign in to GitHub to see pull requests"], null]);
  });

  it("shows an older open pull request of one branch as a row with its title, number and review, counted, and opens it", async () => {
    put(1, []);
    put(2, [CheckState.Succeeded]);
    await showAsync();
    context.answerModule("git-github.readReference", () => PullRequestSamples.item("app", 1, ReferenceState.Open).toJson())
      .answer(MethodName.TeammatePullRequestList, () => new TeammatePullRequestList([PullRequestSamples.recorded("app", 1, "b2")], [app], []).toJson());
    context.emit(EventName.TeammatePullRequestsChanged, null);

    await Wait.until(() => expect([counts(), button().getAttribute("aria-label")]).toEqual([["open 1"], "Builder: 1 pull request"]));
    const card = openCard();
    expect([texts(card, ".title"), texts(card, ".place"), texts(card, ".state"), texts(card, ".note")]).toEqual([["Change 1"], ["app#1"], ["Waiting for review"], []]);
    PartReads.one(card, ".title").click();
    expect(context.links).toEqual(["https://github.com/noldova-com/app/pull/1"]);
  });

  it("counts a pull request it knows only by its number, shows its repository and number, and opens it", async () => {
    put(2, []);
    await showAsync();
    context.answerModule("git-github.readReference", () => null)
      .answer(MethodName.TeammatePullRequestList, () => new TeammatePullRequestList([PullRequestSamples.recorded("app", 1, "b2"),
        PullRequestSamples.recorded("app", 2, "b2")], [app], []).toJson());
    heads = PullRequestSamples.heads("app", [1, 2]);
    context.emit(EventName.TeammatePullRequestsChanged, null);
    context.emit(EventName.BranchPushed, app.toJson());

    await Wait.until(() => expect([counts(), button().getAttribute("aria-label")]).toEqual([["open 2"], "Builder: 2 pull requests"]));
    const card = openCard();
    expect([texts(card, ".title"), PartReads.one(card, ".numbered .title").getAttribute("aria-label"), card.querySelector(".unread")])
      .toEqual([["Change 2", "app#1"], "app #1", null]);
    PartReads.one(card, ".numbered .title").click();
    expect(context.links).toEqual(["https://github.com/noldova-com/app/pull/1"]);
  });

  it("cuts a long repository name of a pull request known by its number and keeps its number inside the card", async () => {
    const name = "customer-notifications-and-preferences-service-for-every-region";
    const repository = new PushedRepository("github.com", `noldova-com/${name}`);
    await showAsync();
    heads = PullRequestSamples.heads(name, [1]);
    context.answerModule("git-github.readReference", () => null)
      .answer(MethodName.TeammatePullRequestList, () => new TeammatePullRequestList([PullRequestSamples.recorded(name, 1, "b1")], [repository], []).toJson());
    context.emit(EventName.TeammatePullRequestsChanged, null);
    await Wait.until(() => expect(counts()).toEqual(["open 1"]));

    const card = openCard();
    const [label, number] = [".numbered .repository", ".numbered .number"].map(t => PartReads.one(card, t));
    expect([(label?.scrollWidth ?? 0) > (label?.clientWidth ?? 0), PartReads.text(card, ".numbered .number")]).toEqual([true, "#1"]);
    expect(number?.getBoundingClientRect().right).toBeLessThanOrEqual(card.getBoundingClientRect().right);
    expect(card.scrollWidth).toBe(card.clientWidth);
  });

  it("shows no numbers until every pull request is read", async () => {
    put(2, [CheckState.Failed]);
    const last = new DeferredResponse();
    context.answerModule("git-github.readBranchPullRequest", t => {
      const { branch } = BranchQuery.fromJson(t);
      return branch === "b1" ? last.promise : (answers.get(branch) ?? new BranchPullRequest(null, [])).toJson();
    });
    await showAsync();
    await Wait.until(() => expect(button().getAttribute("aria-label")).toBe("Builder: 1 pull request, 1 failing"));
    put(1, [CheckState.Succeeded]);
    record();
    heads = PullRequestSamples.heads("app", [1, 2]);
    context.emit(EventName.TeammatePullRequestsChanged, null);
    context.emit(EventName.BranchPushed, app.toJson());
    await Wait.until(() => expect([button().getAttribute("aria-label"), page.element.querySelectorAll(".count").length]).toEqual(["Builder", 0]));

    last.resolve((answers.get("b1") ?? new BranchPullRequest(null, [])).toJson());
    await Wait.until(() => expect(button().getAttribute("aria-label")).toBe("Builder: 2 pull requests, 1 failing"));
  });

  it("opens the Changes view and closes", async () => {
    put(1, []);
    await showAsync();
    await Wait.until(() => expect(counts()).toEqual(["open 1"]));
    const changes = PartReads.one(openCard(), ".changes");

    expect(changes.getAttribute("aria-label")).toBe("Work");
    changes.click();
    await Wait.until(() => expect(document.querySelector(".card")).toBeNull());
    expect(context.shownViews).toEqual(["teamrun.chatChanges"]);
  });

  it("opens when the pointer rests on the counts and the keyboard reaches them, cuts a long name and keeps the number", async () => {
    const reference = new HostReference("git-github", "noldova-com", "customer-notifications-and-preferences-service-for-every-region", 1);
    answers.set("b1", PullRequestSamples.answer(new HostItem(reference, ReferenceKind.PullRequest, ReferenceState.Open, "CustomerNotification".repeat(12),
      "https://github.com/noldova-com/app/pull/1", null, 1, null, 0, new HostChanges(1, 1, 1, "b1", "main", "a".repeat(40))), []));
    await showAsync();
    await Wait.until(() => expect(counts()).toEqual(["open 1"]));

    await screen.elementLocator(button()).hover();
    await Wait.until(() => expect(document.querySelector(".card")).not.toBeNull());
    const card = PartReads.one(document, ".card");
    const [repository, number, title] = [".repository", ".number", ".title"].map(t => PartReads.one(card, t));
    expect((repository?.scrollWidth ?? 0) > (repository?.clientWidth ?? 0)).toBe(true);
    expect(number?.getBoundingClientRect().right).toBeLessThanOrEqual(card.getBoundingClientRect().right);
    expect(title?.getBoundingClientRect().height).toBe(36);
    await screen.elementLocator(title as HTMLElement).hover();
    await Wait.until(() => expect(document.querySelector("[role=tooltip]")?.textContent.trim()).toBe("CustomerNotification".repeat(12)));
    await userEvent.keyboard("{Escape}");
    await userEvent.tab();
    await Wait.until(() => expect([document.activeElement, document.querySelector(".card") === null]).toEqual([button(), false]));
  });
});
