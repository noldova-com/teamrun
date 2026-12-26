/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ChatIdParams, ChatMember, ChatResponder, MethodName } from "@noldova/teamrun.protocol";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import { OldRequests } from "../fixtures/old-requests.fixture";
import { SampleData } from "../fixtures/sample-data.fixture";

describe("the approving page's docs shot of a request that is out of sight", () => {
  let requests: OldRequests;

  beforeEach(() => {
    DocsShot.showColumn();
    requests = new OldRequests("900px");
    const chat = SampleData.conversation.withResponder(new ChatResponder("lead"));
    requests.feed.context.answer(MethodName.ChatList, () => [chat.toJson()])
      .answer(MethodName.ChatListMembers, t => ChatIdParams.fromJson(t).chatId === chat.id
        ? [new ChatMember(chat.id, "lead", chat.createdAt, null, false).toJson()] : []);
  });

  afterEach(() => {
    requests.feed.release();
    DocsShot.hideColumn();
  });

  it("shows the chat's end with the request's row above the message box, in light and dark", async () => {
    requests.talk(4, 0).ask("npm test", 20);
    requests.talk(25, 21);
    await requests.feed.openWithComposerAsync();
    await requests.waitingAsync(1);
    const element = requests.feed.view.element();
    element.style.height = "420px";
    element.style.zoom = "2";
    await requests.feed.view.settleAsync();
    await requests.feed.scrollToEndAsync();
    expect(requests.words()).toContain("npm test");

    await DocsShot.takeAsync("approving-request-above", element, true);
  });
});
