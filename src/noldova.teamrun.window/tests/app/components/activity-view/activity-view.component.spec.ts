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
import { DetailKind, Message, MessageDetail, MessageStatus, MethodName, ReplyPage, ReplySummary } from "@noldova/teamrun.protocol";
import { ThemeMode } from "@noldova/ui.components.angular";
import { AppearanceFixture, FixtureTheme } from "@noldova/ui.components.angular/testing";

import { ActivityViewComponent } from "../../../../src/app/components/activity-view/activity-view.component";
import { ReplyHistoryComponent } from "../../../../src/app/components/reply-history/reply-history.component";
import { ChatStoreService } from "../../../../src/app/services/chat-store.service";
import { ClockService } from "../../../../src/app/services/clock.service";
import { TimeFormatService } from "../../../../src/app/services/time-format.service";
import { Resources } from "../../../../src/resources";
import { FakeClock } from "../../../fixtures/fake-clock.fixture";
import type { FakeWindowPartContext } from "../../../fixtures/fake-window-part-context.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { PartReads } from "../../../fixtures/part-reads.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe("ActivityViewComponent", () => {
  const thinking = SampleData.withStatus(new Message("r1", "c1", 1, SampleData.reply.author, null, MessageStatus.Running, [], SampleData.provenance,
    SampleData.timestamp, SampleData.timestamp, null), MessageStatus.Completed,
    [new MessageDetail(0, DetailKind.Reasoning, "Weighing the fix.\nIt follows the **architecture**.", null, SampleData.timestamp)]);
  let context: FakeWindowPartContext;
  let fixture: ComponentFixture<ActivityViewComponent>;

  beforeEach(async () => {
    AppearanceFixture.apply(FixtureTheme.theme, ThemeMode.Light);
    context = SampleData.createContext()
      .answer(MethodName.MessageActivityPage, () => new ReplyPage([ReplySummary.fromMessage(thinking)], false, false, false).toJson())
      .answer(MethodName.MessageSummary, () => ReplySummary.fromMessage(thinking).toJson())
      .answer(MethodName.MessageDetails, () => thinking.toJson());
    TestBed.configureTestingModule({
      providers: [{ provide: WindowPartTokens.context, useValue: context },
        { provide: ClockService, useValue: new FakeClock(Date.parse(SampleData.timestamp)) }, ChatStoreService.provider]
    });
    fixture = TestBed.createComponent(ActivityViewComponent);
    fixture.autoDetectChanges();
    await Wait.until(() => expect(ChatStoreService.of(context).loaded()).toBe(true));
    await ChatStoreService.of(context).conversationInView(SampleData.conversation.id);
  });

  afterEach(() => {
    TimeFormatService.release(context);
    ChatStoreService.release(context);
    AppearanceFixture.reset();
  });

  it("shows a thought's text in Markdown once its step opens, as the chat's reply does", async () => {
    const root = PartReads.elementOf(fixture.nativeElement);
    await Wait.until(() => expect(root.querySelector("nol-teamrun-activity-block button.call-row")).not.toBeNull());
    PartReads.elementOf(root.querySelector("nol-teamrun-activity-block button.call-row")).click();

    await Wait.until(() => expect(root.querySelector(".call-thought strong")?.textContent).toBe("architecture"), MarkdownWait.coldImport);
    expect([root.querySelector("[role='feed']")?.getAttribute("aria-label"), root.querySelector(".call-thought .nol-markdown-plain")])
      .toEqual([Resources.activityTitle, null]);
  });

  it("shows a finished thought whole in the first frame that has more than its first line, with the system's motion on", async () => {
    const root = PartReads.elementOf(fixture.nativeElement);
    await Wait.until(() => expect(root.querySelector("nol-teamrun-activity-block button.call-row")).not.toBeNull());
    const seen: string[] = [];
    const observer = new MutationObserver(() => seen.push(...PartReads.texts(root, ".call-thought").map(t => t.replaceAll(/[*\n]/gu, String.empty))));
    observer.observe(root, { childList: true, characterData: true, subtree: true });
    PartReads.elementOf(root.querySelector("nol-teamrun-activity-block button.call-row")).click();

    await Wait.until(() => expect(root.querySelector(".call-thought strong")).not.toBeNull(), MarkdownWait.coldImport);
    observer.disconnect();
    expect(new Set(seen.filter(t => t !== String.empty))).toEqual(new Set(["Weighing the fix.It follows the architecture."]));
  });

  it("gives the activity its own Markdown environment and closes it when it closes", async () => {
    await Wait.until(() => expect(fixture.debugElement.query(By.directive(ReplyHistoryComponent))).not.toBeNull());
    const environment = fixture.debugElement.query(By.directive(ReplyHistoryComponent)).injector.get(EnvironmentInjector);
    const open = environment.get(EnvironmentInjector) === environment;

    fixture.destroy();

    expect([open, environment === TestBed.inject(EnvironmentInjector)]).toEqual([true, false]);
    expect(() => environment.get(EnvironmentInjector)).toThrowError(/NG0205/);
  });
});
