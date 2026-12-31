/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { FailureCode } from "@noldova/desktop.protocol";
import { RuntimeRequestException, WindowPartTokens } from "@noldova/desktop.window";
import { HostChanges, HostItem, HostReference, MergeMethod, MergeRule, MergeRuleKind, PullRequestActionAnswer, PullRequestActionOutcome, PullRequestActions,
  PullRequestBlock, ReferenceKind, ReferenceState, ReviewDecision } from "@noldova/git.hosting.protocol";
import { DefaultTheme, ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { page, userEvent } from "vitest/browser";

import { PullRequestRowComponent } from "../../../../src/app/components/pull-request-row/pull-request-row.component";
import { ChatPullRequest } from "../../../../src/app/models/chat-pull-request";
import { PullRequestActings } from "../../../../src/app/services/pull-request-actings";
import { PullRequestWatch } from "../../../../src/app/services/pull-request-watch";
import { Resources } from "../../../../src/resources";
import { DeferredResponse } from "../../../fixtures/deferred-response.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { FocusPlace } from "../../../fixtures/focus-place.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { PointedRow } from "../../../fixtures/pointed-row.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("PullRequestRowComponent", () => {
  const title = "Keep the list's place when a note is saved while the trail's photos are still being read from the disk";
  const failed = new MergeRule(MergeRuleKind.FailedCheck, "Windows x64");
  const seen = "4f2c91a".padEnd(40, "0");
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<PullRequestRowComponent>;

  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const more = (): HTMLElement => PartReads.one(element(), ".nol-teamrun-row-menu");
  const menu = (): string[] => [...document.querySelectorAll("nol-menu [role^=menuitem]")].map(t => t.textContent.replace("chevron_right", "").trim());
  const row = (name: string): HTMLElement => PartReads.one(document, `nol-menu .nol-teamrun-${name}`);
  const questionText = (selector: string): string | undefined => PartReads.text(element(), `nol-teamrun-pull-request-question ${selector}`);
  const press = (name: string): void => PartReads.one(element(), `.nol-teamrun-${name}`).click();
  const pressTwice = (name: string): void => {
    PartReads.one(element(), `.nol-teamrun-${name}`).dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 2 }));
  };
  const sent = (): readonly unknown[] => context.requests.filter(t => t.method === "git-github.changePullRequest").map(t => t.parameters);
  const actionsOf = (reviewBlock: PullRequestBlock | null, methods: readonly MergeMethod[], rules: readonly MergeRule[] = [], canSkip: boolean = true,
    canClose: boolean = true): PullRequestActions => new PullRequestActions(seen, "main", reviewBlock, null, methods, rules, canSkip, canClose, null);
  const openMenuAsync = async (actions: PullRequestActions): Promise<void> => {
    context.answerModule("git-github.readPullRequestActions", () => actions.toJson())
      .answerModule("git-github.changePullRequest", () => new PullRequestActionAnswer(PullRequestActionOutcome.Accepted).toJson());
    await page.elementLocator(PartReads.one(element(), ".title")).hover();
    await Wait.until(() => more());
    more().click();
    await Wait.until(() => expect(menu().length).toBeGreaterThan(0));
  };
  const tooltip = (): string | undefined => document.querySelector("[role=tooltip]")?.textContent.trim();

  beforeEach(() => {
    AppearanceFixture.apply(DefaultTheme.theme, ThemeMode.Light);
    context = SampleData.createContext();
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }] });
    fixture = TestBed.createComponent(PullRequestRowComponent);
    const item = new HostItem(new HostReference("git-github", "noldova-com", "app", 1), ReferenceKind.PullRequest, ReferenceState.Open, title,
      "https://github.com/noldova-com/app/pull/1", null, 1, null, 0, new HostChanges(1, 1, 1, "b1", "main", "a".repeat(40)));
    fixture.componentRef.setInput("item", new ChatPullRequest(item, null, ReviewDecision.Waiting, []));
    element().style.width = "1000px";
    fixture.autoDetectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    PullRequestActings.release(context);
    PullRequestWatch.release(context);
    AppearanceFixture.reset();
  });

  it("gives the whole title in a tooltip once it no longer fits on two lines, and no tooltip while it does", async ({ onTestFailed }) => {
    await fixture.whenStable();
    const button = PartReads.one(element(), ".title");
    const place = FocusPlace.read();
    onTestFailed(() => console.error(`Before the Tab press ${place}.`));
    await userEvent.tab();
    expect([document.activeElement, tooltip()]).toEqual([button, undefined]);

    button.blur();
    element().style.width = "200px";
    await page.elementLocator(button).hover();

    await Wait.until(() => expect(tooltip()).toBe(title));
  });

  it("moves, hides and covers nothing in a row under the pointer", async () => {
    context.answerModule("git-github.readPullRequestActions", () => actionsOf(null, [MergeMethod.Squash]).toJson());
    element().style.width = "300px";
    await page.elementLocator(PartReads.one(element(), ".title")).hover();
    await Wait.until(() => more());

    const changes = new HostChanges(128, 46, 3, "b1", "main", "a".repeat(40));
    for (const name of ["Fix the map", title]) {
      const { item } = fixture.componentInstance.item();
      fixture.componentRef.setInput("item", new ChatPullRequest(new HostItem(item.reference, item.kind, item.state, name, item.url, null, 1, null, 0, changes), null,
        ReviewDecision.Waiting, []));
      fixture.componentRef.setInput("hasLines", true);
      await fixture.whenStable();
      PartReads.one(element(), ".removed");
      expect(await PointedRow.changesAsync(PartReads.one(element(), ".row"))).toEqual([]);
    }
  });

  it("lights the row and shows its button only under the pointer, while its menu is open or for the keyboard, not for the focus a click leaves", async () => {
    context.answerModule("git-github.readPullRequestActions", () => actionsOf(null, [MergeMethod.Squash]).toJson());
    const isLit = (): boolean => getComputedStyle(PartReads.one(element(), ".row"), "::before").backgroundColor !== "rgba(0, 0, 0, 0)";
    const seen = (): unknown[] => [isLit(), getComputedStyle(PartReads.one(element(), ".act")).opacity];
    await page.elementLocator(PartReads.one(element(), ".title")).hover();
    await userEvent.click(await Wait.until(() => more()));
    await Wait.until(() => expect(menu().length).toBeGreaterThan(0));
    await userEvent.unhover(element());
    const open = seen();
    await userEvent.click(more());
    await Wait.until(() => expect(menu()).toEqual([]));
    const pointed = seen();
    await userEvent.unhover(element());
    const left = [...seen(), element().contains(document.activeElement)];
    await userEvent.tab({ shift: true });

    expect([open, pointed, left]).toEqual([[true, "1"], [true, "1"], [false, "0", true]]);
    expect([...seen(), element().contains(document.activeElement)]).toEqual([true, "1", true]);
  });

  it("shows no button to an account that may do nothing, nor on a pull request that has ended", async () => {
    context.answerModule("git-github.readPullRequestActions",
      () => new PullRequestActions(seen, "main", PullRequestBlock.NoRight, PullRequestBlock.NoRight, [], [], false, false, null).toJson());
    await page.elementLocator(PartReads.one(element(), ".title")).hover();
    await Wait.until(() => expect(context.requestCount("git-github.readPullRequestActions")).toBe(1));
    await fixture.whenStable();
    const reader = element().querySelector(".nol-teamrun-row-menu");
    const item = fixture.componentInstance.item().item;
    fixture.componentRef.setInput("item", ChatPullRequest.ofItem(new HostItem(item.reference, item.kind, ReferenceState.Merged, title, item.url, null, 1, 2, 0,
      item.changes)));
    await fixture.whenStable();

    expect([reader, element().querySelector("nol-teamrun-pull-request-actions")]).toEqual([null, null]);
  });

  it("offers what the account may do and sends an approval only after the person's click in the question", async () => {
    await openMenuAsync(actionsOf(null, [MergeMethod.Squash]));
    expect(menu()).toEqual(["Approve…", "Request changes…", "Merge…", "Close…"]);

    row("approve").click();
    await Wait.until(() => expect(document.activeElement).toBe(PartReads.one(element(), ".box")));
    expect([questionText(".heading"), questionText(".commit"), questionText(".nol-teamrun-confirm"), sent().length])
      .toEqual(["Approve #1?", "On commit\u00A04f2c91a", "Approve", 0]);
    expect(PartReads.one(element(), ".box").getAttribute("aria-label")).toBe(`Approve #1? ${title}`);

    const after = new DeferredResponse();
    context.answerModule("git-github.readPullRequestActions", () => after.promise);
    press("confirm");
    await Wait.until(() => expect(element().querySelector(".box")).toBeNull());
    expect(sent()).toEqual([expect.objectContaining({ action: "Approve", commitId: seen, baseBranch: "main" })]);
    expect(context.requestCount("git-github.readPullRequestActions")).toBe(2);
    expect(document.activeElement).toBe(PartReads.one(element(), ".title"));
    after.resolve(null);
  });

  it("wants a text for requested changes, and Cancel sends nothing", async () => {
    await openMenuAsync(actionsOf(null, [MergeMethod.Squash]));
    row("request-changes").click();
    await Wait.until(() => expect(document.activeElement).toBe(PartReads.one(element(), ".nol-teamrun-comment")));
    const confirm = PartReads.buttonOf(PartReads.one(element(), ".nol-teamrun-confirm"));
    const before = confirm.disabled;
    await userEvent.type(PartReads.one(element(), ".nol-teamrun-comment"), "Keep the old format.");
    await Wait.until(() => expect(confirm.disabled).toBe(false));
    press("cancel");
    await Wait.until(() => expect(element().querySelector(".box")).toBeNull());

    expect([before, sent().length]).toEqual([true, 0]);
    expect(document.activeElement).toBe(PartReads.one(element(), ".title"));
  });

  it("leaves the focus where the person moved it while the action was on its way", async () => {
    const other = document.createElement("button");
    document.body.append(other);
    onTestFinished(() => other.remove());
    await openMenuAsync(actionsOf(null, [MergeMethod.Squash]));
    row("approve").click();
    await Wait.until(() => expect(document.activeElement).toBe(PartReads.one(element(), ".box")));
    const answer = new DeferredResponse();
    context.answerModule("git-github.changePullRequest", () => answer.promise);
    press("confirm");
    other.focus();
    answer.resolve(new PullRequestActionAnswer(PullRequestActionOutcome.Accepted).toJson());
    await Wait.until(() => expect(element().querySelector(".box")).toBeNull());

    expect(document.activeElement).toBe(other);
  });

  it("keeps the question open with the reason, Cancel and another look when a rule newly stands in the way of the merge", async () => {
    await openMenuAsync(actionsOf(null, [MergeMethod.Squash]));
    row("merge").click();
    await Wait.until(() => expect(questionText(".heading")).toBe("Merge #1?"));
    context.answerModule("git-github.changePullRequest", () => new PullRequestActionAnswer(PullRequestActionOutcome.RulesChanged).toJson())
      .answerModule("git-github.readPullRequestActions", () => actionsOf(null, [MergeMethod.Squash], [failed], false).toJson());
    press("confirm");
    await Wait.until(() => expect(questionText(".notice")).toBe(`${Resources.actingRulesChanged} It can't merge yet: the check “Windows x64” failed.`));

    expect([questionText(".heading"), PartReads.texts(element(), ".buttons button")]).toEqual(["Merge #1?", ["Cancel", "Look again"]]);
    press("cancel");
    await Wait.until(() => expect(element().querySelector(".box")).toBeNull());
  });

  it("keeps its menu's button beside the line counts in a wide panel, and gives the text of requested changes the question's whole width", async () => {
    const panel = document.createElement("div");
    panel.style.container = "nol-teamrun-work / inline-size";
    panel.style.width = "70rem";
    element().replaceWith(panel);
    panel.append(element());
    onTestFinished(() => panel.remove());
    fixture.componentRef.setInput("hasLines", true);
    await openMenuAsync(actionsOf(null, [MergeMethod.Squash]));
    const edges = [PartReads.one(element(), ".lines").getBoundingClientRect().right, more().getBoundingClientRect().left];
    row("request-changes").click();
    await Wait.until(() => PartReads.one(element(), ".nol-teamrun-comment"));
    const box = PartReads.one(element(), ".box");
    const inside = box.clientWidth - 2 * Number.parseFloat(getComputedStyle(box).paddingInlineStart);

    expect(edges[0]).toBeLessThanOrEqual(edges[1] ?? 0);
    expect(PartReads.one(element(), ".nol-teamrun-comment").getBoundingClientRect().width).toBeCloseTo(inside, 0);
  });

  it("names the ways to merge in a submenu, and asks twice before a merge that skips a rule", async () => {
    await openMenuAsync(actionsOf(PullRequestBlock.Own, [MergeMethod.Squash, MergeMethod.Merge], [failed]));
    expect(menu()).toEqual(["Merge and skip the rules", "Close…", Resources.actingOwnNote]);

    row("merge").click();
    await Wait.until(() => expect(menu().slice(3)).toEqual(["Squash and merge…", "Create a merge commit…"]));
    row("merge-method").click();
    await Wait.until(() => expect(questionText(".text")).toBe("1 rule stands in the way."));
    expect([questionText(".heading"), questionText(".commit")]).toEqual(["Merge #1 and skip the rules?", "Squash and merge into main, commit\u00A04f2c91a"]);
    press("confirm");
    await Wait.until(() => expect(PartReads.texts(element(), ".rules li")).toEqual(["The check “Windows x64” failed"]));
    expect([questionText(".nol-teamrun-confirm"), sent().length]).toEqual(["Merge anyway", 0]);
    expect(getComputedStyle(PartReads.one(element(), ".rules li")).listStyleType).toBe("disc");
    pressTwice("confirm");
    expect(sent()).toEqual([]);
    press("confirm");
    await Wait.until(() => expect(sent()).toEqual([expect.objectContaining({ mergeMethod: "Squash", skippedRules: [failed.toJson()] })]));
  });

  it("says in the open question that there is a newer commit, and offers no merge until the person has looked again", async () => {
    const newer = "7dcb09b".padEnd(40, "0");
    await openMenuAsync(actionsOf(null, [MergeMethod.Squash]));
    row("merge").click();
    await Wait.until(() => expect(questionText(".heading")).toBe("Merge #1?"));
    context.answerModule("git-github.readPullRequestActions",
      () => new PullRequestActions(newer, "main", null, null, [MergeMethod.Squash], [], false, true, null).toJson());
    const item = fixture.componentInstance.item().item;
    fixture.componentRef.setInput("item", ChatPullRequest.ofItem(new HostItem(item.reference, item.kind, item.state, title, item.url, null, 1, null, 0,
      new HostChanges(1, 1, 1, "b1", "main", newer))));
    await Wait.until(() => expect(questionText(".notice")).toBe("There's a newer commit now, 7dcb09b. Nothing was done."));
    const offered = element().querySelector(".nol-teamrun-confirm");
    press("look-again");
    await Wait.until(() => expect(questionText(".commit")).toBe("Squash and merge into main, commit\u00A07dcb09b"));

    expect([offered, questionText(".notice"), questionText(".nol-teamrun-confirm"), sent().length]).toEqual([null, undefined, "Merge", 0]);
  });

  it("merges the one way there is from its own row, and shows a refusal with the question still open", async () => {
    await openMenuAsync(actionsOf(null, [MergeMethod.Rebase]));
    context.answerModule("git-github.changePullRequest", () => new PullRequestActionAnswer(PullRequestActionOutcome.Refused, "It's locked.").toJson());
    row("merge").click();
    await Wait.until(() => expect(questionText(".commit")).toBe("Rebase and merge into main, commit\u00A04f2c91a"));
    press("confirm");
    await Wait.until(() => expect(questionText(".notice")).toBe("GitHub refused it: It's locked."));

    expect([questionText(".heading"), questionText(".nol-teamrun-confirm")]).toEqual(["Merge #1?", "Merge"]);
  });

  it("closes after a question, and offers only another look while it doesn't know what became of it", async () => {
    await openMenuAsync(actionsOf(null, [MergeMethod.Squash]));
    context.answerModule("git-github.changePullRequest", () => new PullRequestActionAnswer(PullRequestActionOutcome.Unanswered).toJson())
      .answerModule("git-github.readPullRequestActions", () => {
        throw new RuntimeRequestException(FailureCode.Disconnected, "The connection ended.");
      });
    row("close").click();
    await Wait.until(() => expect(questionText(".text")).toBe(Resources.actingCloseText));
    expect([questionText(".heading"), questionText(".nol-teamrun-confirm")]).toEqual(["Close #1 without merging?", "Close it"]);
    press("confirm");
    await Wait.until(() => expect(questionText(".notice")).toBe(Resources.actingUnsure));
    const held = [PartReads.buttonOf(PartReads.one(element(), ".nol-teamrun-cancel")).disabled, element().querySelector(".nol-teamrun-confirm")];
    context.answerModule("git-github.readPullRequestActions",
      () => new PullRequestActions(seen, "main", PullRequestBlock.NotOpen, PullRequestBlock.NotOpen, [], [], false, false, null).toJson());
    const { item } = fixture.componentInstance.item();
    context.answerModule("git-github.readReference", () => new HostItem(item.reference, item.kind, ReferenceState.Closed, title, item.url, null, 1, 2, 0,
      item.changes).toJson());
    press("look-again");
    await Wait.until(() => expect(element().querySelector(".box")).toBeNull());

    expect([...held, sent().length]).toEqual([true, null, 1]);
  });
});
