/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { relative, resolve, sep } from "node:path";

import "@noldova/context.core";
import { FileChangeReader, type FileEdit, type Message } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources.js";
import { CommandWrites } from "../engine/command-writes.js";
import { ToolPaths } from "../engine/tool-paths.js";
import { FileWithin } from "../projects/file-within.js";

export class ReplyFiles {
  private readonly folder: string;
  private readonly paths: ToolPaths;
  private readonly edited: ReadonlyMap<string, string>;
  private readonly known: ReadonlyMap<string, string>;
  private readonly written: ReadonlyMap<string, string>;
  private readonly secret: ReadonlySet<string>;

  public constructor(folder: string, replies: readonly Message[]) {
    this.folder = folder;
    this.paths = new ToolPaths([folder]);
    const reader = new FileChangeReader();
    const edits = replies.flatMap(t => reader.editedFilesOf(t));
    this.edited = this.keyed(edits.map(t => t.path));
    this.known = this.keyed(edits.flatMap(t => [...t.earlierPaths, t.path]));
    this.written = this.keyed(replies.flatMap(t => reader.commandOutputsOf(t)).map(t => t.path));
    this.secret = new Set(edits.filter(t => this.isSecretEdit(t)).map(t => this.keyOf(t.path)));
  }

  public get all(): readonly string[] {
    return [...this.known.values()];
  }

  public has(path: string): boolean {
    return this.known.has(this.keyOf(path));
  }

  public isSecret(path: string): boolean {
    return this.secret.has(this.keyOf(path)) || Resources.secretFilePattern.test(this.nameOf(path));
  }

  public isOutside(path: string): boolean {
    return !FileWithin.isInside(this.folder, resolve(this.folder, path));
  }

  public nameOf(path: string): string {
    const absolute = resolve(this.folder, path);
    return this.isOutside(absolute) ? absolute : relative(this.folder, absolute).split(sep).join(Resources.checkpointPathSeparator);
  }

  public ownOf(path: string): string {
    return this.known.get(this.keyOf(path)) ?? path;
  }

  public editedBeside(shown: readonly string[]): readonly string[] {
    return ReplyFiles.beside(this.edited, new Set(shown.map(t => this.keyOf(t))));
  }

  public writtenBeside(shown: readonly string[]): readonly string[] {
    return ReplyFiles.beside(this.written, new Set([...this.known.keys(), ...shown.map(t => this.keyOf(t))]));
  }

  private isSecretEdit(edit: FileEdit): boolean {
    return [...edit.earlierPaths, edit.path].some(t => Resources.secretFilePattern.test(this.nameOf(t)));
  }

  private keyed(paths: readonly string[]): ReadonlyMap<string, string> {
    return new Map(paths.map(t => [this.keyOf(t), t]));
  }

  private keyOf(path: string): string {
    return CommandWrites.pathKey(resolve(this.folder, path), this.paths);
  }

  private static beside(paths: ReadonlyMap<string, string>, keys: ReadonlySet<string>): readonly string[] {
    return [...paths].filter(([key]) => !keys.has(key)).map(([, path]) => path);
  }
}
