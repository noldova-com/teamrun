/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AttachmentInput, Draft, MessageAttachment, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { AttachmentLimitException } from "../../../src/app/exceptions/attachment-limit.exception";
import type { ComposerAttachment } from "../../../src/app/models/composer-attachment";
import { ComposerDraft } from "../../../src/app/models/composer-draft";
import { SavedAttachment } from "../../../src/app/models/saved-attachment";

describe("ComposerDraft", () => {
  const saved = new SavedAttachment(new MessageAttachment("notes.txt", "text/plain", 1, "D:/data/attachments/drafts/c1/notes.txt"));

  it("is empty while it holds only blank text and no files", () => {
    expect(new ComposerDraft("c1", " \n\t", []).isEmpty).toBe(true);
    expect(new ComposerDraft("c1", "hi", []).isEmpty).toBe(false);
    expect(new ComposerDraft("c1", "", [saved]).isEmpty).toBe(false);
  });

  it("goes below a stored draft after one empty line, with the stored files first, and leaves out an empty side", () => {
    const other = new SavedAttachment(new MessageAttachment("other.txt", "text/plain", 1, "D:/data/attachments/drafts/c1/other.txt"));
    const stored = (text: string): Draft => new Draft("c1", text, [new MessageAttachment("first.txt", "text/plain", 1, "D:/first.txt")], [], 2, "2026-12-14T00:00:00.000Z");
    const after = (text: string, typed: string): string => new ComposerDraft("c1", typed, []).below(ComposerDraft.from(stored(text))).text;

    const joined = new ComposerDraft("c1", "typed", [other]).below(ComposerDraft.from(stored("stored")));

    expect([joined.conversationId, joined.text, joined.attachments.map(t => t.name)]).toEqual(["c1", "stored\n\ntyped", ["first.txt", "other.txt"]]);
    expect([after("stored\n\n", " typed"), after("", "typed"), after("stored ", " \n")]).toEqual(["stored\n\n typed", "typed", "stored "]);
  });

  it("leaves no blank lines at the end when the part a box showed is cleared there, and keeps what is written in its place as it is", () => {
    const content = new ComposerDraft("c1", "hello\n\ntyped", []);
    const shown = new ComposerDraft("c1", "typed", []);
    const after = (text: string): string => content.merged(shown, new ComposerDraft("c1", text, [])).text;

    expect([after(""), after("typed more "), after("other")]).toEqual(["hello", "hello\n\ntyped more ", "hello\n\nother"]);
  });

  it("changes only the lines between those a box's change kept at its start and end", () => {
    const content = new ComposerDraft("c1", "hello\n\nfirst\nA\nend", []);
    const merged = content.merged(new ComposerDraft("c1", "first\nA\nend", []), new ComposerDraft("c1", "first\nB\nend", []));

    expect(merged.text).toBe("hello\n\nfirst\nB\nend");
  });

  it("puts a change where the lines around it are, though the same lines come again and another window changed others, and keeps both texts where it can't tell", () => {
    const merged = (content: string, shown: string, typed: string): string =>
      new ComposerDraft("c1", content, []).merged(new ComposerDraft("c1", shown, []), new ComposerDraft("c1", typed, [])).text;

    expect([
      merged("C\npending\nB\npending", "A\npending\nB\npending", "A\ndone\nB\npending"),
      merged("X\nA\nB", "A\nB", "A\nnew\nB"),
      merged("pending\npending", "pending", "done")
    ]).toEqual(["C\ndone\nB\npending", "X\nA\nnew\nB", "pending\npending\n\ndone"]);
  });

  it("knows a saved file read again as the one the box showed, so a file removed there stays removed", () => {
    const saved = (name: string): SavedAttachment => new SavedAttachment(new MessageAttachment(name, "text/plain", 1, `D:/data/${name}`));
    const shown = new ComposerDraft("c1", "text", [saved("a.txt"), saved("b.txt")]);
    const read = new ComposerDraft("c1", "text, more", [saved("a.txt"), saved("b.txt")]);

    const merged = read.merged(shown, new ComposerDraft("c1", "text", shown.attachments.slice(1)));

    expect([merged.text, merged.attachments.map(t => t.name)]).toEqual(["text, more", ["b.txt"]]);
  });

  it("lets its files go, and empties for the same chat", () => {
    const attachment = new SavedAttachment(new MessageAttachment("other.txt", "text/plain", 1, "D:/other.txt"));
    const dispose = vi.spyOn(attachment, "dispose");
    const draft = new ComposerDraft("c1", "typed", [attachment]);

    draft.dispose();
    const emptied = draft.emptied();

    expect([dispose.mock.calls.length, emptied.conversationId, emptied.isEmpty]).toEqual([1, "c1", true]);
  });

  it("keeps its own copy of the files it was given", () => {
    const attachments = [saved];
    const draft = new ComposerDraft("c1", "", attachments);

    attachments.pop();

    expect(draft.attachments).toEqual([saved]);
  });

  it("becomes no save parameters with more files than a message takes, and prepares none of them", async () => {
    const files = Array.from({ length: ProtocolResources.maximumAttachments + 1 }, (_, i) =>
      new SavedAttachment(new MessageAttachment(`${i}.txt`, "text/plain", 1, `D:/data/${i}.txt`)));
    const input = vi.fn((attachment: ComposerAttachment) => Promise.resolve(new AttachmentInput(attachment.name, attachment.mediaType, null, "D:/data/a.txt")));

    await expect(new ComposerDraft("c1", "hello", files).toParams(input, 0)).rejects.toBeInstanceOf(AttachmentLimitException);
    const prepared = input.mock.calls.length;
    const params = await new ComposerDraft("c1", "hello", files.slice(1)).toParams(input, 0);

    expect([prepared, params.attachments.length]).toEqual([0, ProtocolResources.maximumAttachments]);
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
