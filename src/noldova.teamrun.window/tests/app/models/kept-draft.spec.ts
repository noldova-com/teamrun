/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import { ComposerDraft } from "../../../src/app/models/composer-draft";
import { KeptDraft } from "../../../src/app/models/kept-draft";
import { PickedAttachment } from "../../../src/app/models/picked-attachment";

describe("KeptDraft", () => {
  it("keeps each change at once, empties only once its text is sent, and lets its files' previews go", async () => {
    const kept: string[] = [];
    const draft = new KeptDraft(new ComposerDraft("c1", "stored", []), t => kept.push(t.text));
    const file = new PickedAttachment(new File(["a"], "a.txt"));
    const dispose = vi.spyOn(file, "dispose");
    await draft.ready;
    expect([draft.isReading, draft.take().text, draft.takeMissing(), await draft.flush()]).toEqual([false, "stored", null, true]);

    draft.edit(new ComposerDraft("c1", "typed", [file]));
    draft.release();
    draft.startSending();
    draft.endSending(false);
    const refused = draft.take().text;
    draft.endSending(true);

    expect([refused, draft.take().text, kept, dispose.mock.calls.length]).toEqual(["typed", "", ["typed", ""], 2]);
  });

  it("names the files that are gone once, and keeps the draft without them from then on", () => {
    const kept: string[] = [];
    const draft = new KeptDraft(new ComposerDraft("c1", "stored", []), t => kept.push(t.text), ["plan.txt", "look.png"]);

    expect([draft.takeMissing(), draft.takeMissing(), kept]).toEqual([["plan.txt", "look.png"], null, ["stored"]]);
  });
});
