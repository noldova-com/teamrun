/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { DetailKind, Message, MessageDetail, MessageStatus } from "@noldova/teamrun.protocol";

import { PartReads } from "./part-reads.fixture";
import { SampleData } from "./sample-data.fixture";

export class TooLargeNoteCase {
  public static readonly tooLargeText: string = "This folder is too large to checkpoint. Only the changes the teammate's own tools made are listed.";
  public static readonly outsideText: string = "Commands ran in /tmp, outside this chat's folder; changes made there aren't listed.";

  public static reply(id: string, repeated: boolean): Message {
    return SampleData.withStatus(new Message(id, "c1", 1, SampleData.reply.author, null, MessageStatus.Running, [], SampleData.provenance, SampleData.timestamp,
      SampleData.timestamp, null), MessageStatus.Completed, [
      new MessageDetail(0, DetailKind.Note, TooLargeNoteCase.tooLargeText, { source: "workingTree", changesNote: true, partialEvidence: true, checkpointReason: "TooLarge",
        ...repeated ? { repeated: true } : {} }, SampleData.timestamp),
      new MessageDetail(1, DetailKind.Note, TooLargeNoteCase.outsideText, { source: "workingTree", changesNote: true, folders: ["/tmp"] }, SampleData.timestamp)]);
  }

  public static cardsIn(root: ParentNode): number {
    return root.querySelectorAll("nol-teamrun-checkpoint-note").length;
  }

  public static notesIn(root: ParentNode): readonly string[] {
    return PartReads.texts(root, ".nol-teamrun-reply-note");
  }
}
