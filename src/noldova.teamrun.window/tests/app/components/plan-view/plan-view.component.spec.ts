/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { EnvironmentInjector } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import { By } from "@angular/platform-browser";

import "@noldova/context.core";
import { WindowPartTokens } from "@noldova/desktop.window";
import { DetailKind, Message, MessageDetail, MessageStatus, MethodName, ReplyPage, ReplyPlan, ReplySummary } from "@noldova/teamrun.protocol";
import { ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";

import { PlanViewComponent } from "../../../../src/app/components/plan-view/plan-view.component";
import { ReplyHistoryComponent } from "../../../../src/app/components/reply-history/reply-history.component";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { ClockService } from "../../../../src/app/services/clock.service";
import { TimeFormatService } from "../../../../src/app/services/time-format.service";
import { Resources } from "../../../../src/resources";
import { FakeClock } from "../../../fixtures/fake-clock.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { PointedRow } from "../../../fixtures/pointed-row.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("PlanViewComponent", () => {
  const planned = SampleData.withStatus(new Message("r1", "c1", 1, SampleData.reply.author, null, MessageStatus.Running, [], SampleData.provenance, SampleData.timestamp,
    SampleData.timestamp, null), MessageStatus.Completed,
    [new MessageDetail(0, DetailKind.Plan, "First **plan**", new ReplyPlan([], null, "First **plan**").toJson(), SampleData.timestamp)]);
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<PlanViewComponent>;

  beforeEach(async () => {
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    context = SampleData.createContext()
      .answer(MethodName.MessagePlanPage, () => new ReplyPage([ReplySummary.fromMessage(planned)], false, false, false).toJson())
      .answer(MethodName.MessageSummary, () => ReplySummary.fromMessage(planned).toJson())
      .answer(MethodName.MessageDetails, () => planned.toJson());
    TestBed.configureTestingModule({
      providers: [{ provide: WindowPartTokens.context, useValue: context }, { provide: ClockService, useValue: new FakeClock(Date.parse(SampleData.timestamp)) },
        ChatStoreService.provider]
    });
    fixture = TestBed.createComponent(PlanViewComponent);
    fixture.autoDetectChanges();
    await Wait.until(() => expect(ChatStoreService.of(context).loaded()).toBe(true));
    await ChatStoreService.of(context).conversationInView(SampleData.conversation.id);
  });

  afterEach(() => {
    TimeFormatService.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("lists the open chat's plans in a feed named Plans, reading only the plans, their text in Markdown with room to be read", async () => {
    const root = PartReads.elementOf(fixture.nativeElement);
    await Wait.until(() => expect(root.querySelector(".nol-markdown-view strong")?.textContent).toBe("plan"), MarkdownWait.coldImport);
    const text = PartReads.elementOf(root.querySelector(".nol-markdown-view")).getBoundingClientRect();

    expect([root.querySelector("[role='feed']")?.getAttribute("aria-label"), context.count(MethodName.MessagePlanPage) > 0, context.count(MethodName.MessageActivityPage),
      context.count(MethodName.MessageChangesPage), text.width > 0, text.height > 0]).toEqual([Resources.plansTitle, true, 0, 0, true, true]);
  });

  it("moves, hides and covers nothing in a row under the pointer", async () => {
    const root = PartReads.elementOf(fixture.nativeElement);
    await Wait.until(() => expect(root.querySelector(".nol-markdown-view strong")?.textContent).toBe("plan"), MarkdownWait.coldImport);

    expect(await PointedRow.changesAsync(PartReads.one(root, "[role='article']"))).toEqual([]);
  });

  it("gives the plans their own Markdown environment and closes it when it closes", async () => {
    await Wait.until(() => expect(fixture.debugElement.query(By.directive(ReplyHistoryComponent))).not.toBeNull());
    const environment = fixture.debugElement.query(By.directive(ReplyHistoryComponent)).injector.get(EnvironmentInjector);
    const open = environment.get(EnvironmentInjector) === environment;

    fixture.destroy();

    expect([open, environment === TestBed.inject(EnvironmentInjector)]).toEqual([true, false]);
    expect(() => environment.get(EnvironmentInjector)).toThrowError(/NG0205/);
  });
});
