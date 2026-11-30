/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MessageStatus } from "@noldova/teamrun.protocol";

import { TeammateActivity } from "../../../src/app/models/teammate-activity";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("TeammateActivity", () => {
  const running = new TeammateActivity("m1", "c1", MessageStatus.Running, SampleData.timestamp);

  it("keeps a reply's message, chat, status and start", () => {
    expect([running.messageId, running.chatId, running.status, running.startedAt]).toEqual(["m1", "c1", MessageStatus.Running, SampleData.timestamp]);
  });

  it("is the same list only with equal activities in the same order", () => {
    const done = new TeammateActivity("m2", "c1", MessageStatus.Completed, SampleData.timestamp);

    expect([TeammateActivity.sameAll([running, done], [new TeammateActivity("m1", "c1", MessageStatus.Running, SampleData.timestamp), done]), TeammateActivity.sameAll([running, done], [done, running]),
      TeammateActivity.sameAll([running], [new TeammateActivity("m1", "c1", MessageStatus.Completed, SampleData.timestamp)]), TeammateActivity.sameAll([running], [])]).toEqual([true, false, false, false]);
  });
});
