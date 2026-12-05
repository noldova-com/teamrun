/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import { Message, type MessageDetail, MessageStatus, PlansClearedPayload } from "@noldova/teamrun.protocol";
import { userEvent } from "vitest/browser";

import { SampleData } from "./sample-data.fixture";
import { Wait } from "./wait.fixture";

export class PlansHeader {
  public readonly header: HTMLElement;
  public readonly heading: HTMLElement;
  public readonly clear: HTMLButtonElement;

  public constructor(root: ParentNode) {
    this.header = PlansHeader.find(root, ".nol-teamrun-plans-header");
    this.heading = PlansHeader.find(root, ".nol-teamrun-plans-heading");
    this.clear = PlansHeader.find(root, ".nol-teamrun-plans-clear");
  }

  public static isShown(root: ParentNode): boolean {
    return !Object.isNull(root.querySelector(".nol-teamrun-plans-header"));
  }

  public static errorOf(root: ParentNode): HTMLElement {
    return PlansHeader.find(root, ".nol-teamrun-plans-clear-error");
  }

  public static running(id: string, sequence: number, details: readonly MessageDetail[]): Message {
    return new Message(id, "c1", sequence, SampleData.reply.author, null, MessageStatus.Running, details, SampleData.provenance, SampleData.timestamp,
      SampleData.timestamp, null);
  }

  public static cleared(ids: readonly string[]): JsonValue {
    return new PlansClearedPayload(SampleData.conversation.id, SampleData.timestamp, ids).toJson();
  }

  public static middleOf(box: DOMRect): number {
    return box.top + box.height / 2;
  }

  public async tooltipAsync(): Promise<string | null> {
    await userEvent.hover(this.clear);
    try {
      await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")).not.toBeNull());
      return document.querySelector(".cdk-overlay-container nol-tooltip")?.textContent?.trim() ?? null;
    }
    finally {
      await userEvent.unhover(this.clear);
      await Wait.until(() => expect(document.querySelector(".cdk-overlay-container nol-tooltip")).toBeNull());
    }
  }

  private static find<T extends Element>(root: ParentNode, selector: string): T {
    const found = root.querySelector<T>(selector);
    if (Object.isNull(found))
      throw new Error(`The Plans view shows no ${selector}.`);
    return found;
  }
}
