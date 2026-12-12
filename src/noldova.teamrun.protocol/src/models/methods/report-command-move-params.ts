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

import { Resources } from "../../resources.js";

export class ReportCommandMoveParams {
  public readonly senderToken: string;
  public readonly reportId: string;
  public readonly chatId: string;

  public constructor(senderToken: string, reportId: string, chatId: string) {
    ArgumentException.throwIfNullOrWhitespace(senderToken, Resources.senderTokenField);
    ArgumentException.throwIfNullOrWhitespace(reportId, Resources.reportIdField);
    ArgumentException.throwIfNullOrWhitespace(chatId, Resources.chatIdField);

    this.senderToken = senderToken;
    this.reportId = reportId;
    this.chatId = chatId;
  }

  public static fromJson(value: unknown, path?: string): ReportCommandMoveParams {
    const reader = JsonReader.fromValue(value, path);
    return new ReportCommandMoveParams(reader.readNonBlankString(Resources.senderTokenField), reader.readNonBlankString(Resources.reportIdField),
      reader.readNonBlankString(Resources.chatIdField));
  }

  public toJson(): JsonObject {
    return {
      [Resources.senderTokenField]: this.senderToken,
      [Resources.reportIdField]: this.reportId,
      [Resources.chatIdField]: this.chatId
    };
  }
}
