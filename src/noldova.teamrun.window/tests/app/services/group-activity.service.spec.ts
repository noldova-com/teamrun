/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { Component, viewChild } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import { PopoverTriggerDirective } from "@noldova/ui.components.angular";

import { FooterFocus } from "../../../src/app/models/footer-focus";
import { OpenStats } from "../../../src/app/models/open-stats";
import { PartWork } from "../../../src/app/models/part-work";
import { ReplyPart } from "../../../src/app/models/reply-part";
import { ReplyStats } from "../../../src/app/models/reply-stats";
import { RowModels } from "../../../src/app/models/row-models";
import { FormatterService } from "../../../src/app/services/formatter.service";
import { GroupActivityService } from "../../../src/app/services/group-activity.service";
import { SampleData } from "../../fixtures/sample-data.fixture";

@Component({
  imports: [PopoverTriggerDirective],
  template: `<button type="button" [nolPopoverTrigger]="panel">Show stats</button><ng-template #panel />`
})
class TriggerHostComponent {
  public readonly trigger = viewChild.required(PopoverTriggerDirective);
}

describe("GroupActivityService", () => {
  it("forgets the open panel and the lost focus of a message that goes, and keeps another's", () => {
    const activity = TestBed.configureTestingModule({ providers: [GroupActivityService] }).inject(GroupActivityService);
    const host = TestBed.createComponent(TriggerHostComponent);
    host.detectChanges();
    activity.openStats.set(new OpenStats("m1", "m0", host.componentInstance.trigger(), new ReplyStats(null, null, [])));
    activity.lostFocus.set(new FooterFocus("m1", document.createElement("div"), ".cancel"));
    activity.forget("m2");
    const kept = [activity.openStats()?.messageId, activity.lostFocus()?.messageId];
    activity.forget("m1");

    expect(kept).toEqual(["m1", "m1"]);
    expect([activity.openStats(), activity.lostFocus()]).toEqual([null, null]);
  });

  it("counts a group as approached by the pointer first, and by the focus only while the pointer is on no other row or the keyboard moved it", () => {
    const activity = TestBed.configureTestingModule({ providers: [GroupActivityService] }).inject(GroupActivityService);
    const seen = (pointed: string | null, focused: string | null, isVisible: boolean): boolean => {
      activity.pointedId.set(pointed);
      activity.focusedId.set(focused);
      activity.isFocusVisible.set(isVisible);
      return activity.isApproached([SampleData.reply]);
    };
    const { id } = SampleData.reply;

    expect([seen(id, null, false), seen(null, id, false), seen("other", id, false), seen("other", id, true), seen("other", "other", true), seen(null, null, false)])
      .toEqual([true, true, false, true, false, false]);
  });

  it("gives the work of a part as it was made first, and another part its own", () => {
    const context = SampleData.createContext();
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, GroupActivityService] });
    const activity = TestBed.inject(GroupActivityService);
    const models = new RowModels(TestBed.inject(FormatterService), null, null, null, null, activity);
    const part = new ReplyPart([SampleData.reply], [SampleData.reply]);
    const other = new ReplyPart([SampleData.userMessage], [SampleData.userMessage]);
    const workOf = (shared: ReplyPart): PartWork => activity.workOf(shared, () => new PartWork(models, shared, shared.members, shared.workers, null));
    const first = workOf(part);

    expect([workOf(part) === first, workOf(other) === first]).toEqual([true, false]);
  });
});
