/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { Resources } from "../resources.js";
import { ReplyUsage } from "./reply-usage.js";
import { Harness } from "../enums/harness.js";
import type { AccountOrder } from "./account-order.js";
import { ChatMemberSettings } from "./chat-member-settings.js";
import { ProviderContextWindows } from "./provider-context-windows.js";
import { SustainList } from "./sustain-list.js";
import { TeammateFallback } from "./teammate-fallback.js";
import { TeammateName } from "../services/teammate-name.js";
import { UsageHandOffs } from "../services/usage-hand-offs.js";

export class Teammate {
  public readonly id: string;
  public readonly name: string;
  public readonly role: string | null;
  public readonly providerId: string;
  public readonly harness: Harness;
  public readonly model: string | null;
  public readonly effort: string | null;
  public readonly speed: string | null;
  public readonly mode: string | null;
  public readonly contextWindow: number | null;
  public readonly usageHandOffs: readonly string[];
  public readonly sustain: boolean;
  public readonly fallbacks: readonly TeammateFallback[];
  public readonly resetsSoonestFirst: boolean;
  public readonly ownEntry: TeammateFallback | null;
  public readonly temporary: boolean;
  public readonly worksOn: TeammateFallback | null;
  public readonly askUsage: ReplyUsage | null;
  public readonly worksOnChosen: boolean;
  public readonly ownList: SustainList | null;
  public readonly passedOver: readonly string[];
  public readonly createdAt: string;
  public readonly updatedAt: string;

  public constructor(
    id: string,
    name: string,
    role: string | null,
    providerId: string,
    harness: Harness,
    model: string | null,
    effort: string | null,
    createdAt: string,
    updatedAt: string,
    speed: string | null = null,
    mode: string | null = null,
    contextWindow: number | null = null,
    usageHandOffs: readonly string[] = [],
    sustain: boolean = false,
    fallbacks: readonly TeammateFallback[] = [],
    resetsSoonestFirst: boolean = true,
    ownEntry: TeammateFallback | null = null,
    temporary: boolean = false,
    worksOn: TeammateFallback | null = null,
    worksOnChosen: boolean = false,
    askUsage: ReplyUsage | null = null,
    ownList: SustainList | null = null,
    passedOver: readonly string[] = []) {
    ArgumentException.throwIfNullOrWhitespace(id, Resources.idField);
    TeammateName.validate(name);
    if (!Object.isNull(role))
      ArgumentException.throwIfNullOrWhitespace(role, Resources.roleField);
    ArgumentException.throwIfNullOrWhitespace(providerId, Resources.providerIdField);
    if (!Object.values(Harness).includes(harness))
      throw new ArgumentException(Resources.invalidHarness, Resources.harnessField);
    if (!Object.isNull(model))
      ArgumentException.throwIfNullOrWhitespace(model, Resources.modelField);
    if (!Object.isNull(effort))
      ArgumentException.throwIfNullOrWhitespace(effort, Resources.effortField);
    if (!Object.isNull(speed))
      ArgumentException.throwIfNullOrWhitespace(speed, Resources.speedField);
    if (!Object.isNull(mode))
      ArgumentException.throwIfNullOrWhitespace(mode, Resources.modeField);
    if (!Object.isNull(contextWindow) && !ProviderContextWindows.isSize(contextWindow))
      throw new ArgumentException(Resources.chosenContextWindowInvalid, Resources.contextWindowField);
    ArgumentException.throwIfNullOrWhitespace(createdAt, Resources.createdAtField);
    ArgumentException.throwIfNullOrWhitespace(updatedAt, Resources.updatedAtField);
    if (usageHandOffs.includes(id))
      throw new ArgumentException(Resources.usageHandOffToSelf, Resources.usageHandOffsField);

    this.id = id;
    this.name = name;
    this.role = role;
    this.providerId = providerId;
    this.harness = harness;
    this.model = model;
    this.effort = effort;
    this.speed = speed;
    this.mode = mode;
    this.contextWindow = contextWindow;
    this.usageHandOffs = UsageHandOffs.validate(usageHandOffs);
    this.sustain = sustain;
    this.fallbacks = [...fallbacks];
    this.resetsSoonestFirst = resetsSoonestFirst;
    this.ownEntry = ownEntry;
    this.temporary = temporary;
    this.worksOn = worksOn;
    this.askUsage = askUsage;
    this.ownList = ownList;
    this.passedOver = [...passedOver];
    this.worksOnChosen = worksOnChosen && !Object.isNull(worksOn);
    this.createdAt = createdAt;
    this.updatedAt = updatedAt;
  }

