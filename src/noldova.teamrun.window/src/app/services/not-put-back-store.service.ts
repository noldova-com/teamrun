/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { signal, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import { JsonException } from "@noldova/context.json";
import { type IWindowPartContext, RuntimeRequestException } from "@noldova/desktop.window";
import { EventName, MethodName, NotPutBackList, type NotPutBackNotice, ProfileFolderPath } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { EngineResync } from "./engine-resync";

export class NotPutBackStoreService {
  private static readonly stores: WeakMap<IWindowPartContext, NotPutBackStoreService> = new WeakMap();

  private readonly context: IWindowPartContext;
  private readonly notices: WritableSignal<readonly NotPutBackNotice[]> = signal([]);
  private readonly releases: readonly (() => void)[];
  private readonly started: Promise<void>;
  private reads: number = 0;
  private shown: number = 0;

  public constructor(context: IWindowPartContext) {
    this.context = context;
    this.releases = [
      ...[EventName.NotPutBackChanged, EventName.StateInvalidated].map(t => context.onEvent(Resources.formatQualifiedName(t), () => this.read())),
      EngineResync.on(context, () => this.read())
    ];
    this.started = this.readAsync();
  }

  public static of(context: IWindowPartContext): NotPutBackStoreService {
    const found = NotPutBackStoreService.stores.get(context);
    if (!Object.isUndefined(found))
      return found;
    const store = new NotPutBackStoreService(context);
    NotPutBackStoreService.stores.set(context, store);
    return store;
  }

  public static startedAsync(context: IWindowPartContext): Promise<void> {
    const store = NotPutBackStoreService.stores.get(context);
    return Object.isUndefined(store) ? Promise.resolve() : store.started;
  }

  public static release(context: IWindowPartContext): void {
    const store = NotPutBackStoreService.stores.get(context);
    NotPutBackStoreService.stores.delete(context);
    if (!Object.isUndefined(store))
      store.releases.forEach(t => t());
  }

  public ofFolder(folder: string | null): readonly NotPutBackNotice[] {
    return Object.isNull(folder) ? [] : this.notices().filter(t => ProfileFolderPath.isSame(t.rootPath, folder));
  }

  public read(): void {
    void this.readAsync();
  }

  private async readAsync(): Promise<void> {
    const read = ++this.reads;
    const notices = await this.listAsync();
    if (read < this.shown || Object.isNull(notices))
      return;
    this.shown = read;
    this.notices.set(notices);
  }

  private async listAsync(): Promise<readonly NotPutBackNotice[] | null> {
    try {
      return NotPutBackList.fromJson(await this.context.requestAsync(Resources.formatQualifiedName(MethodName.NotPutBackList), null)).notices;
    }
    catch (error) {
      if (error instanceof RuntimeRequestException || error instanceof JsonException)
        return null;
      throw error;
    }
  }
}
