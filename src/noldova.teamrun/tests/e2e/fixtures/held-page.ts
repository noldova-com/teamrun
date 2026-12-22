/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createServer, type Server, type ServerResponse } from "node:http";

import "@noldova/context.core";

import { BrowserPageSites } from "./browser-page-sites.ts";
import { LocalServer } from "./local-server.ts";

export class HeldPage {
  public static readonly TITLE: string = "Held page";
  public static readonly HOLD_PATH: string = "/hold";
  private static readonly PAGE: string = `<!doctype html><title>${HeldPage.TITLE}</title><h1>${HeldPage.TITLE}</h1>`;

  private readonly server: Server;
  private held: ServerResponse | null = null;
  private served: number = 0;

  private constructor() {
    this.server = createServer((request, response) => {
      if (request.url === HeldPage.HOLD_PATH) {
        this.held = response;
        return;
      }
      if (request.url === "/")
        this.served++;
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      response.end(HeldPage.PAGE);
    });
  }

  public static async serveAsync(): Promise<HeldPage> {
    const page = new HeldPage();
    await BrowserPageSites.listenAsync(page.server);
    return page;
  }

  public get origin(): string {
    return BrowserPageSites.originOf(this.server);
  }

  public get loads(): number {
    return this.served;
  }

  public get isHeld(): boolean {
    return !Object.isNull(this.held);
  }

  public release(): void {
    this.held?.end();
    this.held = null;
  }

  public async closeAsync(): Promise<void> {
    await LocalServer.closeAsync(this.server);
  }
}
