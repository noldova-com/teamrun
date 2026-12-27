/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ApprovalKind, ApprovalQuestion } from "@noldova/teamrun.protocol";

import { DocsShot } from "../fixtures/docs-shot.fixture";
import { RequestsOfTeam } from "../fixtures/requests-of-team.fixture";

describe("the organization messages page's docs shot of the requests of everyone below", () => {
  const unit = new ApprovalQuestion("unit", "Distance", "Which unit should a trail's distance use at first?", [], false, true, false);
  let requests: RequestsOfTeam;

  beforeEach(() => {
    DocsShot.showColumn();
    requests = new RequestsOfTeam("900px");
  });

  afterEach(() => {
    requests.feed.release();
    DocsShot.hideColumn();
  });

  it("shows five requests above the message box of the leader's chat, in light and dark", async () => {
    requests.talk(8, 0);
    requests.wait("Bob", "npm run docs:build", 20);
    requests.wait("Mia", "node scripts/move-notes.ts --from notes/2025 --to archive/2025 --keep-photos --check-links --fail-on-missing", 21);
    requests.wait("Zoe", unit.text, 22, ApprovalKind.Question, null, [unit]);
    requests.wait("Leo", "src/notes/trail-form.ts", 23, ApprovalKind.FileChange);
    requests.wait("Dan", "git push origin trail-distances", 24);
    await requests.openAsync(5);
    const element = requests.feed.view.element();
    element.style.height = "480px";
    element.style.zoom = "2";
    await requests.feed.view.settleAsync();
    await requests.listAsync(5);
    await requests.feed.scrollToEndAsync();

    await DocsShot.takeAsync("organization-requests-below", element, true);
  });
});
