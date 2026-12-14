/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, signal, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import type { IWindowPartContext } from "@noldova/desktop.window";

import type { PersonFlag } from "../models/person-flag";

export class PersonFlagStoreService {
  private static readonly stores: WeakMap<IWindowPartContext, PersonFlagStoreService> = new WeakMap();

  private readonly flagsSignal: WritableSignal<readonly PersonFlag[]> = signal([]);

  public readonly flags: Signal<readonly PersonFlag[]> = this.flagsSignal.asReadonly();

  public static of(context: IWindowPartContext): PersonFlagStoreService {
    const found = PersonFlagStoreService.stores.get(context);
    if (!Object.isUndefined(found))
      return found;
    const store = new PersonFlagStoreService();
    PersonFlagStoreService.stores.set(context, store);
    return store;
  }

  public show(flags: readonly PersonFlag[]): void {
    this.flagsSignal.set(flags);
  }

  public ofTeammate(teammateId: string): readonly PersonFlag[] {
    return this.flags().filter(t => t.teammateId === teammateId);
  }

  public ofChat(chatId: string): readonly PersonFlag[] {
    return this.flags().filter(t => t.chatId === chatId);
  }

  public settle(flag: PersonFlag): void {
    this.flagsSignal.update(t => t.filter(u => u.id !== flag.id));
  }
}
