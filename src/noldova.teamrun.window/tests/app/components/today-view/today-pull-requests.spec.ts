/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { onTestFinished } from "vitest";
import { page, userEvent } from "vitest/browser";

import "@noldova/context.core";
import { RuntimeRequestException } from "@noldova/desktop.window";
import { BranchPullRequest, BranchQuery, CheckState, HostAccount, HostingNames, HostSignIn, MergeMethod, MergeRule, MergeRuleKind,
  PullRequestActions, PullRequestBlock, ReferenceState, ReviewDecision } from "@noldova/git.hosting.protocol";
import { MethodName, PushedRepository, TeammateIdParams, TeammateIssueList, TeammatePullRequestList, WorkList } from "@noldova/teamrun.protocol";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";

import { PullRequestActings } from "../../../../src/app/services/pull-request-actings";
import { Resources } from "../../../../src/resources";
import { AccessibilityFixture } from "../../../fixtures/accessibility.fixture";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { PullRequestBatches } from "../../../fixtures/pull-request-batches.fixture";
import { PullRequestSamples } from "../../../fixtures/pull-request-samples.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { TodayPart } from "../../../fixtures/today-part.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("Pull requests on Today", () => {
  const app = new PushedRepository("github.com", "noldova-com/app");
  const signIn = HostSignIn.signedIn(new HostAccount("monalisa", null, null, ["repo"]));
  let today: TodayPart;
  let owners: Map<number, readonly string[]>;
  let answers: Map<string, BranchPullRequest>;

  const put = (number: number, teammateIds: readonly string[], check: CheckState, state: ReferenceState = ReferenceState.Open,
    decision: ReviewDecision = ReviewDecision.Approved): void => {
    owners.set(number, teammateIds);
    answers.set(`b${number}`, PullRequestSamples.answer(PullRequestSamples.item("app", number, state), [check], decision));
  };
  const offer = (methods: readonly MergeMethod[], block: PullRequestBlock | null = null, rules: readonly MergeRule[] = [],
    commit: string = PullRequestSamples.changes.headCommit): void => {
    today.context.answerModule("git-github.readPullRequestActions", () =>
      new PullRequestActions(commit, "main", null, block, methods, rules, false, true, null).toJson());
  };
  const mergeReads = (): number => today.context.requests.filter(t => t.method === "git-github.readPullRequestActions").length;
  const readAgainAsync = async (): Promise<void> => {
    const reads = today.context.requests.length;
    today.context.emitModule("git-github.signInChanged", signIn.toJson());
    await Wait.until(() => expect(today.context.requests.slice(reads).filter(t => t.method === PullRequestBatches.method).length).toBeGreaterThan(0));
    await today.settleAsync();
  };
  const pullRequests = (): readonly string[] => [...today.element().querySelectorAll("nol-teamrun-today-pull-request")].map(t =>
    [".name", ".nol-teamrun-today-open", ".nol-teamrun-today-source"].map(u => PartReads.text(t, u)).join(" | "));
  const showAsync = async (width?: string): Promise<void> => {
    today.context.answerModule("git-github.readPullRequestHeads", () => PullRequestSamples.heads("app", [...owners.keys()]).toJson());
    await today.openAsync(width);
    await Wait.until(() => expect(today.context.requests.some(t => t.method === "git-github.readBranchPullRequest")).toBe(owners.size > 0));
  };

  beforeEach(() => {
    AppearanceFixture.apply();
    owners = new Map();
    answers = new Map();
    today = new TodayPart();
    PullRequestBatches.serve(today.context)
      .answer(MethodName.TeammatePullRequestList, t => {
        const { teammateId } = TeammateIdParams.fromJson(t);
        const own = [...owners].filter(([, ids]) => ids.includes(teammateId)).map(([number]) => PullRequestSamples.recorded("app", number, `b${number}`));
        return new TeammatePullRequestList(own, own.length === 0 ? [] : [app], []).toJson();
      })
      .answerModule("git-github.readSignIn", () => signIn.toJson())
      .answerModule("git-github.readReferences", PullRequestSamples.issuesTogether)
      .answerModule("git-github.readBranchPullRequest", t => (answers.get(BranchQuery.fromJson(t).branch) ?? new BranchPullRequest(null, [])).toJson());
    today.context.changeDependency("git", true);
    today.context.changeDependency("git-github", true);
  });

  afterEach(() => {
    today.release();
    AppearanceFixture.reset();
  });

  it("says that a check failed while none of its teammates works, and opens the pull request", async () => {
    put(1, ["builder"], CheckState.Failed);
    put(2, ["tester", "writer"], CheckState.Failed);
    put(3, ["designer"], CheckState.Succeeded);
    today.works = new WorkList([today.work("w1", "Draw the map", 4, "c1", "writer")], []);
    await showAsync();

    await Wait.until(() => expect(pullRequests()).toEqual(["Builder | Check failed Change 1 | #1"]));
    expect([today.headings(), today.buttons(today.row("Builder"))]).toEqual([["Needs you 1", "Working now 1"], []]);
    await today.pressAsync(Required.of(today.row("Builder").querySelector<HTMLElement>(".nol-teamrun-today-open")));
    expect(today.context.links).toEqual(["https://github.com/noldova-com/app/pull/1"]);
    today.endReply("w1");

    await Wait.until(() => expect(pullRequests()).toHaveLength(2));
  });

  it("offers Merge once GitHub says that nothing stands in its way, and asks before it merges", async () => {
    put(1, ["builder"], CheckState.Succeeded);
    offer([MergeMethod.Squash]);
    await showAsync();
    await Wait.until(() => expect(pullRequests()).toEqual(["Builder | Ready to merge Change 1 | #1"]));
    await today.pressAsync(today.button(today.row("Builder"), Resources.actingMergeLabel));
    const question = Required.of(today.row("Builder").querySelector("nol-teamrun-pull-request-question"));

    expect(question.contains(document.activeElement)).toBe(true);
    await today.pressAsync(today.button(today.row("Builder"), Resources.cancelLabel));
    expect(document.activeElement).toBe(today.row("Builder").querySelector(".nol-teamrun-today-open"));
  });

  it("keeps the same room behind counts of one and of two digits", async () => {
    for (let number = 1; number <= 12; number++)
      put(number, number === 1 ? ["builder", "writer"] : ["builder"], CheckState.Running);
    today.context.answer(MethodName.TeammateIssueList, () => new TeammateIssueList([...Array.from({ length: 12 }, (_, i) =>
      PullRequestSamples.namedIssue("builder", "app", 40 + i)), PullRequestSamples.namedIssue("writer", "app", 99)]).toJson());
    today.works = new WorkList([today.work("w1", "Draw the map", 4, "c1", "builder"), today.work("w2", "Write the notes", 5, "c1", "writer")], []);
    await showAsync("480px");
    const counts = (name: string): readonly string[] => [...today.row(name).querySelectorAll("[data-count]")].map(t => t.textContent.trim());
    await Wait.until(() => expect([counts("Builder"), counts("Writer")]).toEqual([["12", "12", "12"], ["1", "1", "1"]]));
    const signs = (name: string): readonly DOMRect[] => [...today.row(name).querySelectorAll("[data-count] > :first-child")].map(t => t.getBoundingClientRect());
    const numbers = [...today.row("Builder").querySelectorAll("[data-count] > .count")].map(t => t.getBoundingClientRect());

    for (const [index, sign] of signs("Writer").entries())
      AppearanceFixture.expectPixels(sign.left, Required.of(signs("Builder")[index]).left);
    for (const [index, sign] of signs("Builder").slice(1).entries())
      expect(sign.left - Required.of(numbers[index]).right).toBeGreaterThan(5);
  });

  it("keeps the whole list behind a teammate's counts inside a narrow window", async () => {
    const { innerWidth: width, innerHeight: height } = window;
    onTestFinished(() => page.viewport(width, height));
    await page.viewport(480, 830);
    put(1, ["builder"], CheckState.Failed);
    today.works = new WorkList([today.work("w1", "Draw the map", 4, "c1", "builder")], []);
    await showAsync("480px");
    await Wait.until(() => expect(today.row("Builder").querySelector("[data-count=failing]")).not.toBeNull());
    Required.of(today.row("Builder").querySelector<HTMLElement>("button.counts")).dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    await Wait.until(() => {
      const card = Required.of(document.querySelector(".card")).getBoundingClientRect();
      expect([card.width > 300, card.left > 0, card.right < window.innerWidth]).toEqual([true, true, true]);
    });
  });

  it("lets the person choose among several ways to merge", async () => {
    put(1, ["builder"], CheckState.Succeeded);
    offer([MergeMethod.Squash, MergeMethod.Rebase]);
    await showAsync();
    await Wait.until(() => expect(pullRequests()).toHaveLength(1));
    await today.pressAsync(today.button(today.row("Builder"), Resources.actingMergeLabel));
    const items = [...document.querySelectorAll<HTMLElement>("[nol-menu-item]")];
    expect(items.map(t => t.textContent.trim())).toEqual([MergeMethod.Squash, MergeMethod.Rebase].map(t => Resources.actingMethodMenuLabels[t]));
    items[1]?.click();
    await today.settleAsync();

    expect(PullRequestActings.of(today.context).asked().map(t => t.item.reference.number)).toEqual([1]);
  });

  it("offers no Merge while a review asks for changes, and doesn't ask GitHub about it", async () => {
    put(1, ["builder"], CheckState.Succeeded, ReferenceState.Open, ReviewDecision.ChangesRequested);
    put(2, ["builder"], CheckState.Succeeded);
    offer([MergeMethod.Squash]);
    await showAsync();
    await Wait.until(() => expect(pullRequests()).toEqual(["Builder | Ready to merge Change 2 | #2"]));

    expect(mergeReads()).toBe(1);
  });

  it.each<[string, CheckState, () => void]>([
    ["GitHub doesn't know yet", CheckState.Succeeded, (): void => offer([], PullRequestBlock.NotKnown)],
    ["it conflicts", CheckState.Succeeded, (): void => offer([], PullRequestBlock.Conflict)],
    ["its checks run", CheckState.Running, (): void => offer([MergeMethod.Squash])],
    ["it has a newer commit", CheckState.Succeeded, (): void => offer([MergeMethod.Squash], null, [], "b".repeat(40))]
  ])("offers no Merge while %s", async (_, check, answer) => {
    put(1, ["builder"], check);
    answer();
    await showAsync();
    await today.settleAsync();
    await Wait.until(() => expect(mergeReads()).toBe(check === CheckState.Succeeded ? 1 : 0));

    expect([pullRequests(), today.headings()]).toEqual([[], []]);
  });

  it("asks GitHub again each time the pull request is read again, and not when the page is shown again", async () => {
    put(1, ["builder"], CheckState.Succeeded);
    offer([], PullRequestBlock.Conflict);
    await showAsync();
    await Wait.until(() => expect(mergeReads()).toBe(1));
    await today.concealAsync();
    await today.revealAsync();
    await today.settleAsync();
    expect([mergeReads(), pullRequests()]).toEqual([1, []]);
    offer([MergeMethod.Squash]);
    await readAgainAsync();
    await Wait.until(() => expect(pullRequests()).toEqual(["Builder | Ready to merge Change 1 | #1"]));
    offer([], PullRequestBlock.Conflict);
    await readAgainAsync();
    await Wait.until(() => expect(pullRequests()).toEqual([]));

    expect(mergeReads()).toBe(3);
  });

  it.each<[string, readonly CheckState[], readonly MergeRule[]]>([
    ["checks GitHub hadn't named yet", [], [new MergeRule(MergeRuleKind.FailedCheck, "Windows x64")]],
    ["a review that was missing", [CheckState.Succeeded], [new MergeRule(MergeRuleKind.MissingReview)]]
  ])("offers Merge once the same commit has passed %s", async (_, checks, rules) => {
    put(1, ["builder"], CheckState.Succeeded);
    answers.set("b1", PullRequestSamples.answer(PullRequestSamples.item("app", 1, ReferenceState.Open), checks, ReviewDecision.Approved));
    offer([MergeMethod.Squash], null, rules);
    await showAsync();
    await Wait.until(() => expect(mergeReads()).toBe(1));
    await today.settleAsync();
    expect(pullRequests()).toEqual([]);
    put(1, ["builder"], CheckState.Succeeded);
    offer([MergeMethod.Squash]);
    await readAgainAsync();

    await Wait.until(() => expect(pullRequests()).toEqual(["Builder | Ready to merge Change 1 | #1"]));
  });

  it("asks about three pull requests at a time, and about none while GitHub wants it to wait", async () => {
    const answered: DeferredResponse[] = [];
    for (let number = 1; number <= 5; number++)
      put(number, ["builder"], CheckState.Succeeded);
    today.context.answerModule("git-github.readPullRequestActions", () => {
      const answer = new DeferredResponse();
      answered.push(answer);
      return answer.promise;
    });
    await showAsync();
    await Wait.until(() => expect(mergeReads()).toBe(3));
    await today.settleAsync();
    expect(mergeReads()).toBe(3);
    answered[0]?.resolve(null);
    await Wait.until(() => expect(mergeReads()).toBe(4));
    answered[1]?.reject(new RuntimeRequestException("Unavailable", "The rate limit is used up.",
      { [HostingNames.rateLimitedUntilDetail]: Date.now() + Resources.minuteMilliseconds }));
    await today.settleAsync();

    expect(mergeReads()).toBe(4);
  });

  it("gives the title the room beside Merge on a narrow page, and keeps each row on one line", async () => {
    put(1, ["builder"], CheckState.Succeeded);
    put(2, ["tester"], CheckState.Failed);
    offer([MergeMethod.Squash]);
    await showAsync("480px");
    await Wait.until(() => expect(pullRequests()).toHaveLength(2));
    const row = today.row("Builder");

    expect(Required.of(row.querySelector(".state")).checkVisibility()).toBe(false);
    AppearanceFixture.expectPixels(row.getBoundingClientRect().height, today.row("Tester").getBoundingClientRect().height);
    expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth);
  });

  it.each(["900px", "480px"])("keeps each count in a column of its own, and opens the list under a resting pointer, at %s wide", async width => {
    for (let number = 1; number <= 12; number++)
      put(number, ["builder"], CheckState.Running);
    put(20, ["tester"], CheckState.Running);
    today.context.answer(MethodName.TeammateIssueList, () => new TeammateIssueList([...Array.from({ length: 11 }, (_, t) =>
      PullRequestSamples.namedIssue("builder", "app", 100 + t)), PullRequestSamples.namedIssue("tester", "app", 200)]).toJson());
    today.works = new WorkList([today.work("w1", "One", 4, "c1", "builder"), today.work("w2", "Two", 6, "c2", "tester")], []);
    await showAsync(width);
    const placesOf = (name: string): readonly number[] =>
      [...today.row(name).querySelectorAll(".group")].map(t => t.getBoundingClientRect().left);
    await Wait.until(() => expect(["Builder", "Tester"].map(t => PartReads.texts(today.row(t), ".group"))).toEqual([["11", "12", "12"], ["1", "1", "1"]]));

    for (const [index, left] of placesOf("Builder").entries())
      AppearanceFixture.expectPixels(left, Required.of(placesOf("Tester")[index]));
    expect(document.querySelector(".card")).toBeNull();
    await userEvent.hover(Required.of(today.row("Builder").querySelector("button.counts")));
    await Wait.until(() => expect(document.querySelector(".card .name")?.textContent).toBe("Builder"));
  });

  it("works by keyboard, in high contrast and for a screen reader with pull requests", async () => {
    put(1, ["builder"], CheckState.Succeeded);
    put(2, ["tester"], CheckState.Failed);
    offer([MergeMethod.Squash]);
    await showAsync();
    await Wait.until(() => expect(pullRequests()).toHaveLength(2));

    expect(AccessibilityFixture.expectNamed(today.element())).toBeGreaterThan(0);
    expect(await AccessibilityFixture.expectKeyboardAsync(today.element())).toBeGreaterThan(0);
    expect(await AccessibilityFixture.expectVisibleForcedAsync(today.element())).toBeGreaterThan(0);
  });
});