  public get takeOvers(): readonly TeammateFallback[] {
    return Object.isNull(this.ownEntry) || this.fallbacks.length === 0 ? this.fallbacks : [this.ownEntry, ...this.fallbacks];
  }

  public avatar(colors: ReadonlyMap<string, number>): JsonObject {
    return { initials: TeammateName.initials(this.name), color: colors.get(this.id) ?? null };
  }

  public static colorsByCreation(teammates: readonly Teammate[]): ReadonlyMap<string, number> {
    const ordered = teammates.toSorted((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
    return new Map(ordered.map((t, index) => [t.id, index % (Resources.teammateColorCount - Resources.defaultTeammateColor) + Resources.defaultTeammateColor + 1]));
  }

  public static fromJson(value: unknown, path?: string): Teammate {
    const reader = JsonReader.fromValue(value, path);
    return new Teammate(
      reader.readNonBlankString(Resources.idField),
      TeammateName.read(reader),
      reader.readNullableString(Resources.roleField),
      reader.readNonBlankString(Resources.providerIdField),
      reader.readOneOf(Resources.harnessField, Object.values(Harness)),
      reader.readNullableString(Resources.modelField),
      reader.readNullableString(Resources.effortField),
      reader.readNonBlankString(Resources.createdAtField),
      reader.readNonBlankString(Resources.updatedAtField),
      reader.hasField(Resources.speedField) ? reader.readNullableString(Resources.speedField) : null,
      reader.hasField(Resources.modeField) ? reader.readNullableString(Resources.modeField) : null,
      reader.hasField(Resources.contextWindowField) ? reader.readNullableInteger(Resources.contextWindowField) : null,
      reader.hasField(Resources.usageHandOffsField) ? reader.readStringArray(Resources.usageHandOffsField) : [],
      reader.hasField(Resources.sustainField) && reader.readBoolean(Resources.sustainField),
      reader.hasField(Resources.fallbacksField) ? TeammateFallback.readList(reader) : [],
      !reader.hasField(Resources.resetsSoonestFirstField) || reader.readBoolean(Resources.resetsSoonestFirstField),
      null,
      reader.hasField(Resources.temporaryField) && reader.readBoolean(Resources.temporaryField),
      Teammate.readWorksOn(reader),
      reader.hasField(Resources.worksOnChosenField) && reader.readBoolean(Resources.worksOnChosenField),
      reader.hasField(Resources.askUsageField) ? ReplyUsage.fromReader(reader.readObject(Resources.askUsageField)) : null);
  }

  private static readWorksOn(reader: JsonReader): TeammateFallback | null {
    const entry = reader.hasField(Resources.worksOnField) ? reader.readNullableObject(Resources.worksOnField) : null;
    return Object.isNull(entry) ? null : TeammateFallback.fromReader(entry);
  }

  public withWorksOn(entry: TeammateFallback | null, isChosen: boolean = false): Teammate {
    return new Teammate(this.id, this.name, this.role, this.providerId, this.harness, this.model, this.effort, this.createdAt, this.updatedAt, this.speed,
      this.mode, this.contextWindow, this.usageHandOffs, this.sustain, this.fallbacks, this.resetsSoonestFirst, this.ownEntry, this.temporary, entry,
      isChosen, this.askUsage);
  }

  public static sustainJson(sustain: boolean, fallbacks: readonly TeammateFallback[], resetsSoonestFirst: boolean): JsonObject {
    return {
      ...sustain ? { [Resources.sustainField]: true } : {},
      ...fallbacks.length === 0 ? {} : { [Resources.fallbacksField]: fallbacks.map(t => t.toJson()) },
      ...resetsSoonestFirst ? {} : { [Resources.resetsSoonestFirstField]: false }
    };
  }

  public inChat(chosen: ChatMemberSettings | null): Teammate {
    const providerId = chosen?.providerId ?? this.providerId;
    if (Object.isNull(chosen) || providerId === this.providerId)
      return this;
    return new Teammate(this.id, this.name, this.role, providerId, this.harness, chosen.model, chosen.effort, this.createdAt, this.updatedAt,
      chosen.speed, null, null, this.usageHandOffs, this.sustain, this.fallbacks, this.resetsSoonestFirst,
      new TeammateFallback(this.providerId, this.model, this.effort), this.temporary, null, false, this.askUsage);
  }

  public inOrder(order: AccountOrder | null, unread: readonly string[] = [], lacking: readonly string[] = []): Teammate {
    if (Object.isNull(order) || !order.isFollowedBy(this))
      return this;
    const others = order.after(this.providerId).map(t => new TeammateFallback(t, this.model, this.effort));
    const listed = this.sustain ? this.fallbacks.filter(t => !order.accounts.includes(t.providerId) || t.model !== this.model) : [];
    const listedOn = this.worksOnChosen ? null : listed.find(t => this.isWorkingOn(t)) ?? null;
    const passedOver = order.passedOverBy(this, unread, lacking);
    const worksOn = Object.isNull(listedOn) ? order.accountFor(this.worksOn, passedOver) : order.inUse;
    const inUse = Object.isNull(worksOn) ? null : new TeammateFallback(worksOn, this.model, this.effort);
    return new Teammate(this.id, this.name, this.role, this.providerId, this.harness, this.model, this.effort, this.createdAt, this.updatedAt, this.speed,
      this.mode, this.contextWindow, this.usageHandOffs, true, [...others, ...listed], order.resetsSoonestFirst, null, this.temporary,
      this.worksOnChosen ? this.worksOn : inUse, this.worksOnChosen, this.askUsage, new SustainList(listed, this.resetsSoonestFirst, listedOn),
      passedOver);
  }

  public ownListEntry(entry: TeammateFallback | null): TeammateFallback | null {
    return Object.isNull(entry) ? null : this.ownList?.entries.find(t => t.equals(entry)) ?? null;
  }

  public passesOver(entry: TeammateFallback): boolean {
    return this.passedOver.includes(entry.providerId) && Object.isNull(this.ownListEntry(entry));
  }

  public restingEntries(own: TeammateFallback): readonly TeammateFallback[] {
    return [...this.takeOvers.filter(t => this.isWorkingOn(t)), own, ...this.takeOvers].filter(t => !this.passesOver(t));
  }

  public isOnAnotherProvider(chosen: ChatMemberSettings | null): boolean {
    return this.inChat(chosen) !== this;
  }

  public isWorkingOn(entry: TeammateFallback | null): boolean {
    return Object.isNull(this.worksOn) || Object.isNull(entry) ? this.worksOn === entry : this.worksOn.equals(entry);
  }

  public settingsWith(chosen: ChatMemberSettings | null): ChatMemberSettings {
    if (!Object.isNull(chosen) && this.isOnAnotherProvider(chosen))
      return chosen;
    const own = new ChatMemberSettings(this.model, this.effort, this.speed);
    return chosen?.filledFrom(own) ?? own;
  }

  public toJson(): JsonObject {
    return {
      [Resources.idField]: this.id,
      [Resources.nameField]: this.name,
      [Resources.roleField]: this.role,
      [Resources.providerIdField]: this.providerId,
      [Resources.harnessField]: this.harness,
      [Resources.modelField]: this.model,
      [Resources.effortField]: this.effort,
      [Resources.speedField]: this.speed,
      [Resources.modeField]: this.mode,
      [Resources.createdAtField]: this.createdAt,
      [Resources.updatedAtField]: this.updatedAt,
      ...Object.isNull(this.contextWindow) ? {} : { [Resources.contextWindowField]: this.contextWindow },
      ...this.usageHandOffs.length === 0 ? {} : { [Resources.usageHandOffsField]: [...this.usageHandOffs] },
      ...Teammate.sustainJson(this.sustain, this.fallbacks, this.resetsSoonestFirst),
      ...this.temporary ? { [Resources.temporaryField]: true } : {},
      ...Object.isNull(this.worksOn) ? {} : { [Resources.worksOnField]: this.worksOn.toJson() },
      ...Object.isNull(this.askUsage) ? {} : { [Resources.askUsageField]: this.askUsage.toJson() },
      ...this.worksOnChosen ? { [Resources.worksOnChosenField]: true } : {}
    };
  }
}
