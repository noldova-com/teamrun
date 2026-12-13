/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject, JsonValue } from "@noldova/context.json";
import { ErrorCode } from "@noldova/teamrun.protocol";

import { AcpRequestException } from "../exceptions/acp-request.exception.js";
import { Resources } from "../resources.js";

export class FailureDescriber {
  public static describe(error: unknown): string {
    if (!(error instanceof Error))
      return String(error);
    const data = error instanceof AcpRequestException ? error.data : null;
    const detail = FailureDescriber.isJsonObject(data) ? data[Resources.messageField] : null;
    const said = Object.isString(detail) && !String.isNullOrWhitespace(detail) ? detail : null;
    if (!String.isNullOrWhitespace(error.message))
      return !Object.isNull(said) && !error.message.includes(said) ? `${error.message}: ${said}` : error.message;
    if (!Object.isNull(said))
      return said;
    return Object.isString(data) && !String.isNullOrWhitespace(data) ? data
      : Resources.formatUnexplainedFailure(error instanceof AcpRequestException ? error.code : null);
  }

  public static describeTurn(error: unknown): string {
    const described = FailureDescriber.describe(error);
    if (!(error instanceof AcpRequestException) || Object.isNull(error.code) || described.includes(String(error.code)))
      return described;
    return String.isNullOrWhitespace(error.message) ? Resources.formatCodedFailure(described, error.code, String.empty)
      : Resources.formatCodedFailure(error.message, error.code, described.slice(error.message.length));
  }

  public static isClosedRun(error: unknown): boolean {
    return error instanceof Error && (error as Error & { readonly info?: { readonly name?: unknown } }).info?.name === ErrorCode.Conflict;
  }

  private static isJsonObject(value: JsonValue | null): value is JsonObject {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }
}
