/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";

import { ProviderKindInstallation, ProviderKindInstallState } from "@noldova/teamrun.protocol";
import { TooltipDirective } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";

import { ProviderListComponent } from "../../../../src/app/components/provider-list/provider-list.component";
import { UsageLevel } from "../../../../src/app/enums/usage-level";
import { ProviderListGroup } from "../../../../src/app/models/provider-list-group";
import { ProviderRow } from "../../../../src/app/models/provider-row";
import { ResetChoice } from "../../../../src/app/models/reset-choice";
import { ResetOffer } from "../../../../src/app/models/reset-offer";
import { UsageMeter } from "../../../../src/app/models/usage-meter";
import { Resources } from "../../../../src/resources";
import { CutTooltip } from "../../../fixtures/cut-tooltip.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { ProviderListHost } from "../../../fixtures/provider-list-host.fixture";
import { ThemeCase } from "../../../fixtures/theme-case.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("ProviderListComponent", () => {
  let fixture: ComponentFixture<ProviderListHost>;
  let root: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({});
    fixture = TestBed.createComponent(ProviderListHost);
    fixture.autoDetectChanges();
    await fixture.whenStable();
    root = PartReads.elementOf(fixture.nativeElement);
  });

  it("says it is empty while it has no groups", () => {
    expect([PartReads.text(root, ".nol-teamrun-list-empty"), root.querySelector(".nol-teamrun-provider-list, .nol-teamrun-lower-part")])
      .toEqual(["None yet.", null]);
  });

  it("heads each group with its name and count, and lists its rows labelled by the group", async () => {
    fixture.componentInstance.groups
      .set([ProviderListHost.group([ProviderListHost.row("a1", "Desk"), ProviderListHost.row("a2", "Home")], [ProviderListHost.found()])]);
    await Wait.until(() => expect(root.querySelectorAll(".nol-teamrun-item")).toHaveLength(3));

    expect([PartReads.one(root, ".nol-teamrun-provider-part").getAttribute("aria-label"), PartReads.text(root, ".nol-teamrun-group-name"),
      PartReads.text(root, ".nol-teamrun-group-count"), PartReads.one(root, ".nol-teamrun-provider-list").getAttribute("aria-label"),
      PartReads.texts(root, ".nol-teamrun-item-name"), PartReads.texts(root, ".test-step"), PartReads.texts(root, ".test-menu")])
      .toEqual(["Your providers", "Codex", "3", "Codex", ["Desk", "Home", "Found"], ["Sign in Desk", "Sign in Home"], ["Menu Desk", "Menu Home"]]);
  });

  it("puts its lower groups under what stands between, in the same columns, and hides them while they aren't shown", async () => {
    fixture.componentInstance.groups.set([ProviderListHost.group([ProviderListHost.row("a1", "Desk")])]);
    fixture.componentInstance.lowerGroups.set([ProviderListHost.group([ProviderListHost.row("a2", "A much longer name")])]);
    await Wait.until(() => expect(root.querySelectorAll(".nol-teamrun-item")).toHaveLength(2));
    const lower = PartReads.one(root, ".nol-teamrun-lower-part");
    const hidden = [lower.id, lower.getAttribute("aria-label"), lower.hidden, PartReads.one(lower, ".nol-teamrun-item").getClientRects().length];

    fixture.componentInstance.lowerShown.set(true);
    await Wait.until(() => expect(lower.hidden).toBe(false));
    const [upper, under] = [PartReads.one(root, ".nol-teamrun-item"), PartReads.one(lower, ".nol-teamrun-item")];
    const between = PartReads.one(root, ".test-between").getBoundingClientRect();
    const starts = [upper, under].map(t => [".nol-teamrun-account", ".nol-teamrun-plan-tag", ".nol-teamrun-limit"]
      .map(u => Math.round(PartReads.one(t, u).getBoundingClientRect().left)));

    expect([hidden, upper.getBoundingClientRect().bottom <= between.top, between.bottom <= under.getBoundingClientRect().top])
      .toEqual([["test-lower", "Disabled", true, 0], true, true]);
    expect(starts[0]).toEqual(starts[1]);
  });

  it("shows a problem in the limits' place with the row's step right after it, and no second step or limits", async () => {
    const usual = ProviderListHost.row("a2", "Home");
    fixture.componentInstance.groups.set([ProviderListHost.group([new ProviderRow(ProviderListHost.provider("a1", "Desk"), "Sign-in expired", "nol-teamrun-status-dot",
      "me@example.com", "", false, false, false, null, null, "Pro", usual.limits, null, "Sign-in expired", null), usual])]);
    await Wait.until(() => expect(root.querySelectorAll(".nol-teamrun-item")).toHaveLength(2));
    const [expired, plain] = [...root.querySelectorAll<HTMLElement>(".nol-teamrun-item")].map(t => PartReads.elementOf(t));
    const problem = PartReads.one(PartReads.elementOf(expired), ".nol-teamrun-row-problem-text").getBoundingClientRect();
    const step = PartReads.one(PartReads.elementOf(expired), ".test-step").getBoundingClientRect();
    const limit = PartReads.one(PartReads.elementOf(plain), ".nol-teamrun-limit").getBoundingClientRect();

    expect([expired?.querySelectorAll(".test-step").length, expired?.querySelector(".nol-teamrun-limit, .nol-teamrun-account-warning"),
      Math.abs(problem.left - limit.left) <= 1, step.left >= problem.right]).toEqual([1, null, true, true]);
  });

  it("keeps the account on the name's line and says what the row has more to say on a line under it, up to the menu, the key and the warning side by side", async () => {
    const usual = ProviderListHost.row("a1", "Desk");
    fixture.componentInstance.groups.set([ProviderListHost.group([new ProviderRow(usual.provider, "Signed in", "nol-teamrun-status-dot", "me@example.com", "", false, false,
      false, null, null, "Pro", usual.limits, null, "Weekly limit used up", null, "Runs on the API key Team"), ProviderListHost.row("a2", "Home")])]);
    await Wait.until(() => expect(root.querySelectorAll(".nol-teamrun-item")).toHaveLength(2));
    const boxOf = (selector: string): DOMRect => PartReads.one(root, selector).getBoundingClientRect();
    const [name, account, key, warning] = [".nol-teamrun-item-name", ".nol-teamrun-account", ".nol-teamrun-api-key-in-use", ".nol-teamrun-account-warning"].map(boxOf);
    const menu = boxOf(".test-menu");

    expect([account?.top === name?.top, key?.left === account?.left, (key?.top ?? 0) >= (account?.bottom ?? Infinity), warning?.top === key?.top,
      (warning?.left ?? 0) >= (key?.right ?? Infinity), menu.top < (key?.top ?? 0), root.querySelectorAll(".nol-teamrun-item-more").length])
      .toEqual([true, true, true, true, true, true, 1]);
  });

  it("leaves out a group's note, notice and actions when it has none", async () => {
    fixture.componentInstance.groups.set([ProviderListHost.group([ProviderListHost.row("a1", "Desk")])]);
    await Wait.until(() => expect(root.querySelector(".nol-teamrun-item")).not.toBeNull());

    expect(root.querySelector(".nol-teamrun-group-note, .nol-teamrun-group-notice, .nol-teamrun-group-actions")).toBeNull();
  });

  it("heads a group with its note and its actions, and puts its install notice between the head and the rows", async () => {
    fixture.componentInstance.kindActionsShown.set(true);
    fixture.componentInstance.groups.set([new ProviderListGroup("codex", "Codex", [ProviderListHost.row("a1", "Desk")], [], "Preview",
      new ProviderKindInstallation("codex", ProviderKindInstallState.Installed, null, 0, 0, null, null, true, null, null, "Restart to finish."))]);
    await Wait.until(() => expect(root.querySelector(".nol-teamrun-group-notice")).not.toBeNull());
    const heading = PartReads.one(root, ".nol-teamrun-group-heading").getBoundingClientRect();
    const actions = PartReads.one(root, ".nol-teamrun-group-actions").getBoundingClientRect();
    const notice = PartReads.one(root, ".nol-teamrun-group-notice").getBoundingClientRect();
    const item = PartReads.one(root, ".nol-teamrun-item").getBoundingClientRect();

    expect([PartReads.text(root, ".nol-teamrun-group-note"), PartReads.text(root, ".nol-teamrun-group-actions .test-kind"), PartReads.text(root, ".nol-teamrun-group-notice"),
      heading.right <= actions.left, heading.bottom <= notice.top, notice.bottom <= item.top])
      .toEqual(["Preview", "Add Codex", "Restart to finish.", true, true, true]);
  });

  it("leaves out the account line and the plan when it has neither, and shows the limits note in place of limits", async () => {
    fixture.componentInstance.groups.set([ProviderListHost.group([new ProviderRow(ProviderListHost.provider("a1", "Desk"), "Signed in", "nol-teamrun-status-dot", "", "",
      false, false, false, null, null, Resources.noPlanTag, [], "No limits read yet.", null, null)])]);
    await Wait.until(() => expect(root.querySelector(".nol-teamrun-no-limits")).not.toBeNull());
    const cell = PartReads.one(root, ".nol-teamrun-limits-cell").getBoundingClientRect();
    const note = PartReads.one(root, ".nol-teamrun-no-limits").getBoundingClientRect();

    expect([root.querySelector(".nol-teamrun-account, .nol-teamrun-plan-tag, .nol-teamrun-limit"), PartReads.text(root, ".nol-teamrun-no-limits"),
      note.left >= cell.left && note.right <= cell.right]).toEqual([null, "No limits read yet.", true]);
  });

  it("dims the name of a provider that is turned off", async () => {
    fixture.componentInstance.groups.set([ProviderListHost.group([new ProviderRow(ProviderListHost.provider("a1", "Desk", false), "Off", "nol-teamrun-status-dot",
      "me@example.com", "", false, false, false, null, null, "Pro", [], null, null, null), ProviderListHost.row("a2", "Home")])]);
    await Wait.until(() => expect(root.querySelectorAll(".nol-teamrun-item")).toHaveLength(2));
    const names = [...root.querySelectorAll<HTMLElement>(".nol-teamrun-item-name")];

    expect([names.map(t => t.classList.contains("nol-teamrun-unavailable")), names.map(t => getComputedStyle(t).opacity)])
      .toEqual([[true, false], ["0.5", "1"]]);
  });

  describe.each(ThemeCase.every.filter(t => t.forcedColors === "none"))("in $look", ({ mode }) => {
    beforeEach(() => AppearanceFixture.apply(FixtureTheme.theme, mode));

    afterEach(() => AppearanceFixture.reset());

    it("names a row's status on its dot, and shows its warning, its command and a noted account, tinting the row", async () => {
      fixture.componentInstance.groups.set([ProviderListHost.group([new ProviderRow(ProviderListHost.provider("a1", "Desk"), "Signed in", "nol-teamrun-status-dot",
        "Sign in again", "", true, false, false, null, null, "Pro", [], null, "The sign-in expires soon.", "codex login"), ProviderListHost.row("a2", "Home")])]);
      await Wait.until(() => expect(root.querySelectorAll(".nol-teamrun-item")).toHaveLength(2));
      const items = [...root.querySelectorAll<HTMLElement>(".nol-teamrun-item")];
      const accounts = [...root.querySelectorAll<HTMLElement>(".nol-teamrun-account")];

      expect([PartReads.one(root, ".nol-teamrun-status-dot").getAttribute("aria-label"), PartReads.text(root, ".nol-teamrun-account-warning"),
        PartReads.text(root, ".nol-teamrun-account-command"), accounts.map(t => t.classList.contains("nol-teamrun-account-note")),
        accounts.map(t => getComputedStyle(t).color === AppearanceFixture.readColor(FixtureTheme.theme, mode, "text-muted")),
        items.map(t => t.classList.contains("nol-teamrun-item-warning")),
        getComputedStyle(PartReads.elementOf(items[0])).backgroundColor !== getComputedStyle(PartReads.elementOf(items[1])).backgroundColor,
        root.querySelectorAll(".nol-teamrun-account-warning, .nol-teamrun-account-command").length])
        .toEqual(["Signed in", "The sign-in expires soon.", "codex login", [true, false], [true, false], [true, false], true, 2]);
    });

    it("opens a row's full resets with an arrow in the icon color", async () => {
      const provider = ProviderListHost.provider("a1", "Desk");
      const choice = new ResetChoice(provider, "r1", "Full reset", "Use it?");
      fixture.componentInstance.groups.set([ProviderListHost.group([new ProviderRow(provider, "Signed in", "nol-teamrun-status-dot", "me@example.com", "", false,
        false, false, null, null, "Pro", [], null, null, null, null, new ResetOffer("2 full resets", choice, [choice]))])]);

      await Wait.until(() => expect(PartReads.text(root, ".nol-teamrun-resets-text")).toBe("2 full resets"));
      (await AppearanceFixture.parkPointerAsync()).remove();

      expect(getComputedStyle(PartReads.one(root, ".nol-teamrun-resets-chevron")).color)
        .toBe(AppearanceFixture.readColor(FixtureTheme.theme, mode, "icon-color"));
    });

    it("shows a limit with no percent without a meter, and a critical meter in its own color, its bar as wide as its percent", async () => {
      fixture.componentInstance.groups.set([ProviderListHost.group([new ProviderRow(ProviderListHost.provider("a1", "Desk"), "Signed in", "nol-teamrun-status-dot",
        "me@example.com", "", false, false, false, null, null, "Pro", [new UsageMeter("5h", null, "Unknown", UsageLevel.Normal, "Five hours"),
          new UsageMeter("Week", 50, "50%", UsageLevel.Critical, "A week")], null, null, null), ProviderListHost.row("a2", "Home")])]);
      await Wait.until(() => expect(root.querySelectorAll(".nol-teamrun-limit")).toHaveLength(3));
      const limits = [...root.querySelectorAll<HTMLElement>(".nol-teamrun-limit")];
      const unknown = PartReads.elementOf(limits[0]);
      const meter = PartReads.one(PartReads.elementOf(limits[1]), ".nol-teamrun-meter");
      const bar = PartReads.one(meter, ".nol-teamrun-meter-bar").getBoundingClientRect();
      const texts = [...root.querySelectorAll<HTMLElement>(".nol-teamrun-meter-text")];
      const colors = texts.map(t => getComputedStyle(t).color);

      expect([unknown.querySelector(".nol-teamrun-meter"), unknown.querySelectorAll(".nol-teamrun-meter-room").length, meter.classList.contains("nol-teamrun-meter-critical"),
        texts.map(t => t.classList.contains("nol-teamrun-meter-critical")), Math.abs(bar.width - meter.clientWidth / 2) <= 1,
        colors.map(t => [t === AppearanceFixture.readColor(FixtureTheme.theme, mode, "error"), t === AppearanceFixture.readColor(FixtureTheme.theme, mode, "avatar-amber-text")])])
        .toEqual([null, 1, true, [false, true, false], true, [[false, false], [true, false], [false, true]]]);
    });
  });

  it("shows a limit's hover text only when it has one", async () => {
    const limits = [new UsageMeter("5h", 50, "50% left", UsageLevel.Normal, "Five hours"), new UsageMeter("Credits", null, "12 left", UsageLevel.Normal, "")];
    const row = new ProviderRow(ProviderListHost.provider("a1", "Desk"), "Signed in", "nol-teamrun-status-dot", "me@example.com", "", false, false, false, null,
      null, "Pro", limits, null, null, null);
    fixture.componentInstance.groups.set([ProviderListHost.group([row])]);
    await Wait.until(() => expect(root.querySelectorAll(".nol-teamrun-limit")).toHaveLength(2));
    const tooltips = fixture.debugElement.queryAll(By.css(".nol-teamrun-limit")).map(t => t.injector.get(TooltipDirective));

    for (const tooltip of tooltips)
      tooltip.show();

    expect(tooltips.map(t => t.isShown)).toEqual([true, false]);
  });

  it("lays a row out as name, plan, limits and then its step before its menu, all inside the row", async () => {
    fixture.componentInstance.groups.set([ProviderListHost.group([ProviderListHost.row("a1", "Desk")])]);
    await Wait.until(() => expect(root.querySelector(".nol-teamrun-item")).not.toBeNull());
    const item = PartReads.one(root, ".nol-teamrun-item").getBoundingClientRect();
    const boxes = [".nol-teamrun-item-name", ".nol-teamrun-plan-tag", ".nol-teamrun-limit", ".test-step", ".test-menu"].map(t => PartReads.one(root, t).getBoundingClientRect());

    expect([boxes.every((t, i) => i === 0 || (boxes[i - 1]?.right ?? Number.POSITIVE_INFINITY) <= t.left),
      boxes.every(t => t.left >= item.left && t.right <= item.right && t.top >= item.top && t.bottom <= item.bottom),
      PartReads.text(root, ".nol-teamrun-plan-tag"), PartReads.text(root, ".nol-teamrun-limit-label"), PartReads.text(root, ".nol-teamrun-meter-text"),
      PartReads.one(root, ".nol-teamrun-meter").classList.contains("nol-teamrun-meter-warning")]).toEqual([true, true, "Pro", "5h", "40%", true]);
  });

  it("marks a failed row and names the provider it shares a sign-in with", async () => {
    fixture.componentInstance.groups
      .set([ProviderListHost.group([ProviderListHost.row("a1", "Desk", true), ProviderListHost.row("a2", "Home", false, "Desk")])]);
    await Wait.until(() => expect(root.querySelectorAll(".nol-teamrun-item")).toHaveLength(2));

    expect([[...root.querySelectorAll(".nol-teamrun-item")].map(t => t.classList.contains("nol-teamrun-item-failed")),
      PartReads.text(root, ".nol-teamrun-account-failed"), PartReads.text(root, ".nol-teamrun-same-account")])
      .toEqual([[true, false], "Not logged in.", Resources.formatSameSignIn("Desk")]);
  });

  it("puts its question in place of the account, plan and limits of the row it asks about", async () => {
    fixture.componentInstance.groups.set([ProviderListHost.group([ProviderListHost.row("a1", "Desk")])]);
    fixture.componentInstance.asking.set("a1");
    await Wait.until(() => expect(root.querySelector(".nol-teamrun-question")).not.toBeNull());

    expect([PartReads.one(root, ".nol-teamrun-question").id, PartReads.text(root, ".nol-teamrun-question"),
      root.querySelector(".nol-teamrun-account, .nol-teamrun-plan-tag, .nol-teamrun-limit"), PartReads.one(root, ".nol-teamrun-item").classList.contains("nol-teamrun-asking")])
      .toEqual([ProviderListComponent.questionIdOf("a1"), "Remove it?", null, true]);
  });

  it("keeps the row it asks about free of the failed and warning tints, its warning and its limits note", async () => {
    fixture.componentInstance.groups.set([ProviderListHost.group([new ProviderRow(ProviderListHost.provider("a1", "Desk"), "Error", "nol-teamrun-status-dot",
      "Not logged in.", "", false, true, true, null, null, "Pro", [], "No limits read yet.", "The sign-in expires soon.", null)])]);
    await Wait.until(() => expect(root.querySelector(".nol-teamrun-no-limits")).not.toBeNull());
    const before = [...PartReads.one(root, ".nol-teamrun-item").classList].filter(t => t.startsWith("nol-teamrun-item-")).sort();

    fixture.componentInstance.asking.set("a1");
    await Wait.until(() => expect(root.querySelector(".nol-teamrun-question")).not.toBeNull());

    expect([before, [...PartReads.one(root, ".nol-teamrun-item").classList].filter(t => t.startsWith("nol-teamrun-item-")),
      root.querySelector(".nol-teamrun-no-limits, .nol-teamrun-account-warning")]).toEqual([["nol-teamrun-item-failed", "nol-teamrun-item-warning"], [], null]);
  });

  it("shows a found profile's folder and its state with its plan", async () => {
    fixture.componentInstance.groups.set([ProviderListHost.group([], [ProviderListHost.found()])]);
    await Wait.until(() => expect(root.querySelector(".nol-teamrun-found-item")).not.toBeNull());

    expect([PartReads.text(root, ".nol-teamrun-found-folder"), PartReads.text(root, ".nol-teamrun-found-account"), PartReads.text(root, ".nol-teamrun-found-state")])
      .toEqual(["D:\\profiles\\found", "you@example.com", `Not added${Resources.titleSeparator}Plus`]);
  });

  it("shows a found profile's state alone when it has no plan, with its actions at the row's end", async () => {
    fixture.componentInstance.groups.set([ProviderListHost.group([], [ProviderListHost.found(null)])]);
    await Wait.until(() => expect(root.querySelector(".nol-teamrun-found-item")).not.toBeNull());
    const item = PartReads.one(root, ".nol-teamrun-found-item").getBoundingClientRect();
    const state = PartReads.one(root, ".nol-teamrun-found-state").getBoundingClientRect();
    const action = PartReads.one(root, ".nol-teamrun-found-item .test-found").getBoundingClientRect();

    expect([PartReads.text(root, ".nol-teamrun-found-state"), PartReads.text(root, ".test-found"), state.right <= action.left, action.right <= item.right])
      .toEqual(["Not added", "Add Found", true, true]);
  });

  it("shows an account's cut name and command, and a found profile's cut name and folder, whole in a tooltip", async () => {
    fixture.componentInstance.groups.set([ProviderListHost.group([new ProviderRow(ProviderListHost.provider("a1", "Desk"), "Signed in", "nol-teamrun-status-dot",
      "Sign in again", "", true, false, false, null, null, "Pro", [], null, null, "codex login")], [ProviderListHost.found()])]);
    await Wait.until(() => expect(root.querySelectorAll(".nol-teamrun-item-name")).toHaveLength(2));

    expect([...root.querySelectorAll<HTMLElement>(".nol-teamrun-item-name, .nol-teamrun-account-command, .nol-teamrun-found-folder")].map(t => CutTooltip.of(t)))
      .toEqual(["Desk", "codex login", "Found", "D:\\profiles\\found"]);
  });
});
