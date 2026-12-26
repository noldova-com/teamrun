/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { createServer, type Server } from "node:http";

import type { EventChannel, IModuleLog, IToolDescriptor, Migration } from "@noldova/desktop.runtime";
import type { SqlConnection, SqlTransaction } from "@noldova/context.data.sql";
import { type Page, PageEventName, PageMethodName } from "@noldova/teamrun.protocol";

import type { IPageToolRegistry } from "../../interfaces/pages/i-page-tool-registry.js";
import type { IPagesClock } from "../../interfaces/pages/i-pages-clock.js";
import type { IPagesHost } from "../../interfaces/pages/i-pages-host.js";
import type { IPagesServingContext } from "../../interfaces/pages/i-pages-serving-context.js";
import { CanvasStage } from "./canvas-stage.js";
import { CanvasStore } from "./canvas-store.js";
import { CanvasTool } from "./canvas-tool.js";
import { CanvasTools } from "./canvas-tools.js";
import { PageFiles } from "./page-files.js";
import { PageMethod } from "./page-method.js";
import { PageOrigins } from "./page-origins.js";
import { PagePing } from "./page-ping.js";
import { PageServer } from "./page-server.js";
import { PageTool } from "./page-tool.js";
import { PageTools } from "./page-tools.js";
import { PagesMigrations } from "./pages-migrations.js";
import { PagesResources } from "./pages-resources.js";
import { PagesStore } from "./pages-store.js";

export class Pages {
  public static readonly migrations: readonly Migration[] = PagesMigrations.all;
  public static readonly tools: readonly IToolDescriptor[] = [...PageTools.all, ...CanvasTools.all];

  private readonly store: PagesStore;
  private readonly canvases: CanvasStore;
  private readonly host: IPagesHost;
  private readonly log: IModuleLog;
  private readonly server: PageServer;
  private readonly channels: Map<PageEventName, EventChannel> = new Map<PageEventName, EventChannel>();
  private origins: PageOrigins | null = null;
  private ping: PagePing | null = null;

  public constructor(connection: SqlConnection, dataDirectory: string, host: IPagesHost, log: IModuleLog, server: Server = createServer()) {
    this.store = new PagesStore(connection, new PageFiles(dataDirectory, host), host, log);
    this.canvases = new CanvasStore(this.store);
    this.host = host;
    this.log = log;
    this.server = new PageServer(async (id, version) => {
      const page = await this.store.findAsync(id);
      return (await this.store.readAsync(page.chatId, id, version)).html;
    }, async (id, version, nonce) => {
      const canvas = await this.store.findCanvasAsync(id);
      const stage = CanvasStage.of(await this.canvases.readAsync(canvas.chatId, id, version));
      return stage.htmlOf((pageId, pageVersion) => this.server.addressOf(pageId, pageVersion), nonce);
    }, error => this.log.write(PagesResources.formatServerFailed(PagesResources.formatFailureKind(error))), server);
  }

  public packNextAsync(after: number, writeAsync: (action: (transaction: SqlTransaction) => Promise<void>) => Promise<void>): Promise<number | null> {
    return this.store.packNextAsync(after, writeAsync);
  }

  public register(moduleId: string, tools: IPageToolRegistry): void {
    for (const tool of PageTools.all)
      tools.register(tool, new PageTool(moduleId, tool.name, this.store, this.host,
        (page, isShown) => this.publish(isShown ? PageEventName.PageShown : PageEventName.PageUpdated, page)));
    for (const tool of CanvasTools.all)
      tools.register(tool, new CanvasTool(moduleId, tool.name, this.canvases, this.host,
        (canvas, isShown) => this.publish(isShown ? PageEventName.PageShown : PageEventName.PageUpdated, canvas)));
  }

  public async serveAsync(context: IPagesServingContext, clock: IPagesClock): Promise<void> {
    const documents = [PagesResources.documentName, PagesResources.canvasDocumentName].map(t => PagesResources.formatQualifiedName(context.moduleId, t));
    for (const event of Object.values(PageEventName))
      this.channels.set(event, context.declareEvent(PagesResources.formatQualifiedName(context.moduleId, event)));
    for (const method of Object.values(PageMethodName))
      context.registerMethod(PagesResources.formatQualifiedName(context.moduleId, method),
        new PageMethod(method, this.store, this.canvases, this.server, () => this.origins, t => this.publish(PageEventName.PageUpdated, t)));
    try {
      await this.server.listenAsync();
    }
    catch (error) {
      this.log.write(PagesResources.formatServerNotListening(PagesResources.formatFailureKind(error)));
      return;
    }
    this.origins = new PageOrigins(() => context.webViews, documents, this.log);
    await this.origins.allowAsync(this.server.origin);
    this.ping = new PagePing(() => context.webViews, documents, clock, (event, pageId) => this.publishViewedAsync(event, pageId), this.log);
    this.ping.start();
  }

  public async closeAsync(): Promise<void> {
    const origins = this.origins;
    this.origins = null;
    await this.ping?.closeAsync();
    this.ping = null;
    await origins?.clearAsync();
    await this.server.closeAsync();
  }

  public async removeChatAsync(chatId: string): Promise<void> {
    if (!await this.host.hasChatAsync(chatId))
      await this.store.removeChatAsync(chatId);
    await this.host.pagesRemovedAsync(chatId);
  }

  public async sweepAsync(): Promise<void> {
    let chatIds: readonly string[];
    try {
      chatIds = await this.host.deletedChatsAsync();
    }
    catch (error) {
      this.log.write(PagesResources.formatChatsNotListed(PagesResources.formatFailureKind(error)));
      return;
    }
    for (const chatId of chatIds) {
      try {
        await this.removeChatAsync(chatId);
      }
      catch (error) {
        this.log.write(PagesResources.formatChatNotSwept(chatId, PagesResources.formatFailureKind(error)));
      }
    }
  }

  private async publishViewedAsync(event: PageEventName, pageId: string): Promise<boolean> {
    let page: Page;
    try {
      page = await this.store.findShownAsync(pageId);
    }
    catch (error) {
      this.log.write(PagesResources.formatEventNotSent(event, PagesResources.formatFailureKind(error)));
      return false;
    }
    return this.publish(event, page);
  }

  private publish(event: PageEventName, page: Page): boolean {
    try {
      this.channels.get(event)?.publish(page.toJson());
      return true;
    }
    catch (error) {
      this.log.write(PagesResources.formatEventNotSent(event, PagesResources.formatFailureKind(error)));
      return false;
    }
  }
}
