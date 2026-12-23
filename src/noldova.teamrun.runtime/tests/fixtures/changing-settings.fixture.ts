/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonValue } from "@noldova/context.json";
import type { SettingChange, SettingScope } from "@noldova/desktop.protocol";
import type { IModuleSettings } from "@noldova/desktop.runtime";

export class ChangingSettings implements IModuleSettings {
  public readonly isDeviceKnown: boolean = true;
  public readonly reads: string[] = [];
  public value: JsonValue;

  public constructor(value: JsonValue) {
    this.value = value;
  }

  public read(name: string, _scope: SettingScope | null = null, _device: string | null = null): JsonValue {
    this.reads.push(name);
    return this.value;
  }

  public write(_name: string, _value: JsonValue, _scope: SettingScope | null = null, _device: string | null = null): void {
    ChangingSettings.unused("write");
  }

  public reset(_name: string, _scope: SettingScope | null = null, _device: string | null = null): void {
    ChangingSettings.unused("reset");
  }

  public onChanged(_name: string, _listener: (change: SettingChange) => void): void {
    ChangingSettings.unused("onChanged");
  }

  public onDeviceKnown(_listener: () => void): void {
    ChangingSettings.unused("onDeviceKnown");
  }

  public setScopeParent(_scope: SettingScope, _parent: SettingScope | null): void {
    ChangingSettings.unused("setScopeParent");
  }

  public removeScope(_scope: SettingScope): void {
    ChangingSettings.unused("removeScope");
  }

  public savedAsync(): Promise<void> {
    return ChangingSettings.unused("savedAsync");
  }

  private static unused(member: string): never {
    throw new Error(`The fake settings only read, so nothing calls their ${member}.`);
  }
}
