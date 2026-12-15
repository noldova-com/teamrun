/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */
import { Component, viewChild } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { PopoverTriggerDirective } from "@noldova/ui.components.angular";

import { FooterFocus } from "../../../src/app/models/footer-focus";
import { OpenStats } from "../../../src/app/models/open-stats";
import { ReplyStats } from "../../../src/app/models/reply-stats";
import { GroupActivityService } from "../../../src/app/services/group-activity.service";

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

  it("forgets a group's untouched choice once none of its rows holds it, and keeps one someone made until the group dissolves", () => {
    const activity = TestBed.configureTestingModule({ providers: [GroupActivityService] }).inject(GroupActivityService);
    const shared = activity.of("m1", null);
    const releases = [shared.hold(), shared.hold()];
    const seen = [activity.of("m1", true) === shared];
    releases.forEach(t => {
      t();
      seen.push(activity.of("m1", true) === shared);
    });
    const chosen = activity.of("m1", null);
    const release = chosen.hold();
    chosen.open.set(false);
    release();
    seen.push(activity.of("m1", true) === chosen);
    activity.dissolve("m1");

    expect(seen).toEqual([true, true, false, true]);
    expect([chosen.open(), activity.of("m1", null).open()]).toEqual([false, null]);
  });
});
