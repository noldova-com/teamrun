/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { homedir } from "node:os";
import { join, resolve } from "node:path";

import "@noldova/context.core";
import type { JsonObject, JsonValue } from "@noldova/context.json";
import { type Message, type MessageDetail, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { PushStep } from "../../models/push-step.js";
import { ReplyPushes } from "../../models/reply-pushes.js";
import { ShownPush } from "../../models/shown-push.js";
import { Resources } from "../../resources.js";
import { CommandScan } from "./command-scan.js";

export class PushStepReader {
  public static pushesOf(reply: Message, chatFolder: string): ReplyPushes {
    const results = new Map<string, MessageDetail>();
    for (const detail of reply.details) {
      const id = PushStepReader.resultIdOf(detail);
      if (!Object.isNull(id))
        results.set(id, detail);
    }
    const steps: PushStep[] = [];
    const folders = new Set<string>();
    for (const detail of reply.details) {
      const payload = PushStepReader.payloadOf(detail);
      const command = PushStepReader.commandOf(payload);
      if (!Object.isNull(command))
        for (const folder of PushStepReader.foldersOf(command, resolve(chatFolder, PushStepReader.textOf(payload, Resources.cwdField) ?? String.empty)))
          folders.add(folder);
      const step = PushStepReader.stepOf(detail, results, reply.endedAt);
      if (!Object.isNull(step))
        steps.push(step);
    }
    return new ReplyPushes(steps, [...folders]);
  }

  public static resultIdOf(detail: MessageDetail): string | null {
    const payload = PushStepReader.payloadOf(detail);
    return Object.isNull(PushStepReader.commandOf(payload)) && Object.isUndefined(payload[ProtocolResources.servedToolField])
      && Object.isBoolean(payload[ProtocolResources.isErrorField]) ? PushStepReader.textOf(payload, ProtocolResources.toolUseIdField) : null;
  }

  public static startedIdOf(detail: MessageDetail): string | null {
    const payload = PushStepReader.payloadOf(detail);
    return PushStepReader.mayPush(payload) ? PushStepReader.textOf(payload, ProtocolResources.toolUseIdField) : null;
  }

  public static showsPush(detail: MessageDetail): boolean {
    const payload = PushStepReader.payloadOf(detail);
    return PushStepReader.mayPush(payload) || PushStepReader.shownIn(PushStepReader.outputOf(detail, payload)).length > 0;
  }

  public static branchesIn(command: string): readonly string[] {
    return PushStepReader.refsOf(command).filter(t => !Object.isNull(t));
  }

  public static unnamedIn(command: string): number {
    return PushStepReader.refsOf(command).filter(t => Object.isNull(t)).length;
  }

  public static shownIn(output: string): readonly ShownPush[] {
    const shown: ShownPush[] = [];
    let isFetch = false;
    for (const line of output.split(Resources.lineSeparator)) {
      if (Resources.fetchSourcePattern.test(line))
        isFetch = true;
      else if (Resources.pushTargetPattern.test(line))
        isFetch = false;
      const push = isFetch ? null : PushStepReader.shownAt(line);
      if (!Object.isNull(push))
        shown.push(push);
    }
    return shown;
  }

  private static shownAt(line: string): ShownPush | null {
    const words = line.trim().split(Resources.blanksPattern);
    const [first = String.empty, second, ...others] = Resources.pushMarks.includes(words[0] as string) ? words.slice(1) : words;
    const isNew = first === Resources.newBranchWords[0] && second === Resources.newBranchWords[1];
    const commit = Resources.commitRangePattern.exec(first)?.[1] ?? null;
    const [arrow, branch] = isNew ? others.slice(1) : others;
    return (isNew || !Object.isNull(commit)) && arrow === Resources.pushArrow && !Object.isUndefined(branch) ? new ShownPush(branch, commit) : null;
  }

  private static stepOf(detail: MessageDetail, results: ReadonlyMap<string, MessageDetail>, replyEnd: string | null): PushStep | null {
    const payload = PushStepReader.payloadOf(detail);
    if (!Object.isNull(PushStepReader.resultIdOf(detail)))
      return null;
    const command = PushStepReader.commandOf(payload);
    const isTool = PushStepReader.usesTool(payload, Resources.pushToolPattern);
    if (Object.isNull(command) && !isTool)
      return null;
    const id = PushStepReader.textOf(payload, ProtocolResources.toolUseIdField);
    const result = Object.isNull(id) ? undefined : results.get(id);
    const output = [PushStepReader.outputOf(detail, payload), result?.text ?? String.empty].join(Resources.lineSeparator);
    const shown = PushStepReader.shownIn(output);
    const isProven = PushStepReader.hasEndedWell(payload, result) && !Resources.notPushedPattern.test(output);
    const branches = isProven && !Object.isNull(command) ? PushStepReader.branchesIn(command) : [];
    const unnamed = isProven ? PushStepReader.unnamedOf(command, output) : 0;
    if (branches.length === 0 && unnamed === 0 && shown.length === 0)
      return null;
    const end = (PushStepReader.goesOn(payload) ? null : detail.endedAt ?? result?.createdAt) ?? replyEnd;
    return Object.isNull(end) ? null : new PushStep(Date.parse(detail.createdAt), Date.parse(end), branches, unnamed, shown);
  }

  private static unnamedOf(command: string | null, output: string): number {
    if (Object.isNull(command))
      return 1;
    return Resources.noOutputPattern.test(output.trim()) ? PushStepReader.unnamedIn(command) : 0;
  }

  private static hasEndedWell(payload: JsonObject, result: MessageDetail | undefined): boolean {
    const code = payload[Resources.exitCodeField];
    const status = PushStepReader.textOf(payload, ProtocolResources.statusField);
    const errors = [payload, ...Object.isUndefined(result) ? [] : [PushStepReader.payloadOf(result)]].map(t => t[ProtocolResources.isErrorField]);
    const signs = [...Object.isNumber(code) ? [code === 0] : [], ...Object.isNull(status) ? [] : [status === Resources.completedStatus],
      ...errors.filter(t => Object.isBoolean(t)).map(t => !t)];
    return !PushStepReader.goesOn(payload) && signs.length > 0 && signs.every(t => t);
  }

  private static goesOn(payload: JsonObject): boolean {
    const input = payload[ProtocolResources.inputField];
    return PushStepReader.isJsonObject(input) && input[Resources.runInBackgroundField] === true
      || payload[ProtocolResources.toolField] === Resources.terminalRunTool && Object.isNull(payload[Resources.exitCodeField] ?? null);
  }

  private static refsOf(command: string): readonly (string | null)[] {
    return new CommandScan(command).pushes.flatMap(t => PushStepReader.targetsOf(t));
  }

  private static targetsOf(given: readonly string[]): readonly (string | null)[] {
    const words: string[] = [];
    let isValue = false;
    for (const word of given) {
      if (!isValue && !word.startsWith(Resources.optionMark))
        words.push(word);
      isValue = !isValue && Resources.pushValueOptions.includes(word);
    }
    const targets = words.slice(1).map(t => PushStepReader.targetOf(t));
    return targets.length === 0 ? [null] : targets;
  }

  private static targetOf(reference: string): string | null {
    const target = (reference.split(Resources.referenceSeparator).at(-1) as string).replace(Resources.pushedRefPrefixPattern, String.empty);
    return target.length === 0 || target === Resources.gitHeadFileName || Resources.unknownBranchPattern.test(target) ? null : target;
  }

  private static foldersOf(command: string, folder: string): readonly string[] {
    return [folder, ...new CommandScan(command).folders.filter(t => !Resources.unknownBranchPattern.test(t))
      .map(t => t === Resources.homeFolder || Resources.homeTargetPattern.test(t) ? join(homedir(), t.slice(1)) : resolve(folder, t))];
  }

  private static mayPush(payload: JsonObject): boolean {
    const command = PushStepReader.commandOf(payload);
    return PushStepReader.usesTool(payload, Resources.pushToolPattern) || !Object.isNull(command) && PushStepReader.refsOf(command).length > 0;
  }

  private static usesTool(payload: JsonObject, tools: RegExp): boolean {
    const tool = PushStepReader.textOf(payload, ProtocolResources.servedToolField) ?? PushStepReader.textOf(payload, ProtocolResources.toolField);
    return !Object.isNull(tool) && tools.test(tool);
  }

  private static commandOf(payload: JsonObject): string | null {
    const input = payload[ProtocolResources.inputField];
    return PushStepReader.textOf(payload, ProtocolResources.shellCommandField) ?? PushStepReader.textOf(payload, ProtocolResources.commandField)
      ?? (PushStepReader.isJsonObject(input) ? PushStepReader.textOf(input, ProtocolResources.commandField) : null);
  }

  private static outputOf(detail: MessageDetail, payload: JsonObject): string {
    return PushStepReader.textOf(payload, ProtocolResources.shellOutputField) ?? PushStepReader.textOf(payload, ProtocolResources.outputField)
      ?? (Object.isNull(PushStepReader.resultIdOf(detail)) ? String.empty : detail.text);
  }

  private static textOf(payload: JsonObject, field: string): string | null {
    const value = payload[field];
    return Object.isString(value) && value.length > 0 ? value : null;
  }

  private static payloadOf(detail: MessageDetail): JsonObject {
    return PushStepReader.isJsonObject(detail.payload) ? detail.payload : {};
  }

  private static isJsonObject(value: JsonValue | undefined): value is JsonObject {
    return Object.isObject(value) && !Array.isArray(value);
  }
}
