/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import type { JsonValue } from "@noldova/context.json";
import type { ApprovalKind, ApprovalOption, HiddenRequest } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";

export class ApprovalAsk {
  public readonly providerRequestId: string;
  public readonly kind: ApprovalKind;
  public readonly nativeKind: string;
  public readonly summary: string;
  public readonly payload: JsonValue;
  public readonly options: readonly ApprovalOption[];
  public readonly isSummaryWhole: boolean;
  public readonly hidden: HiddenRequest | null;
  public readonly followsMode: boolean;

  public constructor(
    providerRequestId: string,
    kind: ApprovalKind,
    nativeKind: string,
    summary: string,
    payload: JsonValue,
    options: readonly ApprovalOption[],
    isSummaryWhole: boolean = false,
    hidden: HiddenRequest | null = null,
    followsMode: boolean = false) {
    ArgumentException.throwIfNullOrWhitespace(providerRequestId, Resources.providerRequestIdParameterName);
    ArgumentException.throwIfNullOrWhitespace(nativeKind, Resources.nativeKindParameterName);
    ArgumentException.throwIfNullOrWhitespace(summary, Resources.summaryParameterName);
    ArgumentException.throwIfEmpty(options, Resources.optionsParameterName);

    this.providerRequestId = providerRequestId;
    this.kind = kind;
    this.nativeKind = nativeKind;
    this.summary = summary;
    this.payload = payload;
    this.options = [...options];
    this.isSummaryWhole = isSummaryWhole;
    this.hidden = hidden;
    this.followsMode = followsMode;
  }
}
