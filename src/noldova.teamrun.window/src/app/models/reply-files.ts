/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { FileChangeReader, FileChangeSummary, FileEdit, type Message, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

export class ReplyFiles {
  private static readonly reader: FileChangeReader = new FileChangeReader();

  public readonly reply: Message;
  public readonly files: readonly (FileEdit | FileChangeSummary)[];

  public constructor(reply: Message, files: readonly (FileEdit | FileChangeSummary)[]) {
    this.reply = reply;
    this.files = files;
  }

  public static of(reply: Message): ReplyFiles {
    return new ReplyFiles(reply, Object.isNull(reply.files) ? ReplyFiles.editsIn(reply)
      : reply.files.filter(t => !t.commandOutput || ProtocolResources.writtenImagePathPattern.test(t.path)));
  }

  public get hasChanges(): boolean {
    return this.files.some(t => !t.isBackInPlace);
  }

  public get counts(): readonly FileChangeSummary[] {
    return this.files.map(t => t instanceof FileEdit ? FileChangeSummary.fromEdit(t) : t);
  }

  public editsOf(path: string): readonly FileEdit[] {
    return ReplyFiles.editsIn(this.reply).filter(t => ReplyFiles.reader.isSameFile(t.path, path));
  }

  private static editsIn(reply: Message): readonly FileEdit[] {
    return [...ReplyFiles.reader.followedFilesOf(reply),
      ...ReplyFiles.reader.commandOutputsOf(reply).filter(t => ProtocolResources.writtenImagePathPattern.test(t.path))];
  }
}
