/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { Resources as CoreResources, TurnDetail } from "@noldova/teamrun.core";
import { DetailKind, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import type { ShellDialect } from "../enums/shell-dialect.js";
import { ShellStep } from "../models/shell-step.js";
import type { TerminalToolResult } from "../models/terminal-tool-result.js";
import { Resources } from "../resources.js";
import { TypedCallReader } from "./typed-call.reader.js";

export class TerminalToolReader {
  public static isStepTool(tool: string): boolean {
    return Resources.terminalStepTools.includes(tool);
  }

  public static isWrite(tool: string): boolean {
    return tool.endsWith(Resources.terminalWriteTool);
  }

  public static writeFailureOf(text: string, isDenied: boolean): string {
    return Resources.terminalKeysWords.failureOf(text, isDenied);
  }

  public static servedFieldsOf(tool: string, input: JsonValue): JsonObject {
    const shown = TypedCallReader.read(input, tool).input;
    return { [ProtocolResources.servedToolField]: tool, ...Object.isNull(shown) ? {} : { [ProtocolResources.servedInputField]: shown } };
  }

  public static read(tool: string, input: JsonValue, result: TerminalToolResult | null, payload: JsonObject, id: string,
    parentItemId: string | null = null): TurnDetail {
    const args = TerminalToolReader.objectOf(input);
    const report = result?.report ?? null;
    const isMasked = tool === Resources.terminalWriteTool && Object.isString(args?.[Resources.terminalKeysKey])
      && (Object.isNull(result) || result.isError && result.text.includes(Resources.terminalAwaitingSecretMark));
    const command = isMasked ? CoreResources.maskedSecret : TerminalToolReader.commandOf(tool, args);
    const terminalTitle = TerminalToolReader.nameOf(report);
    const exitCode = report?.[Resources.terminalExitCodeKey];
    const reported = TerminalToolReader.stringOf(report?.[Resources.terminalStatusKey]);
    const isDenied = payload[Resources.deniedField] === true || result?.isDenied === true;
    const output = TerminalToolReader.isWrite(tool) ? result?.isError === true ? TerminalToolReader.writeFailureOf(result.text, isDenied) : String.empty
      : Object.isNull(report) ? result?.text ?? String.empty : TerminalToolReader.stringOf(report[Resources.terminalOutputKey]) ?? String.empty;
    const shown = output.length > Resources.maximumCommandOutputLength ? `${Resources.ellipsis}${output.slice(-Resources.maximumCommandOutputLength)}` : output;
    const code = Number.isInteger(exitCode) ? exitCode as number : null;
    const hasMoved = Object.isBoolean(payload[ProtocolResources.detachedField]);
    const status = Object.isNull(result) ? hasMoved ? Resources.completedItemStatus : Resources.inProgressItemStatus
      : result.isError || reported === Resources.killedTerminalStatus ? Resources.failedItemStatus : Resources.completedItemStatus;
    const isRunning = !Object.isNull(reported) && Resources.runningTerminalStatuses.includes(reported);
    return new TurnDetail(DetailKind.Command, Resources.formatTerminalStep(command, shown, code, isRunning), {
      ...payload, tool, command, terminalId: TerminalToolReader.stringOf(args?.[Resources.terminalIdKey]), terminalTitle, exitCode: code, status,
      [Resources.titleField]: Resources.formatTerminalStepTitle(tool, terminalTitle),
      ...(tool === Resources.terminalRunTool ? new ShellStep(command, TerminalToolReader.dialectOf(report?.[Resources.terminalShellKey]), isRunning ? `${shown}${Resources.lineSeparator}${Resources.terminalStillRunning}` : shown).toJson() : {})
    }, id, parentItemId);
  }

  private static commandOf(tool: string, args: JsonObject | null): string {
    if (tool === Resources.terminalRunTool)
      return TerminalToolReader.stringOf(args?.[Resources.terminalCommandKey]) ?? tool;
    const keys = TerminalToolReader.stringOf(args?.[Resources.terminalKeysKey]);
    return Object.isNull(keys) ? tool : JSON.stringify(keys).slice(1, -1);
  }

  private static nameOf(report: JsonObject | null): string | null {
    if (Object.isNull(report))
      return null;
    for (const key of [Resources.terminalNameKey, Resources.terminalShellNameKey]) {
      const name = TerminalToolReader.stringOf(report[key]);
      if (!Object.isNull(name) && !String.isNullOrWhitespace(name))
        return name;
    }
    return null;
  }

  private static dialectOf(shell: JsonValue | undefined): ShellDialect | null {
    const id = TerminalToolReader.stringOf(shell);
    if (Object.isNull(id))
      return null;
    const base = id.startsWith(Resources.terminalWslShellPrefix) ? Resources.terminalWslShell
      : id.startsWith(Resources.terminalVsShellPrefix) ? id.slice(id.lastIndexOf(Resources.terminalVsShellSeparator) + 1) : id;
    return Resources.terminalShellDialects.get(base) ?? null;
  }

  private static objectOf(value: JsonValue | undefined): JsonObject | null {
    return Object.isObject(value) && !Array.isArray(value) ? value as JsonObject : null;
  }

  private static stringOf(value: JsonValue | undefined): string | null {
    return Object.isString(value) ? value : null;
  }
}
