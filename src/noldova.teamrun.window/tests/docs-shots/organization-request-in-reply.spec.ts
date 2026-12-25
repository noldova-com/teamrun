/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DetailKind, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";
import { page } from "vitest/browser";

import { AnsweredRequests } from "../fixtures/answered-requests.fixture";
import { DocsShot } from "../fixtures/docs-shot.fixture";
import { OtherChatsFeed } from "../fixtures/other-chats-feed.fixture";
import { Required } from "../fixtures/required.fixture";
import { SendSteps } from "../fixtures/send-steps.fixture";
import { Wait } from "../fixtures/wait.fixture";

describe("the organization messages page's docs shot of requests answered while the manager's reply ran", () => {
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  let requests: AnsweredRequests;

  beforeEach(async () => {
    await page.viewport(1500, 1200);
    DocsShot.showColumn();
    requests = new AnsweredRequests("44rem");
    Object.assign(requests.feed.view.element().style, { zoom: "2", background: "var(--nol-panel)" });
  });

  afterEach(async () => {
    DocsShot.hideColumn();
    requests.feed.release();
    await page.viewport(viewportWidth, viewportHeight);
  });

  it("counts them in the reply's top line and shows each in the opened reply", async () => {
    const { at } = OtherChatsFeed;
    const said = (sequence: number, text: string, minute: number): MessageDetail => new MessageDetail(sequence, DetailKind.Text, text, null, at(minute));
    requests.feed.own("Please check the trail map.", 0)
      .put(1, "m0", [said(0, "I'm looking into it now.", 2), ...SendSteps.sent(1, "Bob", at(3)), said(3, "Bob ran the tests, and the map is right.", 8)], MessageStatus.Completed, 2, "Ann", 9);
    requests.asks("Bob", 4, AnsweredRequests.allowed("b-1", "npm test", 4), AnsweredRequests.denied("b-2", "npm run deploy", 5));
    await requests.feed.openAsync();
    const texts = (): readonly string[] => requests.feed.shownTexts(".name-work .name-text").map(t => t.replaceAll(/\s+/gu, " "));
    await Wait.until(() => expect(texts()).toEqual(["Worked for 7m 1s · 1 message to Bob · 1 request allowed, 1 denied"]));
    await requests.feed.clickAsync(".name-work .activity-toggle");
    await Wait.until(() => expect(requests.feed.shownTexts(".nol-teamrun-answer-outcome")).toEqual(["· Allowed once by you", "· Denied by you"]));
    await DocsShot.takeAsync("organization-request-in-reply", DocsShot.rowOf(Required.of(requests.feed.all(".name-work")[0])));
  });
});
