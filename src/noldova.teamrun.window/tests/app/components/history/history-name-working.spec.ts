/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { BackgroundTask, BackgroundTaskStatus, EventName, type MessageDetail, MessageStatus, MethodName } from "@noldova/teamrun.protocol";

import { Resources } from "../../../../src/resources";
import { LineSteps } from "../../../fixtures/line-steps.fixture";
import { MarkdownWait } from "../../../fixtures/markdown-wait.fixture";
import { OtherChatsFeed } from "../../../fixtures/other-chats-feed.fixture";
import { Required } from "../../../fixtures/required.fixture";
import { SampleData } from "../../../fixtures/sample-data.fixture";
import { Wait } from "../../../fixtures/wait.fixture";

describe.each([false, true])("HistoryComponent with a name row whose reply's background work runs, last text only: %s", isLastTextOnly => {
  const at = (details: readonly MessageDetail[], minute: number): readonly MessageDetail[] => LineSteps.timed(details, minute);
  const task = new BackgroundTask("b1", "c1", "m1", "codex", "npm test", BackgroundTaskStatus.Running, null, OtherChatsFeed.at(1), null, "");
  const name = (): string => Required.of(feed.all("[data-message-id=m1] .name-work .name-text")[0]).textContent.trim();
  let feed: OtherChatsFeed;

  beforeEach(() => {
    feed = new OtherChatsFeed().set(Resources.showLastTextOnlySetting, isLastTextOnly).own("Check the links.", 0);
    feed.context.answer(MethodName.BackgroundTaskList, () => SampleData.tasks([task]));
  });

  afterEach(() => feed.release());

  const namesAsync = async (): Promise<readonly string[]> => {
    await feed.openAsync();
    await feed.passAsync(2.5 * Resources.minuteMilliseconds);
    const running = name();
    await feed.passAsync(Resources.minuteMilliseconds);
    const later = name();
    feed.context.emit(EventName.BackgroundTaskUpdated, task.withEnd(BackgroundTaskStatus.Completed, 0, OtherChatsFeed.at(4)).toJson());
    await Wait.until(() => expect(name()).not.toBe(later), MarkdownWait.coldImport);
    return [running, later, name()];
  };

  it("says one reply works from its start while its background command runs, and how long it worked once the command ends", async () => {
    feed.put(1, "m0", at(LineSteps.ran, 1), MessageStatus.Completed, 1);

    expect(await namesAsync()).toEqual(["Working for 1m 30s", "Working for 2m 30s", "Worked for 1s"]);
  });

  it("says a group works from its first start while an ended reply's background command runs, and how long all worked once it ends", async () => {
    feed.put(1, "m0", at(LineSteps.ran, 1), MessageStatus.Completed, 1).put(2, "m0", at(LineSteps.ran, 2), MessageStatus.Completed, 2);

    expect(await namesAsync()).toEqual(["Working for 1m 30s", "Working for 2m 30s", "Worked for 2s"]);
  });
});
