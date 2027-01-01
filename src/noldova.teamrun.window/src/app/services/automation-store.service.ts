/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { DestroyRef, inject, Injectable, type Signal, signal, type WritableSignal } from "@angular/core";

import "@noldova/context.core";
import { JsonException, type JsonObject } from "@noldova/context.json";
import { type IWindowPartContext, RuntimeRequestException, WindowPartTokens } from "@noldova/desktop.window";
import { GitFolderParams, GitNames, GitStatus } from "@noldova/git.protocol";
import { type Automation, AutomationAgreeParams, AutomationHoldParams, AutomationIdParams, type AutomationModeLevel, type AutomationOffer, type AutomationRule,
  type AutomationRun, AutomationSaveParams, AutomationsPayload, AutomationSwitchParams, EventName, MethodName } from "@noldova/teamrun.protocol";

import { Resources } from "../../resources";
import { EngineResync } from "./engine-resync";
import { GitHubReferenceLinks } from "./github-reference-links";

@Injectable()
export class AutomationStoreService {
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly payload: WritableSignal<AutomationsPayload | null> = signal(null);
  private readonly failureSignal: WritableSignal<string | null> = signal(null);
  private readonly busySignal: WritableSignal<boolean> = signal(false);
  private changes: number = 0;

  public readonly shown: Signal<AutomationsPayload | null> = this.payload.asReadonly();
  public readonly failure: Signal<string | null> = this.failureSignal.asReadonly();
  public readonly isBusy: Signal<boolean> = this.busySignal.asReadonly();

  public constructor() {
    const releases = [
      this.context.onEvent(Resources.formatQualifiedName(EventName.AutomationsChanged), t => this.show(AutomationsPayload.fromJson(t))),
      EngineResync.on(this.context, () => void this.readAsync())
    ];
    inject(DestroyRef).onDestroy(() => releases.forEach(t => t()));
    void this.readAsync();
  }

  public saveAsync(automation: Automation | null, rule: AutomationRule, shown: AutomationModeLevel | null): Promise<string | null> {
    return this.changeAsync(MethodName.AutomationSave, new AutomationSaveParams(automation?.id ?? null, rule, automation?.mode ?? null, shown).toJson());
  }

  public removeAsync(automation: Automation): Promise<string | null> {
    return this.changeAsync(MethodName.AutomationRemove, new AutomationIdParams(automation.id).toJson());
  }

  public switchAsync(automation: Automation, isOn: boolean): Promise<string | null> {
    return this.changeAsync(MethodName.AutomationSwitch, new AutomationSwitchParams(automation.id, isOn).toJson());
  }

  public agreeAsync(automation: Automation, offer: AutomationOffer): Promise<string | null> {
    return this.changeAsync(MethodName.AutomationAgree, new AutomationAgreeParams(automation.id, offer.key).toJson());
  }

  public runNowAsync(automation: Automation): Promise<string | null> {
    return this.changeAsync(MethodName.AutomationRunNow, new AutomationIdParams(automation.id).toJson());
  }

  public stopAsync(automation: Automation): Promise<string | null> {
    return this.changeAsync(MethodName.AutomationStop, new AutomationIdParams(automation.id).toJson());
  }

  public holdAsync(isHeld: boolean): Promise<string | null> {
    return this.changeAsync(MethodName.AutomationHold, new AutomationHoldParams(isHeld).toJson());
  }

  public lastRunOf(automation: Automation): AutomationRun | null {
    const runs = this.shown()?.runs.filter(t => t.automationId === automation.id);
    return runs?.find(t => t.isOpen) ?? runs?.[0] ?? null;
  }

  public async repositoryOfAsync(folder: string): Promise<string | null> {
    try {
      const status = GitStatus.fromJson(await this.context.requestAsync(GitNames.statusMethod, new GitFolderParams(folder).toJson()));
      return GitHubReferenceLinks.homeOf(status.remote);
    }
    catch (error) {
      if (error instanceof RuntimeRequestException)
        return null;
      throw error;
    }
  }

  private async changeAsync(method: MethodName, params: JsonObject): Promise<string | null> {
    this.busySignal.set(true);
    try {
      this.show(AutomationsPayload.fromJson(await this.context.requestAsync(Resources.formatQualifiedName(method), params)));
      return null;
    }
    catch (error) {
      if (error instanceof RuntimeRequestException)
        return error.message;
      throw error;
    }
    finally {
      this.busySignal.set(false);
    }
  }

  private show(payload: AutomationsPayload): void {
    this.changes++;
    this.payload.set(payload);
  }

  private async readAsync(): Promise<void> {
    const before = this.changes;
    try {
      const payload = AutomationsPayload.fromJson(await this.context.requestAsync(Resources.formatQualifiedName(MethodName.AutomationList), null));
      if (this.changes === before)
        this.payload.set(payload);
    }
    catch (error) {
      if (!(error instanceof RuntimeRequestException) && !(error instanceof JsonException))
        throw error;
      this.failureSignal.set(error.message);
    }
  }
}
