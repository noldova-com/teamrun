/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { ITurnListener } from "@noldova/teamrun.core";
import { DetailKind } from "@noldova/teamrun.protocol";

import type { ILocalChatListener } from "../../interfaces/i-local-chat-listener.js";
import type { DeltaStream } from "../delta-stream.js";
import { LocalToolText } from "./local-tool-text.js";

export class LocalStepListener implements ILocalChatListener {
  private readonly listener: ITurnListener;
  private readonly stream: DeltaStream;
  private readonly textId: string;
  private readonly thoughtId: string;
  private readonly asText: boolean;
  private shown: string = String.empty;
  private hidden: boolean = false;

  public constructor(listener: ITurnListener, stream: DeltaStream, textId: string, thoughtId: string, asText: boolean) {
    this.listener = listener;
    this.stream = stream;
    this.textId = textId;
    this.thoughtId = thoughtId;
    this.asText = asText;
  }

  public onText(delta: string): void {
    if (this.hidden)
      return;
    this.shown += delta;
    const start = this.asText ? this.shown.indexOf(LocalToolText.openTag) : -1;
    if (start < 0) {
      this.stream.append(this.textId, DetailKind.Text, delta);
      return;
    }
    this.hidden = true;
    const before = start - (this.shown.length - delta.length);
    if (before > 0)
      this.stream.append(this.textId, DetailKind.Text, delta.slice(0, before));
  }

  public onReasoning(delta: string): void {
    this.listener.onThinking();
    this.stream.append(this.thoughtId, DetailKind.Reasoning, delta);
  }
}
