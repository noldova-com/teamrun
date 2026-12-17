/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { TestBed } from "@angular/core/testing";
import { WindowPartTokens } from "@noldova/desktop.window";
import { DetailKind, MessageDetail, MessageSender, MessageStatus } from "@noldova/teamrun.protocol";

import { SendingReplies } from "../../../src/app/models/sending-replies";
import { ChatStoreService } from "../../../src/app/services/chat-store.service";
import { FormatterService } from "../../../src/app/services/formatter.service";
import { SampleData } from "../../fixtures/sample-data.fixture";
import { SendSteps } from "../../fixtures/send-steps.fixture";

describe("SendingReplies", () => {
  it("counts the messages an ended reply sent, with the answer it gave back to another chat, and none that failed or that a running reply sent", () => {
    const context = SampleData.createContext();
    TestBed.configureTestingModule({ providers: [{ provide: WindowPartTokens.context, useValue: context }, ChatStoreService.provider] });
    const replies = new SendingReplies(TestBed.inject(FormatterService));
    const sent = [...SendSteps.sent(0, "Bob"), ...SendSteps.sent(2, "Dan")];
    const back = new MessageDetail(4, DetailKind.Text, "It's done.", { replyTo: new MessageSender("c2", null, "Alice").toJson() }, SampleData.timestamp);
    const failed = [SendSteps.call(4, "teamrun_send_message", { chat_id: "c9", text: "Hi." }),
      new MessageDetail(5, DetailKind.Note, "No chat c9.", { toolUseId: "tu-4", isError: true }, SampleData.timestamp)];
    const read = [SendSteps.reply([]), SendSteps.reply(sent), SendSteps.reply([...sent, back]), SendSteps.reply([...sent, ...failed]),
      SampleData.withStatus(SendSteps.reply(sent), MessageStatus.Running)];

    expect([...read, ...read].map(t => replies.sentCountOf(t))).toEqual([0, 2, 3, 2, 0, 0, 2, 3, 2, 0]);
    ChatStoreService.release(context);
  });
});
