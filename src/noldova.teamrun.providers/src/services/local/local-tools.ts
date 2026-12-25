/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import "@noldova/context.core";
import type { JsonObject, JsonReader } from "@noldova/context.json";
import { HeldDatabases, ToolPaths } from "@noldova/teamrun.core";
import { ApprovalKind } from "@noldova/teamrun.protocol";

import { LocalChatTool } from "../../models/local-chat-tool.js";
import { LocalToolResult } from "../../models/local-tool-result.js";
import { FailureDescriber } from "../failure-describer.js";
import { LocalResources } from "./local-resources.js";

export class LocalTools {
  public static readonly readFile: string = "read_file";
  public static readonly listFiles: string = "list_files";
  public static readonly writeFile: string = "write_file";
  public static readonly editFile: string = "edit_file";
  public static readonly runCommand: string = "run_command";
  public static readonly readCommand: string = "read_command";
  public static readonly stopCommand: string = "stop_command";
  public static readonly commandField: string = "command";
  public static readonly backgroundField: string = "background";
  public static readonly waitField: string = "wait_seconds";
  public static readonly commandIdField: string = "command_id";
  public static readonly pathField: string = "path";
  private static readonly contentField: string = "content";
  private static readonly offsetField: string = "offset";
  private static readonly limitField: string = "limit";
  private static readonly oldTextField: string = "old_text";
  private static readonly newTextField: string = "new_text";
  private static readonly projectFolder: string = ".";
  private static readonly readLimit: number = 2000;
  private static readonly listLimit: number = 1000;
  private static readonly chunkSize: number = 65536;

  public static definitions(readOnly: boolean, platform: string): readonly LocalChatTool[] {
    const path: JsonObject = { type: "string", description: "A path relative to the project's folder, or absolute." };
    const text: JsonObject = { type: "string" };
    const integer: JsonObject = { type: "integer" };
    const reading = [
      LocalTools.tool(LocalTools.listFiles, "Lists the files and folders in a folder of the project.", { path }, [LocalTools.pathField]),
      LocalTools.tool(LocalTools.readFile, "Reads a text file, with line numbers. Give offset and limit (lines) for a part of a long file.",
        { path, offset: integer, limit: integer }, [LocalTools.pathField])];
    if (readOnly)
      return reading;
    return [...reading,
      LocalTools.tool(LocalTools.writeFile, "Writes a whole text file, creating it and its folders when missing.",
        { path, content: text }, [LocalTools.pathField, LocalTools.contentField]),
      LocalTools.tool(LocalTools.editFile, "Replaces one exact, unique piece of text in a file with new text.",
        { path, old_text: text, new_text: text }, [LocalTools.pathField, LocalTools.oldTextField, LocalTools.newTextField]),
      LocalTools.tool(LocalTools.runCommand, platform === LocalResources.windowsPlatform
        ? LocalTools.describeRun("PowerShell") : LocalTools.describeRun("shell"), { command: text, background: { type: "boolean" }, wait_seconds: integer },
      [LocalTools.commandField]),
      LocalTools.tool(LocalTools.readCommand,
        "Returns what a background command wrote since you last read it, and whether it still runs. Give wait_seconds, up to 600, to wait for its end.",
        { command_id: text, wait_seconds: integer }, [LocalTools.commandIdField]),
      LocalTools.tool(LocalTools.stopCommand, "Stops a background command.", { command_id: text }, [LocalTools.commandIdField])];
  }

  public static kindOf(name: string): ApprovalKind | null {
    if (name === LocalTools.runCommand)
      return ApprovalKind.Command;
    return name === LocalTools.writeFile || name === LocalTools.editFile ? ApprovalKind.FileChange : null;
  }

  public static readsOutside(name: string, input: JsonReader, folder: string, others: readonly string[]): boolean {
    if (name !== LocalTools.readFile && name !== LocalTools.listFiles)
      return false;
    const path = LocalTools.pathOf(input, folder);
    return ![folder, ...others].some(t => LocalTools.isInside(t, path));
  }

  public static runsCommands(name: string): boolean {
    return name === LocalTools.runCommand || name === LocalTools.readCommand || name === LocalTools.stopCommand;
  }

