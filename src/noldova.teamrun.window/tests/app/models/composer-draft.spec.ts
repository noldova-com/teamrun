/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { AnsweredFlag, AttachmentInput, type DraftSaveParams, DraftWriteId, MessageAttachment,
  Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { AttachmentLimitException } from "../../../src/app/exceptions/attachment-limit.exception";
import type { ComposerAttachment } from "../../../src/app/models/composer-attachment";
import { ComposerDraft } from "../../../src/app/models/composer-draft";
import { SavedAttachment } from "../../../src/app/models/saved-attachment";
import { DraftTexts } from "../../fixtures/draft-texts.fixture";

describe("ComposerDraft", () => {
  const write = new DraftWriteId("main", "write-1");
  const saved = new SavedAttachment(new MessageAttachment("notes.txt", "text/plain", 1, "D:/data/attachments/drafts/c1/notes.txt"));

  it("is empty while it holds only blank text and no files", () => {
    expect(new ComposerDraft("c1", " \n\t", []).isEmpty).toBe(true);
    expect(new ComposerDraft("c1", "hi", []).isEmpty).toBe(false);
    expect(new ComposerDraft("c1", "", [saved]).isEmpty).toBe(false);
  });

  it("goes below a stored draft after one empty line, with the stored files first, and leaves out an empty side", () => {
    const other = new SavedAttachment(new MessageAttachment("other.txt", "text/plain", 1, "D:/data/attachments/drafts/c1/other.txt"));

    const joined = new ComposerDraft("c1", "typed", [other]).below(DraftTexts.stored("stored"));

    expect([joined.conversationId, joined.text, joined.attachments.map(t => t.name)]).toEqual(["c1", "stored\n\ntyped", ["first.txt", "other.txt"]]);
    expect([DraftTexts.below("stored\n\n", " typed"), DraftTexts.below("", "typed"), DraftTexts.below("stored ", " \n")]).toEqual(["stored\n\n typed", "typed", "stored "]);
  });

  it("leaves no blank lines at the end when the part a box showed is cleared there, and keeps what is written in its place as it is", () => {
    expect(["", "typed more ", "other"].map(t => DraftTexts.merged("hello\n\ntyped", "typed", t))).toEqual(["hello", "hello\n\ntyped more ", "hello\n\nother"]);
  });

  it("changes only the lines between those a box's change kept at its start and end", () => {
    const content = new ComposerDraft("c1", "hello\n\nfirst\nA\nend", []);
    const merged = content.merged(new ComposerDraft("c1", "first\nA\nend", []), new ComposerDraft("c1", "first\nB\nend", []));

    expect(merged.text).toBe("hello\n\nfirst\nB\nend");
  });

  it("puts a change where the lines around it are, though the same lines come again and another window changed others, and keeps both texts where it can't tell", () => {
    expect([
      DraftTexts.merged("C\npending\nB\npending", "A\npending\nB\npending", "A\ndone\nB\npending"),
      DraftTexts.merged("X\nA\nB", "A\nB", "A\nnew\nB"),
      DraftTexts.merged("pending\npending", "pending", "done")
    ]).toEqual(["C\ndone\nB\npending", "X\nA\nnew\nB", "pending\npending\n\ndone"]);
  });

  it("leaves a line alone that only looks like the one changed here, when another window changed that one, and keeps both changes", () => {
    expect(DraftTexts.merged("A\nblocked\nB\npending", "A\npending\nB\npending", "A\ndone\nB\npending")).toBe("A\nblocked\nB\npending\n\ndone");
  });

  it("is the changed text as it is when the newer text is the one the box showed, however often its lines come again", () => {
    expect(DraftTexts.merged("x\nx\nx\nx", "x\nx\nx\nx", "x\nx\ny\nx\nx\n")).toBe("x\nx\ny\nx\nx\n");
  });

  it("knows a saved file read again as the one the box showed, so a file removed there stays removed", () => {
    const shown = new ComposerDraft("c1", "text", ["a.txt", "b.txt"].map(t => DraftTexts.file(t)));
    const read = new ComposerDraft("c1", "text, more", ["a.txt", "b.txt"].map(t => DraftTexts.file(t)));

    const merged = read.merged(shown, new ComposerDraft("c1", "text", shown.attachments.slice(1)));

    expect([merged.text, merged.attachments.map(t => t.name)]).toEqual(["text, more", ["b.txt"]]);
  });

  it("keeps the box's own file where the newer draft holds it too, and is the same as a draft with that file read again", () => {
    const shown = new ComposerDraft("c1", "text", [DraftTexts.file("a.txt")]);
    const read = new ComposerDraft("c1", "text", [DraftTexts.file("a.txt")]);

    const merged = read.merged(shown, shown);

    expect([merged.attachments[0] === shown.attachments[0], merged.isSame(read)]).toEqual([true, true]);
    expect([merged.isSame(new ComposerDraft("c1", "text", [DraftTexts.file("b.txt")])), merged.isSame(new ComposerDraft("c1", "text", [DraftTexts.picked("a.txt")]))]).toEqual([false, false]);
  });

  it("keeps the flags it answers through a join and a change, each once, drops the ones the box dropped, and isn't the same without them", async () => {
    const draft = (text: string, ...flagIds: readonly string[]): ComposerDraft =>
      new ComposerDraft("c1", text, [], flagIds.map(t => new AnsweredFlag(t, "Which branch?")));
    const flagsOf = (value: ComposerDraft | DraftSaveParams): readonly string[] => value.answeredFlags.map(t => t.id);

    const merged = draft("text", "f1", "f2", "f3").merged(draft("text", "f1", "f2"), draft("text", "f2", "f4"));
    const params = await draft("text", "f1").toParams(() => Promise.resolve(new AttachmentInput("a.txt", "text/plain", null, "D:/a.txt")), 0, write);

    const joined = draft("b", "f1", "f2").below(draft("a", "f2", "f3"));

    expect([flagsOf(joined), flagsOf(merged), flagsOf(draft("text", "f1").answering(draft("", "f1", "f2").answeredFlags)), flagsOf(params)])
      .toEqual([["f2", "f3", "f1"], ["f2", "f3", "f4"], ["f1", "f2"], ["f1"]]);
    expect(draft("text", "f1", "f2").isSame(draft("text", "f2", "f1"))).toBe(true);
    expect([draft("text"), draft("text", "f2")].map(t => draft("text", "f1").isSame(t))).toEqual([false, false]);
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

    await expect(new ComposerDraft("c1", "hello", files).toParams(input, 0, write)).rejects.toBeInstanceOf(AttachmentLimitException);
    const prepared = input.mock.calls.length;
    const params = await new ComposerDraft("c1", "hello", files.slice(1)).toParams(input, 0, write);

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
    }, 4, write);

    expect(asked).toEqual(["notes.txt", "other.txt"]);
    expect(params.chatId).toBe("c1");
    expect(params.text).toBe("hello");
    expect(params.revision).toBe(4);
    expect(params.write).toBe(write);
    expect(params.attachments.map(t => t.path)).toEqual(["D:/prepared/notes.txt", "D:/prepared/other.txt"]);
  });
});
