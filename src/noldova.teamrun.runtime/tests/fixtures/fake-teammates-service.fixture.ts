/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ITeammatesService } from "@noldova/teamrun.core";
import type { Teammate } from "@noldova/teamrun.protocol";

import type { ChangeServices } from "./change-services.fixture.js";

export class FakeTeammatesService implements ITeammatesService {
  private static readonly UNUSED: string = "The fake finds and lists teammates and does nothing else.";
  private readonly services: ChangeServices;

  public constructor(services: ChangeServices) {
    this.services = services;
  }

  public listAsync(): Promise<readonly Teammate[]> {
    return Promise.resolve(this.services.teammates);
  }

  public findAsync(teammateId: string): Promise<Teammate | null> {
    return Promise.resolve(this.services.teammates.find(t => t.id === teammateId) ?? null);
  }

  public createAsync(): Promise<never> {
    return Promise.reject(new Error(FakeTeammatesService.UNUSED));
  }

  public updateAsync(): Promise<never> {
    return Promise.reject(new Error(FakeTeammatesService.UNUSED));
  }

  public keepExactModelsAsync(): Promise<never> {
    return Promise.reject(new Error(FakeTeammatesService.UNUSED));
  }

  public clearUnlistedAsync(): Promise<never> {
    return Promise.reject(new Error(FakeTeammatesService.UNUSED));
  }

  public deleteAsync(): Promise<never> {
    return Promise.reject(new Error(FakeTeammatesService.UNUSED));
  }

  public readDefaultAsync(): Promise<never> {
    return Promise.reject(new Error(FakeTeammatesService.UNUSED));
  }

  public setDefaultAsync(): Promise<never> {
    return Promise.reject(new Error(FakeTeammatesService.UNUSED));
  }

  public moveProviderlessDefaultAsync(): Promise<never> {
    return Promise.reject(new Error(FakeTeammatesService.UNUSED));
  }

  public readComposerDefaultAsync(): Promise<never> {
    return Promise.reject(new Error(FakeTeammatesService.UNUSED));
  }

  public saveComposerDefaultAsync(): Promise<never> {
    return Promise.reject(new Error(FakeTeammatesService.UNUSED));
  }
}
