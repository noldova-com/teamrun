/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonObject, JsonReader, JsonValue } from "@noldova/context.json";
import { ApprovalQuestion, QuestionAnswer } from "@noldova/teamrun.protocol";

import type { IAcpQuestionReader } from "../../interfaces/i-acp-question.reader.js";
import { AcpField } from "../../models/acp-field.js";
import { Resources } from "../../resources.js";

export class AntigravityQuestionReader implements IAcpQuestionReader {
  public readonly methods: readonly string[] = [Resources.acpElicitationCreate];
  public readonly nativeKind: string = Resources.acpElicitationCreate;

  public claims(params: JsonReader): boolean {
    return !Object.isNull(this.read(params));
  }

  public read(params: JsonReader): readonly ApprovalQuestion[] | null {
    const fields = AntigravityQuestionReader.readFields(params);
    return Object.isNull(fields) ? null : fields.map(t => new ApprovalQuestion(t.question.id, String.empty, t.question.header, t.question.options, t.question.multiple,
      AntigravityQuestionReader.hasOther(params, t.question.id), false));
  }

  public reply(params: JsonReader, answers: readonly QuestionAnswer[] | null): JsonObject {
    const fields = AntigravityQuestionReader.readFields(params);
    if (Object.isNull(fields) || Object.isNull(answers) || answers.length === 0)
      return { [Resources.acpActionField]: Resources.acpCancelAction };
    const content: Record<string, JsonValue> = {};
    for (const answer of answers) {
      const field = fields.find(t => t.question.id === answer.questionId);
      if (Object.isUndefined(field))
        continue;
      const value = answer.choices.length === 0 ? undefined : field.toValue(new QuestionAnswer(answer.questionId, answer.choices, null));
      if (!Object.isUndefined(value))
        content[answer.questionId] = value;
      if (!Object.isNull(answer.text) && AntigravityQuestionReader.hasOther(params, answer.questionId))
        content[`${answer.questionId}${Resources.antigravityOtherSuffix}`] = answer.text;
    }
    return { [Resources.acpActionField]: Resources.acpAcceptAction, [Resources.contentField]: content };
  }

  private static readFields(params: JsonReader): readonly AcpField[] | null {
    try {
      if (params.readNonBlankString(Resources.acpModeField) !== Resources.acpFormMode)
        return null;
      const message = params.readNonBlankString(Resources.messageField);
      const properties = params.readObject(Resources.acpRequestedSchemaField).readObject(Resources.acpPropertiesField);
      const names = Object.keys(properties.toJson());
      const choices = names.filter(t => !t.endsWith(Resources.antigravityOtherSuffix));
      if (choices.length === 0 || names.some(t => t.endsWith(Resources.antigravityOtherSuffix)
        && !choices.includes(t.slice(0, -Resources.antigravityOtherSuffix.length))))
        return null;
      const fields = choices.map(t => AcpField.read(t, properties.readObject(t), message));
      return fields.every(t => t.question.options.length > 0) ? fields : null;
    }
    catch {
      return null;
    }
  }

  private static hasOther(params: JsonReader, id: string): boolean {
    try {
      return params.readObject(Resources.acpRequestedSchemaField).readObject(Resources.acpPropertiesField).hasField(`${id}${Resources.antigravityOtherSuffix}`);
    }
    catch {
      return false;
    }
  }
}
