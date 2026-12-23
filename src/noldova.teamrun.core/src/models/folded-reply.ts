/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { DetailKind, FileChangeReader, type Message, type MessageDetail, Resources as ProtocolResources } from "@noldova/teamrun.protocol";

import { Resources } from "../resources.js";

export class FoldedReply {
  private static readonly STEP_KINDS: readonly DetailKind[] = [DetailKind.Command, DetailKind.FileChange, DetailKind.Reasoning];
  private static readonly changes: FileChangeReader = new FileChangeReader();

  public readonly message: Message;

  public constructor(message: Message) {
    const left = FoldedReply.leftOutOf(message.details);
    this.message = left.size === 0 ? message : message.withDetails(message.details.filter(t => !left.has(t)), true)
      .withFiles(message.files ?? FoldedReply.changes.summariesIn(message.details));
  }

  private static leftOutOf(details: readonly MessageDetail[]): ReadonlySet<MessageDetail> {
    const left = new Set<MessageDetail>();
    let held = 0;
    for (const detail of details.slice(0, -1).toReversed()) {
      if (!FoldedReply.isStep(detail))
        continue;
      if (held <= Resources.foldedStepsLength)
        held += JSON.stringify(detail.toJson()).length;
      if (held > Resources.foldedStepsLength)
        left.add(detail);
    }
    return left;
  }

  private static isStep(detail: MessageDetail): boolean {
    const { payload } = detail;
    return FoldedReply.STEP_KINDS.includes(detail.kind) || detail.isNested || (Object.isObject(payload)
      && (ProtocolResources.toolField in payload || ProtocolResources.toolUseIdField in payload));
  }
}
