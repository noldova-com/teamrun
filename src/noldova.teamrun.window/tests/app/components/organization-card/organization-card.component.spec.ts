/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { ApplicationRef } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import { Department, EventName, Message, MessageAuthor, MessageStatus, MethodName, OrganizationParent, TeammatePlacement } from "@noldova/teamrun.protocol";
import { ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";
import { userEvent } from "vitest/browser";

import { OrganizationCardComponent } from "../../../../src/app/components/organization-card/organization-card.component";
import { OrganizationCardField } from "../../../../src/app/enums/organization-card-field";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { ClockService } from "../../../../src/app/services/clock.service";
import { OrganizationLayoutService } from "../../../../src/app/services/organization-layout.service";
import { OrganizationScope } from "../../../../src/app/services/organization-scope";
import { OrganizationStoreService } from "../../../../src/app/services/organization-store.service";
import { TeammateStatusStoreService } from "../../../../src/app/services/teammate-status-store.service";
import { FakeClock } from "../../../fixtures/fake-clock.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { TeammateFixture } from "../../../fixtures/teammate.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("OrganizationCardComponent", () => {
  const design = new Department("design", "Design", "department", OrganizationParent.person, null, 0, "c", "u");
  const organization = SampleData.organizationOf([design, new Department("build", "Build", "department", OrganizationParent.person, null, 1, "c", "u")],
    [new TeammatePlacement("alice", OrganizationParent.department("design"), 0)]);
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<OrganizationCardComponent>;
  let clock: FakeClock;
  let messages: number;

  const root = (): HTMLElement => PartReads.elementOf(fixture.nativeElement);
  const one = (selector: string): HTMLElement => Required.of(root().querySelector<HTMLElement>(selector));
  const text = (selector: string): string | undefined => root().querySelector(selector)?.textContent?.trim();
  const settle = async (): Promise<void> => {
    await TestBed.inject(ApplicationRef).whenStable();
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    await TestBed.inject(ApplicationRef).whenStable();
  };
  const create = async (editing: boolean = false): Promise<void> => {
    clock = new FakeClock(Date.parse("2026-09-10T08:05:00.000Z"));
    context = SampleData.createContext().answer(MethodName.OrganizationList, () => [organization.toJson()])
      .answer(MethodName.DepartmentMemberSet, () => null).answer(MethodName.TeammatePlace, () => null);
    const data = new TeammateFixture(context);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: ClockService, useValue: clock }] });
    fixture = TestBed.createComponent(OrganizationCardComponent);
    fixture.componentRef.setInput("teammate", data.alice);
    fixture.componentRef.setInput("editing", editing);
    fixture.componentRef.setInput("department", design);
    messages = 0;
    fixture.componentInstance.message.subscribe(() => messages++);
    fixture.autoDetectChanges();
    const layout = new OrganizationLayoutService(context, new OrganizationScope());
    layout.showOnEveryCard(OrganizationCardField.Model, true);
    layout.showOnEveryCard(OrganizationCardField.Now, true);
    await Wait.until(() => expect(root().querySelector(".model")).not.toBeNull());
    await Wait.until(() => expect(context.count(MethodName.OrganizationList)).toBe(1));
    await settle();
  };
  const reply = (started: number): Message => {
    const at = new Date(started).toISOString();
    return new Message("r1", "c9", 1, MessageAuthor.Provider, null, MessageStatus.Running, [], SampleData.provenance, at, at, null, [], "alice", "alice");
  };
  const confirmAsync = async (button: string): Promise<(string | undefined)[]> => {
    one(button).click();
    await Wait.until(() => expect(document.querySelector("nol-teamrun-confirm-dialog .nol-teamrun-confirm")).not.toBeNull());
    await settle();
    const dialog = Required.of(document.querySelector<HTMLElement>("nol-teamrun-confirm-dialog"));
    const shown = [dialog.querySelector(".nol-dialog-title")?.textContent?.trim(), dialog.querySelector(".nol-teamrun-confirm")?.textContent?.trim()];
    dialog.querySelector<HTMLElement>(".nol-teamrun-confirm")?.click();
    await Wait.until(() => expect(document.querySelector("nol-teamrun-confirm-dialog")).toBeNull());
    return shown;
  };

  beforeEach(() => AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light));

  afterEach(() => {
    AppearanceFixture.reset();
    TeammateStatusStoreService.release(context);
    OrganizationLayoutService.release(context);
    OrganizationStoreService.release(context);
    ChatStoreService.release(context);
  });

  it("shows its teammate's name to message them, role, model and effort, and that nothing runs, with no edit controls", async () => {
    await create();
    const shown = [one("button.name").getAttribute("aria-label"), text(".role"), text(".model"), text(".now-text"), root().querySelector(".now-for"),
      root().querySelectorAll(".remove, .remove-from-organization, .move").length];

    one("button.name").click();

    expect([shown, messages]).toEqual([["Message Alice", "Review", "gpt-5 · high", "Nothing running", null, 0], 1]);
  });

  it("says a reply runs, for how long, ticking with the clock", async () => {
    await create();

    context.emit(EventName.MessageCreated, reply(clock.now() - 30 * 1000).toJson());
    await Wait.until(() => expect(text(".now-for")).toBe("30 s"));
    clock.advance(60 * 1000);
    await Wait.until(() => expect(text(".now-for")).toBe("1 min"));

    expect(text(".now-text")).toBe("Replying");
  });

  it("while editing, names its teammate as text and moves them out of the unit once that is confirmed", async () => {
    await create(true);
    const shown = [text(".name.plain"), root().querySelectorAll("button.name").length, one(".remove").getAttribute("aria-label")];

    const confirmed = await confirmAsync(".remove");
    await Wait.until(() => expect(context.count(MethodName.DepartmentMemberSet)).toBe(1));

    expect([shown, confirmed, context.parametersOf(MethodName.DepartmentMemberSet)]).toEqual([["Alice", 0, "Move Alice out of Design"], ["Move out of unit", "Move out"],
      { organizationId: "my-organization", teammateId: "alice", departmentId: null }]);
  });

  it("while editing, removes its teammate from the organization once that is confirmed", async () => {
    await create(true);
    const label = one(".remove-from-organization").getAttribute("aria-label");

    const confirmed = await confirmAsync(".remove-from-organization");
    await Wait.until(() => expect(context.count(MethodName.TeammatePlace)).toBe(1));

    expect([label, confirmed, context.parametersOf(MethodName.TeammatePlace)]).toEqual(["Remove Alice from the organization", ["Remove teammate", "Remove"],
      { organizationId: "my-organization", teammateId: "alice", parent: null, order: Number.MAX_SAFE_INTEGER }]);
  });

  it("while editing, shows whom its teammate reports to and places them under the unit chosen there", async () => {
    await create(true);
    const before = [text(".move-choice .nol-select-value"), one(".move-choice .nol-select-button").getAttribute("aria-label")];

    await userEvent.click(one(".move-choice .nol-select-button"));
    await Wait.until(() => expect(document.querySelector(".nol-select-option")).not.toBeNull());
    await userEvent.click(Required.of([...document.querySelectorAll<HTMLElement>(".nol-select-option")].find(t => t.textContent?.trim() === "Build (Department)")));
    await Wait.until(() => expect(context.count(MethodName.TeammatePlace)).toBe(1));

    expect([before, context.parametersOf(MethodName.TeammatePlace)]).toEqual([["Design (Department)", "Who Alice reports to, Design (Department)"],
      { organizationId: "my-organization", teammateId: "alice", parent: { kind: "Department", id: "build" }, order: Number.MAX_SAFE_INTEGER }]);
  });
});
