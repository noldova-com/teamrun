/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";

import type { IDraftView } from "../../../src/app/interfaces/i-draft-view";
import type { IKeptDrafts } from "../../../src/app/interfaces/i-kept-drafts";
import { ComposerDraft } from "../../../src/app/models/composer-draft";
import { KeptDraft } from "../../../src/app/models/kept-draft";
import { PickedAttachment } from "../../../src/app/models/picked-attachment";

describe("KeptDraft", () => {
  const drafts: IKeptDrafts = {
    keep: t => void calls.push(`keep ${t.take().text}`),
    startSending: t => void calls.push(`start ${t.take().text}`),
    endSending: (t, isSent) => void calls.push(`end ${t.take().text} ${isSent}`),
    release: t => void calls.push(`release ${t.take().text}`)
  };
  const view: IDraftView = { leaveEdit: () => undefined, show: () => void calls.push("show") };
  let calls: string[] = [];

  beforeEach(() => {
    calls = [];
  });

  it("tells its service of each change, each send's start and end, and its release, which lets its files' previews go", async () => {
    const draft = new KeptDraft(new ComposerDraft("c1", "stored", []), drafts, view);
    const file = new PickedAttachment(new File(["a"], "a.txt"));
    const dispose = vi.spyOn(file, "dispose");
    await draft.ready;
    expect([draft.isReading, draft.take().text, draft.takeMissing(), await draft.flush()]).toEqual([false, "stored", null, true]);

    draft.edit(new ComposerDraft("c1", "typed", [file]));
    draft.startSending();
    draft.endSending(true);
    draft.release();

    expect([calls, dispose.mock.calls.length]).toEqual([["keep typed", "start typed", "end typed true", "release typed"], 1]);
  });

  it("shows what its service gives it, but not what it shows already", () => {
    const draft = new KeptDraft(new ComposerDraft("c1", "stored", []), drafts, view);

    draft.show(new ComposerDraft("c1", "stored", []));
    draft.show(new ComposerDraft("c1", "other", []));

    expect([draft.take().text, calls]).toEqual(["other", ["show"]]);
  });

  it("names the files that are gone once, and keeps the draft without them from then on", () => {
    const draft = new KeptDraft(new ComposerDraft("c1", "stored", []), drafts, view, ["plan.txt", "look.png"]);

    expect([draft.takeMissing(), draft.takeMissing(), calls]).toEqual([["plan.txt", "look.png"], null, ["keep stored"]]);
  });
});
