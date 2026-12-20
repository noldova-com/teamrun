/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonReader } from "@noldova/context.json";
import { LocalResources } from "./local-resources.js";

export class LocalThinking {
  public static readonly unnamed: LocalThinking = new LocalThinking(LocalResources.thinkingLevels, null, false, false);

  public readonly levels: readonly string[];
  public readonly recommended: string | null;
  private readonly isNamed: boolean;
  private readonly offIsEffort: boolean;

  private constructor(levels: readonly string[], recommended: string | null, isNamed: boolean, offIsEffort: boolean) {
    this.levels = levels;
    this.recommended = recommended;
    this.isNamed = isNamed;
    this.offIsEffort = offIsEffort;
  }

  public get initial(): string | null {
    return this.levels.every(t => LocalResources.thinkingLevels.includes(t)) && this.levels.includes(LocalResources.thinkingOff)
      ? LocalResources.thinkingOff : null;
  }

  public get names(): Readonly<Record<string, string>> {
    return LocalThinking.namesOf(this.levels);
  }

  public get efforts(): readonly string[] {
    const own = this.levels.filter(t => !LocalResources.switchLevels.includes(t));
    return own.length > 0 && this.offIsEffort && this.levels.includes(LocalResources.thinkingOff) ? [LocalResources.noneEffort, ...own] : own;
  }

  public get recommendedEffort(): string | null {
    return this.recommended === LocalResources.thinkingOff ? LocalResources.noneEffort : this.recommended;
  }

  public static namesOf(levels: readonly string[]): Readonly<Record<string, string>> {
    return Object.fromEntries(Object.entries(LocalResources.thinkingNames).filter(([level]) => levels.includes(level)));
  }

  public static ofLlamaServer(levels: readonly string[], turnsOff: boolean): LocalThinking {
    const offIsEffort = levels.includes(LocalResources.noneEffort);
    return LocalThinking.named(levels, offIsEffort || turnsOff, false, null, offIsEffort);
  }

  public static ofOllama(shown: JsonReader): LocalThinking {
    const thinking = LocalThinking.objectOf(shown, LocalResources.ollamaThinkingField);
    const values = Object.isNull(thinking) ? null : LocalThinking.listOf(thinking, LocalResources.ollamaValuesField);
    if (Object.isNull(thinking) || Object.isNull(values) || values.length === 0)
      return LocalThinking.unnamed;
    const told = thinking.hasField(LocalResources.ollamaDefaultField) ? thinking.readValue(LocalResources.ollamaDefaultField) : null;
    return LocalThinking.named(values.filter(t => Object.isString(t)), values.includes(false), values.includes(true),
      told === false ? LocalResources.thinkingOff : Object.isString(told) ? told : null, true);
  }

  public static ofStudio(model: JsonReader): LocalThinking {
    const capabilities = LocalThinking.objectOf(model, LocalResources.ollamaCapabilitiesField);
    const reasoning = Object.isNull(capabilities) ? null : LocalThinking.objectOf(capabilities, LocalResources.reasoningField);
    const options = Object.isNull(reasoning) ? null : LocalThinking.listOf(reasoning, LocalResources.studioOptionsField);
    if (Object.isNull(reasoning) || Object.isNull(options) || options.length === 0)
      return LocalThinking.unnamed;
    const told = reasoning.hasField(LocalResources.ollamaDefaultField) ? reasoning.readValue(LocalResources.ollamaDefaultField) : null;
    return LocalThinking.named(options.filter(t => Object.isString(t)), options.includes(LocalResources.thinkingOff), options.includes(LocalResources.thinkingOn),
      Object.isString(told) ? told : null, true);
  }

  public static objectOf(reader: JsonReader, field: string): JsonReader | null {
    if (!reader.hasField(field))
      return null;
    const value = reader.readValue(field);
    return typeof value !== "object" || Object.isNull(value) || Array.isArray(value) ? null : reader.readObject(field);
  }

  public static listOf(reader: JsonReader, field: string): readonly unknown[] | null {
    const value = reader.hasField(field) ? reader.readValue(field) : null;
    return Array.isArray(value) ? value : null;
  }

  public settle(wanted: string | null): string | null {
    const level = wanted ?? this.initial;
    if (Object.isNull(level) || this.levels.includes(level))
      return level;
    if (level === LocalResources.thinkingOff)
      return LocalResources.effortOrder.find(t => this.levels.includes(t)) ?? null;
    return this.levels.includes(LocalResources.thinkingOn) ? LocalResources.thinkingOn : null;
  }

  public requestOf(model: string, level: string | null): JsonObject {
    if (Object.isNull(level))
      return {};
    const isOn = level !== LocalResources.thinkingOff;
    if (!this.isNamed && LocalResources.effortModels.test(model))
      return { [LocalResources.reasoningEffortField]: isOn ? LocalResources.mediumEffort : LocalResources.lowEffort };
    if (!this.isNamed || !isOn && !this.offIsEffort)
      return { [LocalResources.templateArgumentsField]: { [LocalResources.enableThinkingField]: isOn } };
    return { [LocalResources.reasoningEffortField]: !isOn ? LocalResources.noneEffort : level === LocalResources.thinkingOn ? LocalResources.mediumEffort : level };
  }

  private static named(listed: readonly string[], turnsOff: boolean, turnsOn: boolean, told: string | null, offIsEffort: boolean): LocalThinking {
    const own = [...new Set(listed)].filter(t => t.trim().length > 0 && !LocalResources.switchLevels.includes(t));
    const levels = [...turnsOff ? [LocalResources.thinkingOff] : [], ...own, ...turnsOn && own.length === 0 ? [LocalResources.thinkingOn] : []];
    if (levels.length === 0)
      return LocalThinking.unnamed;
    return new LocalThinking(levels, own.length > 0 && !Object.isNull(told) && levels.includes(told) ? told : null, true, offIsEffort);
  }
}
