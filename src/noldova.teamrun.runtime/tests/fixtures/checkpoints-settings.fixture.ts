/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import "@noldova/context.core";
import type { JsonValue } from "@noldova/context.json";
import type { SettingChange, SettingScope } from "@noldova/desktop.protocol";
import type { IModuleSettings } from "@noldova/desktop.runtime";

export class CheckpointsSettings implements IModuleSettings {
  public readonly isDeviceKnown: boolean = true;
  private readonly values: ReadonlyMap<string, JsonValue> = new Map<string, JsonValue>([["checkpoints.followIgnoreFiles", false]]);

  public read(name: string, _scope: SettingScope | null = null, _device: string | null = null): JsonValue {
    const value = this.values.get(name);
    if (Object.isUndefined(value))
      throw new Error(`The checkpoints module declares no setting ${name}.`);
    return value;
  }

  public write(_name: string, _value: JsonValue, _scope: SettingScope | null = null, _device: string | null = null): void {
    CheckpointsSettings.unused("write");
  }

  public reset(_name: string, _scope: SettingScope | null = null, _device: string | null = null): void {
    CheckpointsSettings.unused("reset");
  }

  public onChanged(_name: string, _listener: (change: SettingChange) => void): void {
    CheckpointsSettings.unused("onChanged");
  }

  public onDeviceKnown(_listener: () => void): void {
    CheckpointsSettings.unused("onDeviceKnown");
  }

  public setScopeParent(_scope: SettingScope, _parent: SettingScope | null): void {
    CheckpointsSettings.unused("setScopeParent");
  }

  public removeScope(_scope: SettingScope): void {
    CheckpointsSettings.unused("removeScope");
  }

  public savedAsync(): Promise<void> {
    return CheckpointsSettings.unused("savedAsync");
  }

  private static unused(member: string): never {
    throw new Error(`The checkpoints runtime part doesn't use the settings' ${member}.`);
  }
}
