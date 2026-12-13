/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { formatDate } from "@angular/common";
import { LOCALE_ID } from "@angular/core";
import { TestBed } from "@angular/core/testing";

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { ChatSessionResetParams, DetailKind, Message, type MessageAuthor, MessageDetail, MessageStatus, MethodName } from "@noldova/teamrun.protocol";

import { Resources } from "../../src/resources";
import { FakeWindowPartContext } from "./fake-window-part-context.fixture";
import { SampleData } from "./sample-data.fixture";

export class SessionResets {
  public static teammatesOf(context: FakeWindowPartContext): (string | null)[] {
    return SessionResets.paramsOf(context).map(t => t.teammateId);
  }

  public static sentOf(context: FakeWindowPartContext): string[] {
    return SessionResets.paramsOf(context).map(t => `${t.chatId}/${t.teammateId ?? "default"}`);
  }

  public static sessionsOf(context: FakeWindowPartContext): (string | null)[] {
    return SessionResets.paramsOf(context).map(t => t.nativeSessionId);
  }

  public static time(): string {
    return formatDate(SampleData.timestamp, Resources.noteLineTimeFormat, TestBed.inject(LOCALE_ID));
  }

  public static message(author: MessageAuthor, ...details: readonly MessageDetail[]): Message {
    return new Message("m1", "c1", 0, author, null, MessageStatus.Completed, details, null, SampleData.timestamp, null, SampleData.timestamp);
  }

  public static note(payload: JsonValue, kind: DetailKind = DetailKind.Note): MessageDetail {
    return new MessageDetail(0, kind, "Context reset.", payload, SampleData.timestamp);
  }

  public static payload(fields: Readonly<Record<string, JsonValue>>): JsonValue {
    return { source: "sessionReset", ...fields };
  }

  private static paramsOf(context: FakeWindowPartContext): ChatSessionResetParams[] {
    return context.requests
      .filter(t => t.method === FakeWindowPartContext.qualify(MethodName.ChatSessionReset))
      .map(t => ChatSessionResetParams.fromJson(t.parameters));
  }
}
