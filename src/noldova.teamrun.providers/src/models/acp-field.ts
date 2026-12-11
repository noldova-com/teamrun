/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonReader, JsonValue } from "@noldova/context.json";
import { ApprovalQuestion, type QuestionAnswer, QuestionOption } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";

export class AcpField {
  public readonly type: string;
  public readonly values: readonly string[];
  public readonly question: ApprovalQuestion;
  public readonly other: string | null;

  public constructor(type: string, values: readonly string[], question: ApprovalQuestion, other: string | null) {
    this.type = type;
    this.values = [...values];
    this.question = question;
    this.other = other;
  }

  public static read(name: string, field: JsonReader, message: string): AcpField {
    const type = field.readNonBlankString(Resources.typeField);
    const choices = AcpField.readChoices(type === Resources.acpArrayType ? field.readObject(Resources.acpItemsField) : field);
    const options = type === Resources.acpBooleanType ? [Resources.yesLabel, Resources.noLabel].map(t => new QuestionOption(t, String.empty)) : choices.map(t => t[1]);

    return new AcpField(type, choices.map(t => t[0]), new ApprovalQuestion(name, field.readOptionalString(Resources.titleField) ?? name,
      field.readOptionalString(Resources.descriptionField) ?? message, options, type === Resources.acpArrayType, options.length === 0, false), null);
  }

  public static fold(fields: readonly AcpField[]): readonly AcpField[] {
    const others = fields.filter(t => t.answersInOwnWords(fields));

    return fields.filter(t => !others.includes(t)).map(t => others.some(u => u.question.id === `${t.question.id}${Resources.acpOtherSuffix}`)
      ? t.withOther(`${t.question.id}${Resources.acpOtherSuffix}`) : t);
  }

  public contentOf(answer: QuestionAnswer): JsonObject | undefined {
    if (Object.isNull(this.other)) {
      const value = this.toValue(answer);
      return Object.isUndefined(value) ? undefined : { [this.question.id]: value };
    }
    const picked = this.picked(answer);
    const content: JsonObject = picked.length === 0 ? {} : { [this.question.id]: this.type === Resources.acpArrayType ? picked : String(picked[0]) };

    return String.isNullOrWhitespace(answer.text) ? content : { ...content, [this.other]: answer.text };
  }

  public toValue(answer: QuestionAnswer): JsonValue | undefined {
    const picked = this.picked(answer);
    if (this.type === Resources.acpBooleanType)
      return answer.choices[0] === Resources.yesLabel;
    if (this.type === Resources.acpArrayType)
      return picked;
    if (this.type !== Resources.acpNumberType && this.type !== Resources.acpIntegerType)
      return picked[0] ?? answer.text;
    const number = Number(answer.text);

    return Number.isFinite(number) && (this.type === Resources.acpNumberType || Number.isInteger(number)) ? number : undefined;
  }

  private picked(answer: QuestionAnswer): string[] {
    return answer.choices.map(t => this.values[this.question.options.findIndex(u => u.label === t)] ?? t);
  }

  private answersInOwnWords(fields: readonly AcpField[]): boolean {
    return this.type === Resources.acpStringType && this.values.length === 0
      && fields.some(t => t.values.length > 0 && `${t.question.id}${Resources.acpOtherSuffix}` === this.question.id);
  }

  private withOther(other: string): AcpField {
    const text = this.question.header === this.question.id ? this.question.text : this.question.header;

    return new AcpField(this.type, this.values, new ApprovalQuestion(this.question.id, String.empty, text, this.question.options, this.question.multiple,
      true, false), other);
  }

  private static readChoices(field: JsonReader): readonly (readonly [string, QuestionOption])[] {
    if (field.hasField(Resources.acpEnumField))
      return field.readStringArray(Resources.acpEnumField).map(t => [t, new QuestionOption(t, String.empty)]);
    const key = [Resources.acpOneOfField, Resources.acpAnyOfField].find(t => field.hasField(t));
    if (Object.isUndefined(key))
      return [];

    return field.readObjectArray(key).map(t => [t.readString(Resources.acpConstField), new QuestionOption(t.readOptionalString(Resources.titleField)
      ?? t.readString(Resources.acpConstField), t.readOptionalString(Resources.descriptionField) ?? String.empty)]);
  }
}
