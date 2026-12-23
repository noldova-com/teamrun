/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { WebViewEvent, WebViewEventKind } from "@noldova/desktop.protocol";
import { ManualTimer } from "@noldova/teamrun.core/testing";
import "@noldova/context.core";

import type { PagesHarness } from "./pages-harness.fixture.js";
import { PagesServing } from "./pages-serving.fixture.js";

export class PagePingRounds {
  public readonly serving: PagesServing;
  public readonly timer: ManualTimer;
  public readonly id: string;

  public constructor(serving: PagesServing, timer: ManualTimer, id: string) {
    this.serving = serving;
    this.timer = timer;
    this.id = id;
  }

  public static async serveAsync(harness: PagesHarness): Promise<PagePingRounds> {
    harness.file("a.html", "<p>a</p>");
    const id = await harness.showAsync();
    const serving = new PagesServing();
    const timer = new ManualTimer();
    await harness.pages.serveAsync(serving, timer);
    return new PagePingRounds(serving, timer, id);
  }

  public static openedOf(id: string, instance: string): WebViewEvent {
    const view = PagesServing.viewOf(id, instance);
    return new WebViewEvent("teamrun", id, WebViewEventKind.Opened, { pane: view.pane.toJson(), profileKey: view.profileKey });
  }

  public static sentOf(serving: PagesServing): string {
    return [serving.publishedOf("teamrun.pageStopped"), serving.publishedOf("teamrun.pageAnswered")].map(t => t.length).join("/");
  }

  public static async roundAsync(timer: ManualTimer): Promise<void> {
    const next = timer.delayed;
    timer.advance(5_000);
    await next;
  }
}
