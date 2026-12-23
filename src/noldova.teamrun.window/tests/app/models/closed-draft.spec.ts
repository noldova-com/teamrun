/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { ClosedDraft } from "../../../src/app/models/closed-draft";

describe("ClosedDraft", () => {
  it("shows nothing, keeps nothing and has nothing to save", async () => {
    const draft = new ClosedDraft();

    draft.edit();
    draft.startSending();
    draft.endSending();
    draft.release();
    await draft.ready;

    expect([draft.isReading, draft.take().isEmpty, draft.takeMissing(), await draft.flush()]).toEqual([true, true, null, true]);
  });
});
