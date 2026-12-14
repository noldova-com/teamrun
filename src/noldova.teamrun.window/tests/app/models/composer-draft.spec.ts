/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AttachmentInput, Draft, MessageAttachment, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { ComposerDraft } from "../../../src/app/models/composer-draft";
import { SavedAttachment } from "../../../src/app/models/saved-attachment";

describe("ComposerDraft", () => {
  const saved = new SavedAttachment(new MessageAttachment("notes.txt", "text/plain", 1, "D:/data/attachments/drafts/c1/notes.txt"));

  it("is empty while it holds only blank text and no files", () => {
    expect(new ComposerDraft("c1", " \n\t", []).isEmpty).toBe(true);
    expect(new ComposerDraft("c1", "hi", []).isEmpty).toBe(false);
    expect(new ComposerDraft("c1", "", [saved]).isEmpty).toBe(false);
  });

  it("keeps its own copy of the files it was given", () => {
    const attachments = [saved];
    const draft = new ComposerDraft("c1", "", attachments);

    attachments.pop();

    expect(draft.attachments).toEqual([saved]);
  });

  it("goes after an earlier draft with a blank line between, or takes the text of the one that has some, and puts the earlier files first, of which those up to the limit fit", () => {
    const earlier = ComposerDraft.of(new Draft("c1", "first", [new MessageAttachment("a.txt", "text/plain", 1, "D:/a.txt")], [], 3, "2026-01-01T00:00:00.000Z"));
    const textAfter = (text: string, before: string): string => new ComposerDraft("c1", text, []).after(new ComposerDraft("c1", before, [])).text;
    const full = new ComposerDraft("c1", "", Array.from({ length: ProtocolResources.maximumAttachments }, () => saved)).after(earlier);

    expect([textAfter("second", "first"), textAfter(" ", "first"), textAfter(" second", " "), textAfter(" ", "")]).toEqual(["first\n\nsecond", "first", " second", " "]);
    expect([full.attachments.length, full.attachments[0]?.name, full.text]).toEqual([ProtocolResources.maximumAttachments + 1, "a.txt", "first"]);
    expect([full.fitting.attachments, full.fitting.text, full.leftOut, full.fitting.leftOut])
      .toEqual([full.attachments.slice(0, ProtocolResources.maximumAttachments), "first", [saved], []]);
  });

  it("becomes the save parameters of its conversation, text, files and the revision it replaces, taking each file's input after the one before", async () => {
    const other = new SavedAttachment(new MessageAttachment("other.txt", "text/plain", 1, "D:/data/attachments/drafts/c1/other.txt"));
    const asked: string[] = [];
    let open = 0;

    const params = await new ComposerDraft("c1", "hello", [saved, other]).toParams(async attachment => {
      expect(open).toBe(0);
      open++;
      asked.push(attachment.name);
      await Promise.resolve();
      open--;
      return new AttachmentInput(attachment.name, attachment.mediaType, null, `D:/prepared/${attachment.name}`);
    }, 4);

    expect(asked).toEqual(["notes.txt", "other.txt"]);
    expect(params.chatId).toBe("c1");
    expect(params.text).toBe("hello");
    expect(params.revision).toBe(4);
    expect(params.attachments.map(t => t.path)).toEqual(["D:/prepared/notes.txt", "D:/prepared/other.txt"]);
  });
});
