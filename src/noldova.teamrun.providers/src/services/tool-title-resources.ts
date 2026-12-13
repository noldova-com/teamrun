/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export class ToolTitleResources {
  public static readonly patternField: string = "pattern";
  public static readonly reads: readonly string[] = ["read", "read_file"];
  public static readonly edits: readonly string[] = ["edit", "multiedit", "notebookedit", "write", "edit_file", "write_file"];
  public static readonly listings: readonly string[] = ["ls", "list_files"];
  public static readonly searches: readonly string[] = ["search", "find", "grep", "glob"];
  public static readonly webSearch: string = "websearch";
  public static readonly fetches: readonly string[] = ["fetch", "webfetch"];

  public static read(count: number): string {
    return `Read ${count} files`;
  }

  public static edited(files: readonly string[]): string {
    return files.length > 1 ? `Edited ${files.length} files` : `Edited ${files.join(String.empty)}`;
  }

  public static searchedWeb(query: string): string {
    return `Searched the web for ${query}`;
  }

  public static used(tool: string): string {
    return `Used ${tool}`;
  }
}
