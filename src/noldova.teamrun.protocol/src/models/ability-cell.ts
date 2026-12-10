/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { AbilityAnswer } from "../enums/ability-answer.js";
import { AbilityPlatform } from "../enums/ability-platform.js";
import { AbilitySource } from "../enums/ability-source.js";
import { Resources } from "../resources.js";

export class AbilityCell {
  public static readonly platformNames: Readonly<Record<AbilityPlatform, string>> = {
    [AbilityPlatform.Mac]: Resources.abilityMacName,
    [AbilityPlatform.Linux]: Resources.abilityLinuxName,
    [AbilityPlatform.Windows]: Resources.abilityWindowsName
  };
  private static readonly sources: Readonly<Record<AbilitySource, string>> = {
    [AbilitySource.Acp]: Resources.abilityAcpSource, [AbilitySource.AcpAddition]: Resources.abilityAcpAdditionSource,
    [AbilitySource.Outside]: Resources.abilityOutsideSource
  };
  private static readonly notes: Readonly<Record<AbilitySource, string>> = {
    [AbilitySource.Acp]: Resources.abilityAcpNote, [AbilitySource.AcpAddition]: Resources.abilityAcpAdditionNote, [AbilitySource.Outside]: Resources.abilityOutsideNote
  };

  public readonly answer: AbilityAnswer;
  public readonly source: AbilitySource | null;
  public readonly detail: string | null;
  public readonly platforms: Readonly<Partial<Record<AbilityPlatform, AbilityCell>>>;

  public constructor(answer: AbilityAnswer, source: AbilitySource | null, detail: string | null = null,
    platforms: Readonly<Partial<Record<AbilityPlatform, AbilityCell>>> = {}) {
    if (!Object.values(AbilityAnswer).includes(answer))
      throw new ArgumentException(Resources.invalidAbilityAnswer, Resources.answerField);
    if (!Object.isNull(source) && !Object.values(AbilitySource).includes(source))
      throw new ArgumentException(Resources.invalidAbilitySource, Resources.sourceField);
    if ((answer === AbilityAnswer.Works) === Object.isNull(source))
      throw new ArgumentException(Resources.abilitySourceOnlyWhenWorks, Resources.sourceField);
    if (Object.isNull(detail) ? answer !== AbilityAnswer.Works : detail.trim().length === 0)
      throw new ArgumentException(Resources.abilityDetailRequired, Resources.detailField);
    for (const [platform, cell] of Object.entries(platforms)) {
      if (!Object.values<string>(AbilityPlatform).includes(platform))
        throw new ArgumentException(Resources.invalidAbilityPlatform, Resources.platformsField);
      if (!(cell instanceof AbilityCell) || Object.keys(cell.platforms).length > 0)
        throw new ArgumentException(Resources.abilityPlatformNested, Resources.platformsField);
    }

    this.answer = answer;
    this.source = source;
    this.detail = detail;
    this.platforms = Object.freeze({ ...platforms });
  }

  public static works(source: AbilitySource, detail: string | null = null): AbilityCell {
    return new AbilityCell(AbilityAnswer.Works, source, detail);
  }

  public static cannot(reason: string): AbilityCell {
    return new AbilityCell(AbilityAnswer.Cannot, null, reason);
  }

  public static notBuilt(reason: string): AbilityCell {
    return new AbilityCell(AbilityAnswer.NotBuilt, null, reason);
  }

  public static notChecked(reason: string): AbilityCell {
    return new AbilityCell(AbilityAnswer.NotChecked, null, reason);
  }

  public except(platforms: Readonly<Partial<Record<AbilityPlatform, AbilityCell>>>): AbilityCell {
    return new AbilityCell(this.answer, this.source, this.detail, platforms);
  }

  public on(platform: AbilityPlatform | null): AbilityCell {
    return Object.isNull(platform) ? this : this.platforms[platform] ?? this;
  }

  public get answerLabel(): string {
    return this.answer === AbilityAnswer.Works ? Resources.abilityWorksLabel : this.answer === AbilityAnswer.Cannot ? Resources.abilityCannotLabel
      : this.answer === AbilityAnswer.NotBuilt ? Resources.abilityNotBuiltLabel : Resources.abilityNotCheckedLabel;
  }

  public get sourceNote(): string | null {
    return Object.isNull(this.source) ? null : AbilityCell.notes[this.source];
  }

  public get reasonAlone(): string | null {
    if (Object.isNull(this.detail) || !this.detail.startsWith(Resources.abilityNotBuiltLead))
      return this.detail;
    const rest = this.detail.slice(Resources.abilityNotBuiltLead.length).trimStart();
    const reason = (Resources.abilityLeadJoins.includes(rest.charAt(0)) ? rest.slice(1) : rest).trim();
    return reason.length === 0 ? null : reason;
  }

  public get label(): string {
    return Object.isNull(this.source) ? this.answerLabel : Resources.formatAbilityWorks(AbilityCell.sources[this.source]);
  }

  public get labelEverywhere(): string {
    return [this.label, ...Object.values(AbilityPlatform).flatMap(t => {
      const cell = this.platforms[t];
      return Object.isUndefined(cell) ? [] : [Resources.formatAbilityOnPlatform(AbilityCell.platformNames[t], cell.label)];
    })].join(Resources.abilityPlatformSeparator);
  }

  public reasonFor(displayName: string): string | null {
    const reason = this.reasonAlone;
    if (Object.isNull(reason))
      return null;
    if (reason.startsWith(Resources.abilityItsSubject))
      return `${Resources.formatAbilityOwner(displayName)}${reason.slice(Resources.abilityItsSubject.length)}`;
    return reason.startsWith(Resources.abilityItSubject) ? `${Resources.formatAbilitySubject(displayName)}${reason.slice(Resources.abilityItSubject.length)}` : reason;
  }

  public reasonAgainst(): string | null {
    return this.answer === AbilityAnswer.Cannot || this.answer === AbilityAnswer.NotBuilt ? this.detail : null;
  }

  public static fromJson(value: unknown, path?: string): AbilityCell {
    return AbilityCell.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): AbilityCell {
    const platforms = reader.hasField(Resources.platformsField) ? reader.readObject(Resources.platformsField) : null;
    const source = reader.hasField(Resources.sourceField) && !Object.isNull(reader.readNullableString(Resources.sourceField))
      ? reader.readOneOf(Resources.sourceField, Object.values(AbilitySource)) : null;
    return new AbilityCell(reader.readOneOf(Resources.answerField, Object.values(AbilityAnswer)), source, reader.readNullableString(Resources.detailField),
      Object.isNull(platforms) ? {} : Object.fromEntries(Object.keys(platforms.toJson()).map(t => {
        const cell = platforms.readObject(t);
        return [t, AbilityCell.fromReader(cell)];
      })));
  }

  public toJson(): JsonObject {
    return {
      [Resources.answerField]: this.answer,
      [Resources.sourceField]: this.source,
      [Resources.detailField]: this.detail,
      ...Object.keys(this.platforms).length === 0 ? {} : {
        [Resources.platformsField]: Object.fromEntries(Object.values(AbilityPlatform).flatMap(t => {
          const cell = this.platforms[t];
          return Object.isUndefined(cell) ? [] : [[t, cell.toJson()]];
        }))
      }
    };
  }
}
