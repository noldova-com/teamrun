/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type EnvironmentInjector, signal } from "@angular/core";
import { FakeWindowPartContext } from "@noldova/desktop.window/testing";
import { EmbeddedTerminal, windowPart } from "@noldova/terminal.window";

import type { IEmbeddedTerminal } from "../../src/app/interfaces/i-embedded-terminal";
import { FakeEmbeddedTerminals } from "./fake-embedded-terminals.fixture";

export class RealTerminals extends FakeEmbeddedTerminals {
  private static restoreContexts: () => void = () => undefined;

  public static async startAsync(output: string): Promise<RealTerminals> {
    const context = new FakeWindowPartContext();
    context.answer("isWindowTranslucent", signal(true));
    context.answer("readSetting", name => name === "terminal.restoreTerminals" ? false : undefined);
    context.answer("requestAsync", async method => method !== "terminal.attach" ? null : {
      sessionId: "session-1", snapshot: output, pending: "", offset: output.length, size: { cols: 80, rows: 24 }, title: "", cwd: null, exit: null,
      windowsPty: null, stored: { start: 0, end: 0, dropped: 0 }, input: null, commands: [], shellKind: "Other"
    });
    RealTerminals.refuseWebgl();
    await windowPart.activateAsync(context);
    return new RealTerminals();
  }

  public static async stopAsync(): Promise<void> {
    RealTerminals.restoreContexts();
    await windowPart.deactivateAsync?.();
  }

  public override open(sessionId: string, injector: EnvironmentInjector, maximumRows: number): IEmbeddedTerminal {
    return EmbeddedTerminal.open(sessionId, injector, maximumRows);
  }

  private static refuseWebgl(): void {
    const getContext = HTMLCanvasElement.prototype.getContext;
    const refused = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (this: HTMLCanvasElement, kind: string, options?: unknown): RenderingContext | null {
      return kind === "webgl2" ? null : getContext.call(this, kind, options);
    });
    RealTerminals.restoreContexts = () => refused.mockRestore();
  }
}
