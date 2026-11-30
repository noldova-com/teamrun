/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Writable } from "node:stream";

import "@noldova/context.core";

import type { RepositoryFiles } from "../repository/repository-files.ts";
import type { ICommentReader } from "../structure/interfaces/i-comment.reader.ts";
import { MarkupCommentReader } from "../structure/markup-comment.reader.ts";
import { ScriptCommentReader } from "../structure/script-comment.reader.ts";
import { SourceFile } from "../structure/source-file.ts";
import { StyleCommentReader } from "../structure/style-comment.reader.ts";
import type { ICheck } from "./interfaces/i-check.ts";

export class CommentCheck implements ICheck {
  private static readonly READERS: ReadonlyMap<string, ICommentReader> = CommentCheck.createReaders();
  private static readonly API_DECLARATIONS: RegExp = /(?:^|\/)src\/api\/[^/]+\.d\.ts$/;
  private static readonly LINE_FEED: string = "\n";

  private readonly root: string;
  private readonly files: RepositoryFiles;

  public readonly title: string = "Comments";

  public constructor(root: string, files: RepositoryFiles) {
    this.root = root;
    this.files = files;
  }

  public async runAsync(output: Writable): Promise<boolean> {
    let checked = 0;
    let failures = 0;
    for (const file of await this.files.listAsync()) {
      const reader = CommentCheck.READERS.get(path.posix.extname(file));
      if (Object.isUndefined(reader) || CommentCheck.API_DECLARATIONS.test(file))
        continue;
      checked++;
      for (const line of CommentCheck.readCommentLines(reader, await readFile(path.join(this.root, file), "utf8"))) {
        output.write(`${file}:${line}: holds a comment; https://github.com/noldova-com/.github/blob/main/standards/CODE.md, Comments and API documentation, allows only the license header in source, tests, scripts, styles and templates.\n`);
        failures++;
      }
    }
    output.write(`Checked ${checked} files for comments other than the license header.\n`);
    return failures === 0;
  }

  private static createReaders(): ReadonlyMap<string, ICommentReader> {
    const readers = new Map<string, ICommentReader>();
    for (const extension of SourceFile.SCRIPT_EXTENSIONS)
      readers.set(extension, new ScriptCommentReader());
    for (const extension of SourceFile.STYLE_EXTENSIONS)
      readers.set(extension, new StyleCommentReader());
    readers.set(".html", new MarkupCommentReader());
    return readers;
  }

  private static readCommentLines(reader: ICommentReader, text: string): readonly number[] {
    if (!text.startsWith(reader.header))
      return reader.readCommentLines(text);
    const headerLines = reader.header.split(CommentCheck.LINE_FEED).length - 1;
    return reader.readCommentLines(text.slice(reader.header.length)).map(t => t + headerLines);
  }
}
