/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { IProvidersService } from "@noldova/teamrun.core";
import type { Provider } from "@noldova/teamrun.protocol";

import type { ChangeServices } from "./change-services.fixture.js";

export class FakeProvidersService implements IProvidersService {
  private static readonly UNUSED: string = "The fake finds providers and does nothing else.";
  private readonly services: ChangeServices;

  public constructor(services: ChangeServices) {
    this.services = services;
  }

  public findAsync(providerId: string): Promise<Provider | null> {
    return Promise.resolve(this.services.providers.find(t => t.id === providerId) ?? null);
  }

  public listAsync(): Promise<never> {
    return Promise.reject(new Error(FakeProvidersService.UNUSED));
  }

  public noteSignInRefusedAsync(): Promise<never> {
    return Promise.reject(new Error(FakeProvidersService.UNUSED));
  }

  public findUsualAsync(): Promise<never> {
    return Promise.reject(new Error(FakeProvidersService.UNUSED));
  }

  public createAsync(): Promise<never> {
    return Promise.reject(new Error(FakeProvidersService.UNUSED));
  }

  public updateAsync(): Promise<never> {
    return Promise.reject(new Error(FakeProvidersService.UNUSED));
  }

  public setEnabledAsync(): Promise<never> {
    return Promise.reject(new Error(FakeProvidersService.UNUSED));
  }

  public setApiKeyAsync(): Promise<never> {
    return Promise.reject(new Error(FakeProvidersService.UNUSED));
  }

  public onAccountChanged(): void { }

  public checkAsync(): Promise<never> {
    return Promise.reject(new Error(FakeProvidersService.UNUSED));
  }

  public listOwnMcpServersAsync(): Promise<never> {
    return Promise.reject(new Error(FakeProvidersService.UNUSED));
  }

  public signInAsync(): Promise<never> {
    return Promise.reject(new Error(FakeProvidersService.UNUSED));
  }

  public readSignInCommandAsync(): Promise<never> {
    return Promise.reject(new Error(FakeProvidersService.UNUSED));
  }

  public cancelSignIn(): never {
    throw new Error(FakeProvidersService.UNUSED);
  }

  public signOutAsync(): Promise<never> {
    return Promise.reject(new Error(FakeProvidersService.UNUSED));
  }

  public listSignIns(): never {
    throw new Error(FakeProvidersService.UNUSED);
  }

  public discoverAsync(): Promise<never> {
    return Promise.reject(new Error(FakeProvidersService.UNUSED));
  }

  public deleteAsync(): Promise<never> {
    return Promise.reject(new Error(FakeProvidersService.UNUSED));
  }

  public readFirstLaunchAsync(): Promise<never> {
    return Promise.reject(new Error(FakeProvidersService.UNUSED));
  }

  public finishFirstLaunchAsync(): Promise<never> {
    return Promise.reject(new Error(FakeProvidersService.UNUSED));
  }
}
