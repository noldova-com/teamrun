/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader, type JsonObject, type JsonValue } from "@noldova/context.json";
import { CliCommandException, UsageException } from "@noldova/desktop.cli";

import { Resources } from "../resources.js";

export class AnswerSchema {
  public readonly value: JsonObject;

  private constructor(value: JsonObject) {
    this.value = value;
  }

  public static read(text: string | null): AnswerSchema | null {
    if (Object.isNull(text))
      return null;
    if (Buffer.byteLength(text) <= Resources.schemaBytes) {
      try {
        const value = JsonReader.parse(text).toJson();
        if (AnswerSchema.supports(value, 1))
          return new AnswerSchema(value);
      }
      catch {
        throw new UsageException(Resources.invalidSchema);
      }
    }
    throw new UsageException(Resources.invalidSchema);
  }

  public check(answer: string): void {
    try {
      if (AnswerSchema.matches(this.value, JsonReader.parseValue(answer)))
        return;
    }
    catch {
      throw new CliCommandException(Resources.invalidAnswerCode, Resources.invalidAnswer);
    }
    throw new CliCommandException(Resources.invalidAnswerCode, Resources.invalidAnswer);
  }

  private static object(value: JsonValue | undefined): value is JsonObject {
    return typeof value === "object" && !Object.isNull(value) && !Array.isArray(value);
  }

  private static supports(value: JsonValue, depth: number): boolean {
    if (depth > Resources.schemaDepth || !AnswerSchema.object(value) || Object.keys(value).some(t => !Resources.schemaKeywords.includes(t)))
      return false;
    const { type, description, enum: choices, items, properties, required, additionalProperties } = value;
    return (Object.isUndefined(type) || Object.isString(type) && Resources.schemaTypes.includes(type))
      && (Object.isUndefined(description) || Object.isString(description))
      && (Object.isUndefined(choices) || Array.isArray(choices) && choices.length > 0)
      && (Object.isUndefined(items) || AnswerSchema.supports(items, depth + 1))
      && (Object.isUndefined(properties) || AnswerSchema.object(properties) && Object.values(properties).every(t => AnswerSchema.supports(t, depth + 1)))
      && (Object.isUndefined(required) || Array.isArray(required) && required.every(t => Object.isString(t)) && new Set(required).size === required.length)
      && (Object.isUndefined(additionalProperties) || typeof additionalProperties === "boolean");
  }

  private static matches(schema: JsonObject, answer: JsonValue): boolean {
    const type = Object.isNull(answer) ? "null" : Array.isArray(answer) ? "array" : typeof answer;
    const { type: expected, enum: choices, items, properties, required, additionalProperties } = schema;
    if (!Object.isUndefined(expected) && expected !== type && !(expected === "integer" && Number.isInteger(answer)))
      return false;
    if (Array.isArray(choices) && !choices.some(t => AnswerSchema.equal(t, answer)))
      return false;
    if (Array.isArray(answer) && AnswerSchema.object(items))
      return answer.every(t => AnswerSchema.matches(items, t));
    if (!AnswerSchema.object(answer))
      return true;
    if (Array.isArray(required) && !required.every(t => Object.hasOwn(answer, t)))
      return false;
    return Object.entries(answer).every(([name, value]) => {
      if (!AnswerSchema.object(properties) || !Object.hasOwn(properties, name))
        return additionalProperties !== false;
      const nested = properties[name];
      return AnswerSchema.object(nested) && AnswerSchema.matches(nested, value);
    });
  }

  private static equal(left: JsonValue | undefined, right: JsonValue | undefined): boolean {
    if (Array.isArray(left) && Array.isArray(right))
      return left.length === right.length && left.every((t, i) => AnswerSchema.equal(t, right[i]));
    return AnswerSchema.object(left) && AnswerSchema.object(right)
      ? Object.keys(left).length === Object.keys(right).length && Object.keys(left).every(t => Object.hasOwn(right, t) && AnswerSchema.equal(left[t], right[t]))
      : left === right;
  }
}
