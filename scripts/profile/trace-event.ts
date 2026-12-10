/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { JsonReader, type JsonValue } from "@noldova/context.json";

import { ProfileNode } from "./profile.node.ts";

export class TraceEvent {
  private static readonly TEXT_FIELDS: readonly string[] = ["name", "ph"];
  private static readonly NUMBER_FIELDS: readonly string[] = ["pid", "tid", "ts"];

  public readonly name: string;
  public readonly phase: string;
  public readonly thread: string;
  public readonly start: number;
  public readonly duration: number;
  public readonly threadName: string | null;
  public readonly cause: ProfileNode | null;

  private constructor(reader: JsonReader) {
    this.name = reader.readString("name");
    this.phase = reader.readString("ph");
    this.thread = `${String(reader.readNumber("pid"))}:${String(reader.readNumber("tid"))}`;
    this.start = reader.readNumber("ts");
    this.duration = reader.hasField("dur") ? reader.readNumber("dur") : 0;
    const args = reader.hasField("args") ? reader.readObject("args") : null;
    this.threadName = Object.isNull(args) || !args.hasField("name") ? null : args.readString("name");
    this.cause = Object.isNull(args) ? null : TraceEvent.causeOf(args);
  }

  public static read(value: JsonValue): TraceEvent | null {
    if (!Object.isObject(value) || Array.isArray(value))
      return null;
    const reader = JsonReader.fromValue(value);
    const isEvent = TraceEvent.TEXT_FIELDS.every(t => reader.hasField(t) && Object.isString(reader.readValue(t)))
      && TraceEvent.NUMBER_FIELDS.every(t => reader.hasField(t) && Object.isNumber(reader.readValue(t)));
    return isEvent ? new TraceEvent(reader) : null;
  }

  private static causeOf(args: JsonReader): ProfileNode | null {
    if (!args.hasField("beginData"))
      return null;
    const data = args.readObject("beginData");
    const stack = data.hasField("stackTrace") ? data.readObjectArray("stackTrace") : [];
    const top = stack.at(0);
    return Object.isUndefined(top) ? null
      : new ProfileNode(0, top.readString("functionName"), top.readString("url"), top.readInteger("lineNumber") - 1, top.readInteger("columnNumber") - 1, []);
  }
}
