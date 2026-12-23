/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { NotificationSeverity } from "@noldova/desktop.protocol";
import { Assert, TestClass, TestMethod } from "@noldova/context.testing";
import { DiskWaitNotice, Resources } from "@noldova/teamrun.runtime";

import { MemoryModuleDatabase } from "../fixtures/memory-module-database.fixture.js";
import { RecordingPartContext } from "../fixtures/recording-part-context.fixture.js";

@TestClass
export class DiskWaitNoticeTests {
  @TestMethod
  public saysWhatTeamRunWaitsForUntilItIsHidden(): void {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    const notice = new DiskWaitNotice(context);

    notice.hide();
    notice.show(false);
    const shown = context.shownNotices().map(t => [t.kind.text, t.title, t.text, t.severity].join("|"));
    notice.hide();
    const hidden = context.shownNotices().length;
    notice.show(false);

    Assert.areEqual(["teamrun.diskWaiting", "Waiting for the disk",
      "TeamRun can't save right now. It goes on by itself once the disk works again.", NotificationSeverity.Warning].join("|"), shown.join());
    Assert.areEqual(0, hidden);
    Assert.areEqual(1, context.shownNotices().length);
  }

  @TestMethod
  public saysInTheSameNoticeThatAStoppedMessageMayStillBeSentUntilItsReturnIsSaved(): void {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    const notice = new DiskWaitNotice(context);
    const texts: string[] = [];

    for (const mayStillSend of [false, true, false]) {
      notice.show(mayStillSend);
      texts.push(context.shownNotices().map(t => t.text).join("|"));
    }
    notice.hide();

    Assert.areEqual([Resources.diskWaitText, "TeamRun can't save right now. If it restarts before the disk works again, "
      + "the message you stopped may still be sent.", Resources.diskWaitText].join("\n"), texts.join("\n"));
    Assert.areEqual(0, context.shownNotices().length);
  }

  @TestMethod
  public logsANoticeDesktopRefusesAndGoesOn(): void {
    using database = new MemoryModuleDatabase();
    const context = new RecordingPartContext("/module", database);
    const notice = new DiskWaitNotice(context);
    context.notificationFailure = new TypeError("refused");

    notice.show(false);
    notice.hide();

    Assert.areEqual(Resources.formatNoticeNotPosted("teamrun.diskWaiting", "TypeError"), context.lines.join("\n"));
    Assert.areEqual(0, context.notifications.length);
  }
}
