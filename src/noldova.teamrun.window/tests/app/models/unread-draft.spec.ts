/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { MessageAttachment } from "@noldova/teamrun.protocol";

import { SavedAttachment } from "../../../src/app/models/saved-attachment";
import { UnreadDraft } from "../../../src/app/models/unread-draft";

describe("UnreadDraft", () => {
  const fileOf = (name: string): SavedAttachment => new SavedAttachment(new MessageAttachment(name, "text/plain", 1, `D:/${name}`));

  it("tells the text and files added since the read started from those the field already had", () => {
    const old = fileOf("old.txt");
    const added = fileOf("new.txt");
    const unread = new UnreadDraft("c1", "kept", [old]);
    const textOf = (text: string): string => unread.addedIn(text, []).text;

    expect([textOf("kept"), textOf("kept and more"), textOf("ke"), textOf(""), textOf("changed")]).toEqual(["", " and more", "", "", "changed"]);
    expect(unread.addedIn("kept", [old, added]).attachments).toEqual([added]);
    expect([unread.addedIn("kept", [old]).isEmpty, unread.addedIn("kept", []).conversationId]).toEqual([true, "c1"]);
  });
});
