/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";

import { Resources } from "../../resources";
import { ApprovalTextForm } from "../enums/approval-text-form";
import { UnseenCharacters } from "./unseen-characters";

export class ApprovalDetail {
  public readonly text: string;

  public constructor(label: string, value: JsonValue, form: ApprovalTextForm = ApprovalTextForm.Value, isBelow: boolean = false) {
    const name = UnseenCharacters.escape(label).replaceAll(Resources.lineBreak, Resources.approvalLineBreakText);
    const shownName = String.isNullOrWhitespace(name) ? Resources.formatQuoted(name) : name;
    const raw = Object.isString(value) ? value : JSON.stringify(value);
    const isFile = form !== ApprovalTextForm.Value;
    const hasLines = raw.includes(Resources.lineBreak);
    const isPadded = (isFile ? raw.trimEnd() : raw.trim()) !== raw;
    const isQuoted = !hasLines && (isPadded || String.isNullOrEmpty(raw));
    const isBlock = hasLines || isBelow || isFile && !isPadded && raw.trimStart() !== raw;
    const shown = isQuoted ? Resources.formatQuoted(raw) : raw;
    const text = isFile ? UnseenCharacters.escapeIndented(shown, form === ApprovalTextForm.Diff ? Resources.diffIndent : Resources.fileIndent)
      : UnseenCharacters.escape(shown);
    this.text = isBlock ? [Resources.formatPermissionDetailHeading(shownName), ApprovalDetail.marked(text)].join(Resources.lineBreak)
      : Resources.formatPermissionDetail(shownName, text);
  }

  public static marked(value: string): string {
    return value.split(Resources.lineBreak).map(t => `${Resources.agentTextLinePrefix}${t}`).join(Resources.lineBreak);
  }
}
