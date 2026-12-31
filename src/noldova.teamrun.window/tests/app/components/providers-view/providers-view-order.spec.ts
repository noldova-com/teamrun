/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { getDebugNode } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import {
  AccountOrder, AuthStatus, Harness, MethodName, PlanUsage, PlanUsageParams, PlanWindow, PlanWindowName, Provider, ProviderIdentity, ProviderIdParams,
  ProviderListModelsParams, ProviderModel, Teammate
} from "@noldova/teamrun.protocol";
import { TooltipDirective } from "@noldova/ui.components.angular";
import { AppearanceFixture } from "@noldova/ui.components.angular/testing";
import { page, userEvent } from "vitest/browser";

import { ProvidersViewComponent } from "../../../../src/app/components/providers-view/providers-view.component";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { ClockService } from "../../../../src/app/services/clock.service";
import { TimeFormatService } from "../../../../src/app/services/time-format.service";
import { Resources } from "../../../../src/resources";
import { FakeClock } from "../../../fixtures/fake-clock.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("ProvidersViewComponent with one order for a provider's accounts", () => {
  const now = Date.parse(SampleData.timestamp);
  const hour = 3_600_000;
  const times = new TimeFormatService();
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ProvidersViewComponent>;
  let order: AccountOrder | null;
  let used: Map<string, number>;
  let providers: Provider[];
  let models: Map<string, readonly string[]>;
  let teammates: Teammate[];
  let clock: FakeClock;

  const provider = (id: string, label: string, enabled: boolean = true, serverAddress: string | null = null): Provider =>
    new Provider(id, "claude", label, `/profiles/${id}`, AuthStatus.LoggedIn, new ProviderIdentity(`${id}@example.com`, "max"), "1.0", SampleData.timestamp, null,
      SampleData.timestamp, enabled, false, null, null, serverAddress);
  const at = (hours: number): string => new Date(now + hours * hour).toISOString();
  const plan = (id: string): PlanUsage => {
    const percent = used.get(id) ?? 0;
    const hours = providers.findIndex(t => t.id === id) + 1;
    return new PlanUsage("claude", id, [new PlanWindow(PlanWindowName.FiveHour, percent, at(hours)), new PlanWindow(PlanWindowName.Weekly, 20, at(hours * 24))],
      SampleData.timestamp, null, percent === 100, percent === 100 ? at(hours) : null);
  };
  const element = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const part = <T extends HTMLElement = HTMLElement>(selector: string, root: ParentNode = element()): T => Required.of(root.querySelector<T>(selector));
  const rows = (): HTMLElement[] => [...element().querySelectorAll<HTMLElement>(".nol-teamrun-your-providers .nol-teamrun-item")];
  const row = (label: string): HTMLElement => Required.of(rows().find(t => part(".nol-teamrun-item-name", t).textContent?.trim() === label));
  const labels = (): (string | undefined)[] => rows().map(t => part(".nol-teamrun-item-name", t).textContent?.trim());
  const chips = (): (string | undefined)[] => rows().map(t => t.querySelector(".nol-teamrun-order-chip")?.textContent?.trim());
  const line = (): string | undefined => element().querySelector(".nol-teamrun-order-line")?.textContent?.trim();
  const saved = (): AccountOrder[] => context.allParametersOf(MethodName.AccountOrderSet).map(t => AccountOrder.fromJson(t));
  const settle = async (): Promise<void> => {
    await fixture.whenStable();
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    await fixture.whenStable();
  };
  const click = async (target: HTMLElement): Promise<void> => {
    target.click();
    await settle();
  };
  const create = async (reportsLimits: boolean = true, limits: number = providers.filter(t => t.enabled).length * 2): Promise<void> => {
    context = SampleData.createContext()
      .answer(MethodName.ProviderKindList, () => [{ ...SampleData.claude.toJson(), reportsLimits }])
      .answer(MethodName.ProviderList, () => providers.map(t => t.toJson()))
      .answer(MethodName.ProviderToolList, () => [])
      .answer(MethodName.TeammateList, () => teammates.map(t => t.toJson()))
      .answer(MethodName.ProviderModelCatalog, t => SampleData.catalog((models.get(String(ProviderListModelsParams.fromJson(t).providerId)) ?? ["opus", "sonnet", "haiku"])
        .map((id, index) => new ProviderModel(id, `Claude ${id}`, "Fixture", [], index === 0, null, true))))
      .answer(MethodName.AccountOrderList, () => Object.isNull(order) ? [] : [order.toJson()])
      .answer(MethodName.AccountOrderSet, t => {
        order = AccountOrder.fromJson(t).fittedTo(providers.map(u => u.id));
        return order.toJson();
      })
      .answer(MethodName.AccountOrderUse, t => {
        order = Required.of(order).with({ inUse: ProviderIdParams.fromJson(t).providerId });
        return order.toJson();
      })
      .answer(MethodName.PlanUsageRead, t => plan(String(PlanUsageParams.fromJson(t).providerId)).toJson())
      .answer(MethodName.ProviderCheck, t => Required.of(providers.find(u => u.id === ProviderIdParams.fromJson(t).providerId)).toJson());
    clock = new FakeClock(now);
    TestBed.configureTestingModule({
      providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: ClockService, useValue: clock }]
    });
    fixture = TestBed.createComponent(ProvidersViewComponent);
    fixture.autoDetectChanges();
    element().style.width = "60rem";
    await Wait.until(() => expect(rows()).toHaveLength(providers.length));
    if (reportsLimits)
      await Wait.until(() => expect(element().querySelectorAll(".nol-teamrun-your-providers .nol-teamrun-limit")).toHaveLength(limits));
    await settle();
  };

  beforeEach(() => {
    order = new AccountOrder("claude", true, ["p1", "p2", "p3"], [], false, "p1");
    used = new Map([["p1", 30]]);
    models = new Map();
    teammates = [];
    providers = [provider("p1", "Studio"), provider("p2", "Home"), provider("p3", "Main")];
  });

  afterEach(() => {
    ChatStoreService.release(context);
    TestBed.resetTestingModule();
  });

  it("shows nothing of it to a person with one enabled account, or on a provider whose limits TeamRun can't read", async () => {
    order = null;
    providers = [provider("p1", "Studio"), provider("p2", "Home", false)];
    await create();
    const one = element().querySelectorAll(".nol-teamrun-one-account, .nol-teamrun-order-arrows, .nol-teamrun-order-chip, .nol-teamrun-order-soonest").length;
    ChatStoreService.release(context);
    TestBed.resetTestingModule();
    providers = [provider("p1", "Studio"), provider("p2", "Home")];
    await create(false);

    expect([one, element().querySelector(".nol-teamrun-one-account")]).toEqual([0, null]);
  });

  it("offers one switch, off, with two accounts, and turns the order on by the names, saying what is in use and next and when each resets", async () => {
    order = null;
    await create();
    const toggle = part<HTMLInputElement>(".nol-teamrun-one-account input");
    const before = [toggle.checked, labels(), chips(), line(), element().querySelectorAll(".nol-teamrun-order-arrows, .nol-teamrun-order-resets").length];

    await click(toggle);

    expect(before).toEqual([false, ["Home", "Main", "Studio"], [undefined, undefined, undefined], undefined, 0]);
    expect(saved().map(t => [t.enabled, t.providerIds, t.leftOut])).toEqual([[true, ["p2", "p3", "p1"], []]]);
    expect([labels(), chips()]).toEqual([["Home", "Main", "Studio"], ["In use", undefined, "Next"]]);
    expect(line()).toBe("All teammates on Claude Code use Home. When its usage runs out, they go on with Studio.");
    const [five, week] = [now + 2 * hour, now + 48 * hour];
    const fiveText = new Date(five).toDateString() === new Date(now).toDateString() ? times.time(five) : times.weekdayTime(five);
    expect(part(".nol-teamrun-order-resets", row("Home")).textContent?.trim()).toBe(`Resets 5h ${fiveText}, week ${times.weekdayTime(week)}`);
    expect(toggle.checked).toBe(true);

    await click(toggle);
    expect([Required.of(saved().at(-1)).enabled, chips(), line()]).toEqual([false, [undefined, undefined, undefined], undefined]);
  });

  it("goes by the list, or by the account that resets soonest once its box is on", async () => {
    await create();
    const byList = chips();

    await click(part(".nol-teamrun-order-soonest input"));

    expect(byList).toEqual(["In use", "Next", undefined]);
    expect(Required.of(saved().at(-1)).resetsSoonestFirst).toBe(true);
    used = new Map([["p1", 100]]);
    order = Required.of(order).with({ providerIds: ["p1", "p3", "p2"] });
    ChatStoreService.release(context);
    TestBed.resetTestingModule();
    await create();
    expect([labels(), chips()]).toEqual([["Studio", "Main", "Home"], [undefined, "Next", "In use"]]);
  });

  it("names another account as the next one once the reset of the one it named has passed while the tab is open", async () => {
    order = Required.of(order).with({ resetsSoonestFirst: true });
    await create();
    const before = [chips(), line()];

    clock.advance(2.5 * hour);
    await settle();

    expect([before[0], chips()]).toEqual([["In use", "Next", undefined], ["In use", undefined, "Next"]]);
    expect([before[1]?.includes("Home"), line()?.includes("Main")]).toEqual([true, true]);
  });

  it("moves an account up and down by its arrows and keeps the focus on them, with none past the ends", async () => {
    await create();
    const arrows = (label: string): HTMLButtonElement[] => [...row(label).querySelectorAll<HTMLButtonElement>(".nol-teamrun-order-arrows button")];
    const ends = [arrows("Studio").map(t => t.disabled), arrows("Home").map(t => t.disabled), arrows("Main").map(t => t.disabled)];

    await click(Required.of(arrows("Main")[0]));
    const kept = document.activeElement === arrows("Main")[0];
    await click(Required.of(arrows("Main")[0]));

    expect(ends).toEqual([[true, false], [false, false], [false, true]]);
    expect(arrows("Main").map(t => t.getAttribute("aria-label"))).toEqual([`${Resources.moveUpLabel} Main`, `${Resources.moveDownLabel} Main`]);
    expect(saved().map(t => t.providerIds.join())).toEqual(["p1,p3,p2", "p3,p1,p2"]);
    expect([labels(), kept]).toEqual([["Main", "Studio", "Home"], true]);
    await Wait.until(() => expect(document.activeElement).toBe(arrows("Main")[1]));
    await click(Required.of(arrows("Main")[1]));
    expect(labels()).toEqual(["Studio", "Main", "Home"]);
  });

  it("puts all teammates on an account with Use now, which a used-up account doesn't take", async () => {
    used = new Map([["p3", 100]]);
    await create();
    const [home, main] = ["Home", "Main"].map(t => part<HTMLButtonElement>(".nol-teamrun-use-account", row(t)));

    expect(row("Studio").querySelector(".nol-teamrun-use-account")).toBeNull();
    expect([home?.disabled, main?.disabled, home?.getAttribute("aria-label")]).toEqual([false, true, "Use now Home"]);
    expect(row("Main").querySelector(".nol-teamrun-order-resets")).toBeNull();
    await click(Required.of(home));

    expect(context.allParametersOf(MethodName.AccountOrderUse)).toEqual([new ProviderIdParams("p2").toJson()]);
    expect(chips()).toEqual(["Next", "In use", undefined]);
  });

  it("says in an account's row which of its teammates' models it doesn't offer, and nothing for a teammate's own account or while the order is off", async () => {
    const works = (id: string, model: string | null, own: string = "p1"): Teammate =>
      new Teammate(id, id, null, own, Harness.Provider, model, null, SampleData.timestamp, SampleData.timestamp);
    teammates = [works("Ann", "opus"), works("Bob", "sonnet"), works("Cleo", "sonnet"), works("Dan", null), works("Eve", "haiku", "p3")];
    models = new Map([["p2", ["haiku"]], ["p3", ["sonnet"]]]);
    await create();

    await Wait.until(() => expect(rows().map(t => t.querySelector(".nol-teamrun-order-note")?.textContent?.trim())).toEqual([undefined,
      "Doesn't offer Claude opus or Claude sonnet, so teammates on those models skip it.", "Doesn't offer Claude opus, so teammates on that model skip it."]));
    await click(part(".nol-teamrun-one-account input"));
    expect(element().querySelector(".nol-teamrun-order-note")).toBeNull();
  });

  it("never names an account whose limits TeamRun can't read as the next one, says so in its row, and still takes it with Use now", async () => {
    providers = [provider("p1", "Studio"), provider("p2", "Home", true, "http://127.0.0.1:11434"), provider("p3", "Main")];
    await create();
    const before = [chips(), part(".nol-teamrun-order-note", row("Home")).textContent?.trim(), line()];

    await click(part(".nol-teamrun-use-account", row("Home")));

    expect(before).toEqual([["In use", undefined, "Next"], "TeamRun can't read its limits, so teammates come here only with Use now.",
      "All teammates on Claude Code use Studio. When its usage runs out, they go on with Main."]);
    expect(chips()).toEqual([undefined, "In use", "Next"]);
  });

  it("leaves an account whose limits TeamRun can't read out as the order is turned on", async () => {
    order = null;
    providers = [provider("p1", "Studio"), provider("p2", "Home", true, "http://127.0.0.1:11434"), provider("p3", "Main")];
    await create();

    await click(part(".nol-teamrun-one-account input"));

    expect([Required.of(saved().at(-1)).providerIds, chips()]).toEqual([["p3", "p1"], ["In use", "Next", "Left out"]]);
  });

  it("leaves an account out from its menu and takes it in again from its row, while two others stay", async () => {
    await create();
    await click(part(".nol-teamrun-row-menu", row("Home")));
    await Wait.until(() => expect(document.querySelector(".cdk-overlay-container .nol-teamrun-leave-out")).not.toBeNull());
    await click(part(".cdk-overlay-container .nol-teamrun-leave-out", document));
    const left = [Required.of(saved().at(-1)).leftOut, chips()];
    await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-menu")).toBeNull());
    await click(part(".nol-teamrun-row-menu", row("Main")));
    await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-menu")).not.toBeNull());
    const offered = document.querySelector(".cdk-overlay-container .nol-teamrun-leave-out");
    await userEvent.keyboard("{Escape}");

    await click(part(".nol-teamrun-include-account", row("Home")));

    expect([left, offered]).toEqual([[["p2"], ["In use", "Left out", "Next"]], null]);
    expect([Required.of(saved().at(-1)).leftOut, chips()]).toEqual([[], ["In use", "Next", undefined]]);
  });

  it("says when no other account, or none at all, has usage left", async () => {
    used = new Map([["p2", 100], ["p3", 100]]);
    await create();
    const one = [line(), chips()];
    ChatStoreService.release(context);
    TestBed.resetTestingModule();
    used = new Map([["p1", 100], ["p2", 100], ["p3", 100]]);
    await create();

    expect(one).toEqual(["All teammates on Claude Code use Studio. No other account in the order can take over now.", ["In use", undefined, undefined]]);
    expect([line(), chips()]).toEqual(["No Claude Code account in the order can be used now.", [undefined, undefined, undefined]]);
  });

  it.each([["all but one are left out", ["p1", "p2", "p3"], ["p2", "p3"], "p1"], ["the other one was removed", ["p1", "p3"], ["p3"], "p1"],
    ["every account is left out", ["p1", "p2", "p3"], ["p1", "p2", "p3"], null]])("says that the order needs two accounts, and marks none, when %s", async (_name, ids, leftOut, inUse) => {
    providers = providers.filter(t => ids.includes(t.id));
    order = new AccountOrder("claude", true, ids, leftOut, false, inUse);
    await create();

    expect(line()).toBe("The order needs two Claude Code accounts. Until then, each teammate uses its own.");
    expect(chips()).toEqual(ids.map(t => leftOut.includes(t) ? "Left out" : undefined));
    expect(element().querySelector(".nol-teamrun-use-account")).toBeNull();
  });

  it("keeps the order in sight, with its switch, while it is on and one account is left that TeamRun can read", async () => {
    providers = [provider("p1", "Studio"), provider("p2", "Home", true, "http://127.0.0.1:11434"), provider("p3", "Main", false)];
    order = new AccountOrder("claude", true, ["p1", "p2", "p3"], [], false, "p2");
    await create();
    const own = [chips(), line(), row("Studio").querySelector<HTMLButtonElement>(".nol-teamrun-use-account")?.disabled];
    ChatStoreService.release(context);
    TestBed.resetTestingModule();
    providers = [provider("p1", "Studio", false), provider("p2", "Home")];
    order = new AccountOrder("claude", true, ["p1", "p2"], [], false, "p2");
    await create();
    const off = [chips(), line()];

    part(".nol-teamrun-one-account input").focus();
    await click(part(".nol-teamrun-one-account input"));

    expect(own).toEqual([["Next", "In use", undefined], "All teammates on Claude Code use Home. When its usage runs out, they go on with Studio.", false]);
    expect(off).toEqual([["In use", undefined], "All teammates on Claude Code use Home. No other account in the order can take over now."]);
    expect(Required.of(saved().at(-1)).enabled).toBe(false);
    expect(element().querySelector(".nol-teamrun-one-account")).toBeNull();
    await Wait.until(() => expect(document.activeElement).toBe(part(".nol-teamrun-row-menu", row("Home"))));
  });

  it("doesn't offer to leave an account out when only two of the order's accounts are turned on", async () => {
    providers = [provider("p1", "Studio"), provider("p2", "Home"), provider("p3", "Main", false)];
    await create();

    await click(part(".nol-teamrun-row-menu", row("Home")));
    await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-menu")).not.toBeNull());

    expect(document.querySelector(".cdk-overlay-container .nol-teamrun-leave-out")).toBeNull();
    await userEvent.keyboard("{Escape}");
  });

  it("keeps the focus in the row after Use now and Include, on the same button when the change isn't saved", async () => {
    order = new AccountOrder("claude", true, ["p1", "p2", "p3"], ["p3"], false, "p1");
    await create();
    const press = async (selector: string, label: string): Promise<void> => {
      part(selector, row(label)).focus();
      await userEvent.keyboard("{Enter}");
      await settle();
    };

    context.fail(MethodName.AccountOrderUse, "The runtime is restarting.");
    await press(".nol-teamrun-use-account", "Home");
    await Wait.until(() => expect(element().querySelector(".nol-teamrun-error-text")).not.toBeNull());
    await Wait.until(() => expect(document.activeElement).toBe(part(".nol-teamrun-use-account", row("Home"))));
    context.answer(MethodName.AccountOrderUse, () => {
      order = Required.of(order).with({ inUse: "p2" });
      return order.toJson();
    });
    await press(".nol-teamrun-use-account", "Home");
    await Wait.until(() => expect(document.activeElement).toBe(part(".nol-teamrun-row-menu", row("Home"))));
    await press(".nol-teamrun-include-account", "Main");

    await Wait.until(() => expect(document.activeElement).toBe(part(".nol-teamrun-row-menu", row("Main"))));
    expect(chips()).toEqual([undefined, "In use", "Next"]);
  });

  it("says on Use now why an account can't be used: used up, or signed out", async () => {
    used = new Map([["p2", 100]]);
    providers = [provider("p1", "Studio"), provider("p2", "Home"), new Provider("p3", "claude", "Main", "/profiles/p3", AuthStatus.LoggedOut, null, "1.0",
      SampleData.timestamp, null, SampleData.timestamp)];
    await create(true, 4);
    const said = (label: string): string => {
      const button = part<HTMLButtonElement>(".nol-teamrun-use-account", row(label));
      expect(button.disabled).toBe(true);
      return Required.of(getDebugNode(button)).injector.get(TooltipDirective).text();
    };

    expect([said("Home"), said("Main")]).toEqual(["Its usage is used up", "Main is signed out"]);
  });

  it("opens no tooltip on Use now of an account that can be used, only on one that can't", async () => {
    used = new Map([["p3", 100]]);
    await create();
    const isQuiet = (label: string): boolean =>
      Required.of(getDebugNode(part(".nol-teamrun-use-account", row(label)))).injector.get(TooltipDirective).isDisabled();

    expect([isQuiet("Home"), isQuiet("Main")]).toEqual([true, false]);
  });

  it("saves nothing for an arrow that already points past the list's end", async () => {
    await create();

    fixture.debugElement.query(By.css(".nol-teamrun-account-up")).triggerEventHandler("click", null);
    await settle();

    expect([saved(), labels()]).toEqual([[], ["Studio", "Home", "Main"]]);
  });

  it("says why the order wasn't saved and shows it as it was", async () => {
    await create();
    context.fail(MethodName.AccountOrderSet, "The runtime is restarting.");

    await click(part(".nol-teamrun-account-down", row("Studio")));

    await Wait.until(() => expect(element().querySelector(".nol-teamrun-error-text")?.textContent).toContain("The runtime is restarting."));
    expect(labels()).toEqual(["Studio", "Home", "Main"]);
  });

  it("offers nothing of the order in a row that asks before its removal", async () => {
    await create();
    await click(part(".nol-teamrun-row-menu", row("Home")));
    await Wait.until(() => expect(document.querySelector(".cdk-overlay-container .nol-teamrun-remove")).not.toBeNull());
    await click(part(".cdk-overlay-container .nol-teamrun-remove", document));

    await Wait.until(() => expect(row("Home").querySelector(".nol-teamrun-keep")).not.toBeNull());
    expect(row("Home").querySelector(".nol-teamrun-order-arrows, .nol-teamrun-use-account")).toBeNull();
  });

  it.each([["60rem", 1400], ["22rem", 700]])("keeps each reset line inside its own column, with nothing over anything else, at %s", async (width, view) => {
    await page.viewport(view, 1000);
    await create();
    element().style.width = width;
    await settle();

    for (const item of rows()) {
      const bounds = item.getBoundingClientRect();
      const text = part(".nol-teamrun-order-resets .nol-teamrun-resets-text", item);
      const words = document.createRange();
      words.selectNodeContents(text);
      const said = [...words.getClientRects()];
      const others = [...item.querySelectorAll(".nol-teamrun-limit, button, .nol-teamrun-order-chip")].map(t => t.getBoundingClientRect()).filter(t => t.width > 0);
      expect(said.length).toBeGreaterThan(0);
      expect(said.filter(t => t.left < bounds.left || t.right > bounds.right + 0.5)).toEqual([]);
      expect(others.filter(t => t.left < bounds.left || t.right > bounds.right + 0.5)).toEqual([]);
      expect(said.filter(t => others.some(u => t.left < u.right - 0.5 && t.right > u.left + 0.5 && t.top < u.bottom - 0.5 && t.bottom > u.top + 0.5))).toEqual([]);
    }
  });

  it("moves and hides nothing in a row while the pointer is on it", async () => {
    await create();
    for (const item of rows()) {
      item.scrollIntoView({ block: "nearest" });
      const boxesOf = (): readonly (readonly [string, string, number, number, number, number])[] => [item, ...item.querySelectorAll<HTMLElement>("*")].map(t => {
        const { left, top, width, height } = t.getBoundingClientRect();
        return [`${getComputedStyle(t).visibility} ${getComputedStyle(t).opacity}`, t.tagName, left, top, width, height];
      });
      const still = boxesOf();
      await userEvent.hover(part(".nol-teamrun-item-name", item));
      expect(boxesOf()).toEqual(still);
      await userEvent.unhover(item);
    }
  });

  it("ends every row's arrows on one edge, whatever else the row offers", async () => {
    order = new AccountOrder("claude", true, ["p1", "p2", "p3"], ["p3"], false, "p1");
    await create();
    const [first, ...others] = rows().map(t => part(".nol-teamrun-order-arrows", t).getBoundingClientRect().right);

    others.forEach(t => AppearanceFixture.expectPixels(t, Required.of(first)));
  });
});
