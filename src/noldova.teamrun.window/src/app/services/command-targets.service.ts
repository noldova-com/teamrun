/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { IWindowPartContext } from "@noldova/desktop.window";

import { Resources } from "../../resources";

export class CommandTargetsService {
  private static readonly targets: WeakMap<IWindowPartContext, CommandTargetsService> = new WeakMap();

  private readonly composers: Map<string, {
    readonly focus: () => void;
    readonly isFresh: () => boolean;
    readonly openSettings: () => void;
    readonly isTyping: () => boolean;
    readonly quote: (markdown: string) => void;
  }> = new Map();
  private readonly pendingQuotes: Map<string, string> = new Map();
  private readonly files: Map<string, {
    readonly open: (path: string, messageId: string | null) => void;
    readonly show: (path: string) => void;
  }> = new Map();
  private rowMover: { readonly canMove: () => boolean; readonly move: (step: number) => void } | null = null;
  private pendingFocus: string | null = null;
  private typedAt: number = Number.NEGATIVE_INFINITY;
  private starting: Promise<unknown> = Promise.resolve();

  public static of(context: IWindowPartContext): CommandTargetsService {
    const found = CommandTargetsService.targets.get(context);
    if (!Object.isUndefined(found))
      return found;
    const targets = new CommandTargetsService();
    CommandTargetsService.targets.set(context, targets);
    return targets;
  }

  public provideComposer(conversationId: string, focus: () => void, isFresh: () => boolean = () => false, openSettings: () => void = () => undefined,
    isTyping: () => boolean = () => false, quote: (markdown: string) => void = () => undefined): () => void {
    const composer = { focus, isFresh, openSettings, isTyping, quote };
    this.composers.set(conversationId, composer);
    if (this.pendingFocus === conversationId) {
      this.pendingFocus = null;
      requestAnimationFrame(() => focus());
    }
    const quoted = this.pendingQuotes.get(conversationId);
    if (!Object.isUndefined(quoted)) {
      this.pendingQuotes.delete(conversationId);
      requestAnimationFrame(() => quote(quoted));
    }
    return () => {
      if (this.composers.get(conversationId) === composer)
        this.composers.delete(conversationId);
    };
  }

  public isFresh(conversationId: string): boolean {
    return this.composers.get(conversationId)?.isFresh() ?? true;
  }

  public keyPressed(): void {
    this.typedAt = Date.now();
  }

  public messageSent(): void {
    this.typedAt = Number.NEGATIVE_INFINITY;
  }

  public isTyping(): boolean {
    return Date.now() - this.typedAt < Resources.typingSettleTime || this.isTypingInAnyChat();
  }

  public isTypingInAnyChat(): boolean {
    return [...this.composers.values()].some(t => t.isTyping());
  }

  public startOneAtATime<T>(start: () => Promise<T>): Promise<T> {
    const started = this.starting.then(start);
    this.starting = started.catch(() => undefined);
    return started;
  }

  public canFocusComposer(conversationId: string): boolean {
    return this.composers.has(conversationId);
  }

  public focusComposer(conversationId: string): void {
    const composer = this.composers.get(conversationId);
    if (Object.isUndefined(composer))
      this.pendingFocus = conversationId;
    else
      composer.focus();
  }

  public quote(conversationId: string, markdown: string): void {
    const composer = this.composers.get(conversationId);
    if (Object.isUndefined(composer))
      this.pendingQuotes.set(conversationId, markdown);
    else
      composer.quote(markdown);
  }

  public provideFiles(conversationId: string, open: (path: string, messageId: string | null) => void, show: (path: string) => void): () => void {
    const files = { open, show };
    this.files.set(conversationId, files);
    return () => {
      if (this.files.get(conversationId) === files)
        this.files.delete(conversationId);
    };
  }

  public canOpenFiles(conversationId: string): boolean {
    return this.files.has(conversationId);
  }

  public openFile(conversationId: string, path: string, messageId: string | null): void {
    this.files.get(conversationId)?.open(path, messageId);
  }

  public showFile(conversationId: string, path: string): void {
    this.files.get(conversationId)?.show(path);
  }

  public openComposerSettings(conversationId: string): void {
    this.composers.get(conversationId)?.openSettings();
  }

  public provideRowMover(canMove: () => boolean, move: (step: number) => void): () => void {
    const mover = { canMove, move };
    this.rowMover = mover;
    return () => {
      if (this.rowMover === mover)
        this.rowMover = null;
    };
  }

  public canMoveRow(): boolean {
    return !Object.isNull(this.rowMover) && this.rowMover.canMove();
  }

  public moveRow(step: number): void {
    this.rowMover?.move(step);
  }
}
