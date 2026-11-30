/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type ComponentFixture, TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import { type Department, Message, MessageAuthor, MessageStatus, MethodName, type Organization } from "@noldova/teamrun.protocol";

import { OrganizationCardComponent } from "../../src/app/components/organization-card/organization-card.component";
import { OrganizationCardField } from "../../src/app/enums/organization-card-field";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import { ClockService } from "../../src/app/services/clock.service";
import { OrganizationLayoutService } from "../../src/app/services/organization-layout.service";
import { OrganizationScope } from "../../src/app/services/organization-scope";
import { OrganizationStoreService } from "../../src/app/services/organization-store.service";
import { TeammateStatusStoreService } from "../../src/app/services/teammate-status-store.service";
import { FakeClock } from "./fake-clock.fixture";
import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { PartReads } from "./part-reads.fixture";
import { SampleData } from "./sample-data.fixture";
import { TeammateFixture } from "./teammate.fixture";
import { Wait } from "./wait.fixture";

export class OrganizationCardPart {
  private static readonly CONFIRM: string = "nol-teamrun-confirm-dialog";
  public readonly context: FakeWindowPartContext;
  public readonly clock: FakeClock;
  public readonly fixture: ComponentFixture<OrganizationCardComponent>;
  public messages: number = 0;

  private constructor(context: FakeWindowPartContext, clock: FakeClock, fixture: ComponentFixture<OrganizationCardComponent>) {
    this.context = context;
    this.clock = clock;
    this.fixture = fixture;
  }

  public get root(): HTMLElement {
    return PartReads.elementOf(this.fixture.nativeElement);
  }

  public static async createAsync(organization: Organization, department: Department, editing: boolean): Promise<OrganizationCardPart> {
    const clock = new FakeClock(Date.parse("2026-09-10T08:05:00.000Z"));
    const context = SampleData.createContext().answer(MethodName.OrganizationList, () => [organization.toJson()])
      .answer(MethodName.DepartmentMemberSet, () => null).answer(MethodName.TeammatePlace, () => null);
    const data = new TeammateFixture(context);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: ClockService, useValue: clock }] });
    const part = new OrganizationCardPart(context, clock, TestBed.createComponent(OrganizationCardComponent));
    part.fixture.componentRef.setInput("teammate", data.alice);
    part.fixture.componentRef.setInput("editing", editing);
    part.fixture.componentRef.setInput("department", department);
    part.fixture.componentInstance.message.subscribe(() => part.messages++);
    part.fixture.autoDetectChanges();
    const layout = new OrganizationLayoutService(context, new OrganizationScope());
    layout.showOnEveryCard(OrganizationCardField.Model, true);
    layout.showOnEveryCard(OrganizationCardField.Now, true);
    await Wait.until(() => expect(part.root.querySelector(".model")).not.toBeNull());
    await Wait.until(() => expect(context.count(MethodName.OrganizationList)).toBe(1));
    await Wait.until(() => expect(PartReads.text(part.root, editing ? ".move-choice .nol-select-value" : ".now-text")).toBeTruthy());
    return part;
  }

  public one(selector: string): HTMLElement {
    return PartReads.one(this.root, selector);
  }

  public text(selector: string): string | undefined {
    return PartReads.text(this.root, selector);
  }

  public replyStartedAt(started: number): Message {
    const at = new Date(started).toISOString();
    return new Message("r1", "c9", 1, MessageAuthor.Provider, null, MessageStatus.Running, [], SampleData.provenance, at, at, null, [], "alice", "alice");
  }

  public async confirmAsync(button: string): Promise<(string | undefined)[]> {
    this.one(button).click();
    await Wait.until(() => expect(PartReads.text(document, `${OrganizationCardPart.CONFIRM} .nol-teamrun-confirm`)).toBeTruthy());
    await Wait.until(() => expect(PartReads.text(document, `${OrganizationCardPart.CONFIRM} .nol-dialog-title`)).toBeTruthy());
    const dialog = PartReads.one(document, OrganizationCardPart.CONFIRM);
    const shown = [PartReads.text(dialog, ".nol-dialog-title"), PartReads.text(dialog, ".nol-teamrun-confirm")];
    PartReads.one(dialog, ".nol-teamrun-confirm").click();
    await Wait.until(() => expect(document.querySelector(OrganizationCardPart.CONFIRM)).toBeNull());
    return shown;
  }

  public release(): void {
    TeammateStatusStoreService.release(this.context);
    OrganizationLayoutService.release(this.context);
    OrganizationStoreService.release(this.context);
    ChatStoreService.release(this.context);
  }
}
