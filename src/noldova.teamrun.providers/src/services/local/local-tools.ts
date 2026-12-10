/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawn } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";
import "@noldova/context.core";
import type { JsonObject } from "@noldova/context.json";
import { ApprovalKind } from "@noldova/teamrun.protocol";
import type { LocalChatTool } from "./local-chat-stream.js";

export interface LocalToolResult {
  readonly output: string;
  readonly isError: boolean;
}

export class LocalTools {
  public static readonly readFile: string = "read_file";
  public static readonly listFiles: string = "list_files";
  public static readonly writeFile: string = "write_file";
  public static readonly editFile: string = "edit_file";
  public static readonly runCommand: string = "run_command";
  private static readonly maxOutput: number = 20000;
  private static readonly commandTimeout: number = 120000;

  public static definitions(readOnly: boolean): readonly LocalChatTool[] {
    const path = { type: "string", description: "A path relative to the project's folder, or absolute." };
    const reading: LocalChatTool[] = [
      LocalTools.tool(LocalTools.listFiles, "Lists the files and folders in a folder of the project.", { path }, ["path"]),
      LocalTools.tool(LocalTools.readFile, "Reads a text file, with line numbers. Give offset and limit (lines) for a part of a long file.",
        { path, offset: { type: "integer" }, limit: { type: "integer" } }, ["path"])];
    if (readOnly)
      return reading;
    return [...reading,
      LocalTools.tool(LocalTools.writeFile, "Writes a whole text file, creating it and its folders when missing.", { path, content: { type: "string" } }, ["path", "content"]),
      LocalTools.tool(LocalTools.editFile, "Replaces one exact, unique piece of text in a file with new text.",
        { path, old_text: { type: "string" }, new_text: { type: "string" } }, ["path", "old_text", "new_text"]),
      LocalTools.tool(LocalTools.runCommand, process.platform === "win32" ? "Runs a PowerShell command in the project's folder and returns its output."
        : "Runs a shell command in the project's folder and returns its output.", { command: { type: "string" } }, ["command"])];
  }

  public static has(name: string): boolean {
    return [LocalTools.readFile, LocalTools.listFiles, LocalTools.writeFile, LocalTools.editFile, LocalTools.runCommand].includes(name);
  }

  public static kindOf(name: string): ApprovalKind | null {
    if (name === LocalTools.runCommand)
      return ApprovalKind.Command;
    return name === LocalTools.writeFile || name === LocalTools.editFile ? ApprovalKind.FileChange : null;
  }

  public static async runAsync(name: string, input: JsonObject, folder: string, signal: AbortSignal): Promise<LocalToolResult> {
    try {
      switch (name) {
        case LocalTools.listFiles: {
          const path = LocalTools.pathOf(input, folder);
          return LocalTools.ok(readdirSync(path).map(t => statSync(join(path, t)).isDirectory() ? `${t}/` : t).join("\n"));
        }
        case LocalTools.readFile: {
          const lines = readFileSync(LocalTools.pathOf(input, folder), "utf8").split("\n");
          const offset = Math.max(1, typeof input["offset"] === "number" ? input["offset"] : 1);
          const limit = typeof input["limit"] === "number" ? input["limit"] : 2000;
          return LocalTools.ok(lines.slice(offset - 1, offset - 1 + limit).map((t, index) => `${String(offset + index)}\t${t}`).join("\n"));
        }
        case LocalTools.writeFile: {
          const path = LocalTools.pathOf(input, folder);
          mkdirSync(dirname(path), { recursive: true });
          writeFileSync(path, String(input["content"] ?? ""));
          return LocalTools.ok(`Wrote ${path}.`);
        }
        case LocalTools.editFile: {
          const path = LocalTools.pathOf(input, folder);
          const text = readFileSync(path, "utf8");
          const old = String(input["old_text"] ?? "");
          const count = old.length === 0 ? 0 : text.split(old).length - 1;
          if (count !== 1)
            return { output: `old_text was found ${String(count)} times in ${path}; it must be found exactly once.`, isError: true };
          writeFileSync(path, text.replace(old, () => String(input["new_text"] ?? "")));
          return LocalTools.ok(`Edited ${path}.`);
        }
        case LocalTools.runCommand:
          return await LocalTools.commandAsync(String(input["command"] ?? ""), folder, signal);
        default:
          return { output: `There's no tool ${name}.`, isError: true };
      }
    }
    catch (error) {
      return { output: error instanceof Error ? error.message : String(error), isError: true };
    }
  }

  private static commandAsync(command: string, folder: string, signal: AbortSignal): Promise<LocalToolResult> {
    return new Promise(done => {
      const child = process.platform === "win32"
        ? spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", command], { cwd: folder, windowsHide: true })
        : spawn("/bin/sh", ["-c", command], { cwd: folder });
      let output = "";
      const take = (chunk: Buffer): void => {
        output = (output + chunk.toString("utf8")).slice(-LocalTools.maxOutput);
      };
      child.stdout.on("data", take);
      child.stderr.on("data", take);
      const stop = (): void => {
        child.kill();
      };
      const timer = setTimeout(stop, LocalTools.commandTimeout);
      signal.addEventListener("abort", stop, { once: true });
      child.once("error", error => {
        clearTimeout(timer);
        done({ output: error.message, isError: true });
      });
      child.once("close", code => {
        clearTimeout(timer);
        signal.removeEventListener("abort", stop);
        done({ output: `${output.trimEnd()}\n[exit code ${String(code)}]`.trimStart(), isError: code !== 0 });
      });
    });
  }

  private static pathOf(input: JsonObject, folder: string): string {
    const path = String(input["path"] ?? ".");
    return isAbsolute(path) ? path : resolve(folder, path);
  }

  private static ok(output: string): LocalToolResult {
    return { output, isError: false };
  }

  private static tool(name: string, description: string, properties: object, required: readonly string[]): LocalChatTool {
    return { type: "function", function: { name, description, parameters: { type: "object", properties, required } } };
  }
}
