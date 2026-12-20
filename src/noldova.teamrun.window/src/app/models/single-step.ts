/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import { ToolCallStatus } from "@noldova/ui.components.angular";

export class SingleStep {
  public readonly sequence: number;
  public readonly title: string;
  public readonly words: string;
  public readonly status: ToolCallStatus;
  public readonly ending: string;
  public readonly opens: boolean;
  public readonly opensWhenCut: boolean;
  public readonly isWritten: boolean;

  public constructor(sequence: number, title: string, words: string, status: ToolCallStatus, ending: string, opens: boolean, opensWhenCut: boolean, isWritten: boolean) {
    this.sequence = sequence;
    this.title = title;
    this.words = words;
    this.status = status;
    this.ending = ending;
    this.opens = opens;
    this.opensWhenCut = opensWhenCut;
    this.isWritten = isWritten;
  }

  public get isRunning(): boolean {
    return this.status === ToolCallStatus.Running;
  }

  public get isFailed(): boolean {
    return this.status === ToolCallStatus.Failed;
  }

  public textOf(isOpen: boolean): string {
    return isOpen || this.words.length === 0 ? this.title : `${this.title} · ${this.words}`;
  }
}
