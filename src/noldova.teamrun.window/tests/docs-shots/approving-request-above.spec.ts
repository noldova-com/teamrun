/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { OldRequests } from "../fixtures/old-requests.fixture";
import { DocsShot } from "../fixtures/docs-shot.fixture";

describe("the approving page's docs shot of a request that is out of sight", () => {
  let requests: OldRequests;

  beforeEach(() => {
    DocsShot.showColumn();
    requests = new OldRequests("900px");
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