  public static run(name: string, input: JsonReader, folder: string, extraFolders: readonly string[]): LocalToolResult {
    try {
      switch (name) {
        case LocalTools.listFiles:
          return LocalTools.list(LocalTools.pathOf(input, folder), [folder, ...extraFolders]);
        case LocalTools.readFile:
          return LocalTools.read(input, LocalTools.openedPathOf(input, folder));
        case LocalTools.writeFile:
          return LocalTools.write(LocalTools.openedPathOf(input, folder), input.readString(LocalTools.contentField));
        default:
          return LocalTools.edit(LocalTools.openedPathOf(input, folder), input.readString(LocalTools.oldTextField), input.readString(LocalTools.newTextField));
      }
    }
    catch (error) {
      return LocalToolResult.failed(FailureDescriber.describe(error));
    }
  }

  private static list(path: string, folders: readonly string[]): LocalToolResult {
    const names = readdirSync(path);
    const paths = new ToolPaths([path, ...folders]);
    const shown = names.slice(0, LocalTools.listLimit).map(t => {
      const reached = paths.reach(join(path, t));
      return !Object.isNull(reached) && statSync(reached).isDirectory() ? `${t}/` : t;
    });
    const more = names.length > shown.length ? [LocalResources.formatMoreEntries(names.length - shown.length)] : [];
    return LocalToolResult.ok([...shown, ...more].join("\n"));
  }

  private static read(input: JsonReader, path: string): LocalToolResult {
    const offset = Math.max(1, input.hasField(LocalTools.offsetField) ? input.readInteger(LocalTools.offsetField) : 1);
    const limit = Math.min(LocalTools.readLimit, input.hasField(LocalTools.limitField) ? input.readInteger(LocalTools.limitField) : LocalTools.readLimit);
    const lines = LocalTools.headOf(path, offset - 1 + limit).split("\n");
    return LocalToolResult.ok(lines.slice(offset - 1, offset - 1 + limit).map((t, index) => `${String(offset + index)}\t${t}`).join("\n"));
  }

  private static headOf(path: string, lines: number): string {
    const file = openSync(path, "r");
    try {
      const decoder = new TextDecoder();
      const chunk = Buffer.alloc(LocalTools.chunkSize);
      let text = String.empty;
      let total = 0;
      let read = readSync(file, chunk, 0, chunk.length, null);
      while (read > 0 && total < LocalResources.maxReadBytes && text.split("\n").length <= lines) {
        total += read;
        text += decoder.decode(chunk.subarray(0, read), { stream: true });
        read = readSync(file, chunk, 0, chunk.length, null);
      }
      return text + decoder.decode();
    }
    finally {
      closeSync(file);
    }
  }

  private static write(path: string, content: string): LocalToolResult {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
    return LocalToolResult.ok(`Wrote ${path}.`);
  }

  private static edit(path: string, oldText: string, newText: string): LocalToolResult {
    if (statSync(path).size > LocalResources.maxReadBytes)
      return LocalToolResult.failed(LocalResources.formatTooLargeToEdit(path));
    const text = readFileSync(path, "utf8");
    const count = oldText.length === 0 ? 0 : text.split(oldText).length - 1;
    if (count !== 1)
      return LocalToolResult.failed(`old_text was found ${String(count)} times in ${path}; it must be found exactly once.`);
    writeFileSync(path, text.replace(oldText, () => newText));
    return LocalToolResult.ok(`Edited ${path}.`);
  }

  private static openedPathOf(input: JsonReader, folder: string): string {
    const path = LocalTools.pathOf(input, folder);
    HeldDatabases.refuse(path);
    return path;
  }

  private static pathOf(input: JsonReader, folder: string): string {
    const path = input.hasField(LocalTools.pathField) ? input.readString(LocalTools.pathField) : LocalTools.projectFolder;
    return isAbsolute(path) ? path : resolve(folder, path);
  }

  private static isInside(folder: string, path: string): boolean {
    if (!LocalTools.contains(folder, path))
      return false;
    const reached = new ToolPaths([folder]).reach(path);
    return !Object.isNull(reached) && (!existsSync(reached) || LocalTools.contains(realpathSync(folder), realpathSync(reached)));
  }

  private static contains(folder: string, path: string): boolean {
    const step = relative(folder, path);
    return !isAbsolute(step) && step.split(sep)[0] !== "..";
  }

  private static describeRun(shell: string): string {
    return `Runs a ${shell} command in the project's folder and returns its output. After 120 seconds, or wait_seconds up to 600, it goes on in the background. `
      + "Set background for one that keeps running, such as a server.";
  }

  private static tool(name: string, description: string, properties: JsonObject, required: readonly string[]): LocalChatTool {
    return new LocalChatTool(name, description, { type: "object", properties, required: [...required] });
  }
}
