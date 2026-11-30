/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, Message, MessageAttachment, MessageAuthor, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { RewoundDraft } from "../../../src/app/models/rewound-draft";
import { Resources } from "../../../src/resources";
import { SampleData } from "../../fixtures/sample-data.fixture";

describe("RewoundDraft", () => {
  it("drafts a message's text parts, joined as paragraphs, with its chat and attachments", () => {
    const attachments = [new MessageAttachment("a.png", "image/png", 1, "D:/data/attachments/a.png")];
    const message = new Message("m1", "c1", 0, MessageAuthor.User, null, MessageStatus.Completed, [
      new MessageDetail(0, DetailKind.Text, "First", null, SampleData.timestamp),
      new MessageDetail(1, DetailKind.Reasoning, "Hidden", null, SampleData.timestamp),
      new MessageDetail(2, DetailKind.Text, "Second", null, SampleData.timestamp)
    ], null, SampleData.timestamp, null, SampleData.timestamp, attachments);

    const draft = RewoundDraft.of(message);

    expect([draft.conversationId, draft.text, draft.attachments]).toEqual(["c1", `First${Resources.paragraphSeparator}Second`, attachments]);
  });

  it("drafts no text from a message without text parts", () => {
    expect(RewoundDraft.of(SampleData.reply).text).toBe("");
  });
});
