/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { FileChangeReader, type FileChangeSummary, FileEdit, type Message, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

export class ReplyFiles {
  private static readonly reader: FileChangeReader = new FileChangeReader();

  public readonly reply: Message;
  public readonly files: readonly (FileEdit | FileChangeSummary)[];

  public constructor(reply: Message, files: readonly (FileEdit | FileChangeSummary)[]) {
    this.reply = reply;
    this.files = files;
  }

  public static of(reply: Message, isLoading: boolean): ReplyFiles {
    if (!Object.isNull(reply.files))
      return new ReplyFiles(reply, reply.files.filter(t => !t.commandOutput || ProtocolResources.writtenImagePathPattern.test(t.path)));
    return new ReplyFiles(reply, isLoading ? [] : ReplyFiles.editsIn(reply));
  }

  public changes(path: string): boolean {
    return this.files.some(t => ReplyFiles.reader.isSameFile(t.path, path));
  }

  public editsOf(path: string): readonly FileEdit[] {
    const edits = Object.isNull(this.reply.files) ? this.files.filter(t => t instanceof FileEdit) : ReplyFiles.editsIn(this.reply);
    return edits.filter(t => ReplyFiles.reader.isSameFile(t.path, path));
  }

  private static editsIn(reply: Message): readonly FileEdit[] {
    return [...ReplyFiles.reader.editedFilesOf(reply),
      ...ReplyFiles.reader.commandOutputsOf(reply).filter(t => ProtocolResources.writtenImagePathPattern.test(t.path))];
  }
}
