/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { PermissionStatus } from "@noldova/ui.components.angular";

import { ApprovalAnswer } from "../../../src/app/models/approval-answer";
import { ReplyApproval } from "../../../src/app/models/reply-approval";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("ReplyApproval", () => {
  it("keeps an approval with its answer and request, or none", () => {
    const answer = new ApprovalAnswer("yes", PermissionStatus.Sending, new Date(SampleData.timestamp));

    expect([new ReplyApproval(SampleData.approval, answer, null), new ReplyApproval(SampleData.approval, null, null)].map(t => [t.approval, t.answer, t.request]))
      .toEqual([[SampleData.approval, answer, null], [SampleData.approval, null, null]]);
  });
});
