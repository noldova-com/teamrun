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
import { Approval, ApprovalStatus, EventName, MethodName } from "@noldova/teamrun.protocol";

import { WaitingLineComponent } from "../../src/app/components/waiting-line/waiting-line.component";
import type { WaitingNote } from "../../src/app/models/waiting-note";
import { ChatStoreService } from "../../src/app/services/chat-store.service";
import type { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { OrganizationChats } from "./organization-chats.fixture";
import { PartReads } from "./part-reads.fixture";
import { SampleData } from "./sample-data.fixture";
import { TeammateFixture } from "./teammate.fixture";
import { Wait } from "./wait.fixture";

export class WaitingLinePart {
  public readonly context: FakeWindowPartContext;
  public readonly fixture: ComponentFixture<WaitingLineComponent>;

  private constructor(context: FakeWindowPartContext, note: WaitingNote) {
    this.context = context;
    this.fixture = TestBed.createComponent(WaitingLineComponent);
    this.fixture.componentRef.setInput("note", note);
    this.fixture.componentRef.setInput("labelId", "line-1");
    this.fixture.autoDetectChanges();
  }

  public get root(): HTMLElement {
    return PartReads.elementOf(this.fixture.nativeElement);
  }

  public static async createAsync(note: WaitingNote): Promise<WaitingLinePart> {
    const context = SampleData.createContext();
    new TeammateFixture(context);
    OrganizationChats.answer(context);
    context.answer(MethodName.ApprovalListPending, () => [SampleData.approval.toJson()]);
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, ChatStoreService.provider] });
    const part = new WaitingLinePart(context, note);
    await Wait.until(() => expect(ChatStoreService.of(context).loaded()).toBe(true));
    await part.fixture.whenStable();
    return part;
  }

  public glyph(): string | undefined {
    return PartReads.text(this.root, ".nol-teamrun-waiting-glyph");
  }

  public text(): string | undefined {
    return PartReads.text(this.root, ".nol-teamrun-waiting-text")?.replaceAll(/[ \n]+/gu, " ");
  }

  public async settleAsync(status: ApprovalStatus): Promise<void> {
    const ask = SampleData.approval;
    this.context.emit(EventName.ApprovalUpdated, new Approval(ask.id, ask.messageId, ask.kind, ask.nativeKind, ask.summary, null, ask.options, status,
      status === ApprovalStatus.Approved ? "yes" : null, ask.createdAt, SampleData.timestamp).toJson());
    await Wait.until(() => expect(ChatStoreService.of(this.context).pendingApprovals()).toEqual([]));
    await this.fixture.whenStable();
  }

  public release(): void {
    ChatStoreService.release(this.context);
  }
}
