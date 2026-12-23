/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import "@noldova/context.core";
import { JsonReader, type JsonValue } from "@noldova/context.json";
import { QualifiedName, SettingChange, SettingKey, type SettingScope } from "@noldova/desktop.protocol";
import { ChangesNotSavedException, type IModuleSettings } from "@noldova/desktop.runtime";

import { SettingDeclaration } from "./setting-declaration.fixture.js";

export class DeclaredSettings implements IModuleSettings {
  private static readonly DEVICE_LOCALITY: string = "Device";
  private static readonly SHARED_DEVICE: string = "";
  private static readonly UPDATE_CHECKS: SettingDeclaration = new SettingDeclaration("desktop.updateChecks", "Automatic", DeclaredSettings.DEVICE_LOCALITY);

  private static readonly FORMATS: readonly SettingDeclaration[] = [
    new SettingDeclaration("desktop.timeFormat", "h:mm a", "User"), new SettingDeclaration("desktop.dateTimeFormat", "MMM d, yyyy, h:mm a", "User")];

  public readonly device: string;
  public readonly isDeviceKnown: boolean = true;
  public saving: Promise<string | null> = Promise.resolve(null);
  private readonly declarations: ReadonlyMap<string, SettingDeclaration>;
  private readonly values: Map<string, JsonValue> = new Map();
  private readonly saved: Map<string, JsonValue> = new Map();
  private readonly saves: Map<string, Promise<string | null>> = new Map();
  private readonly listeners: Map<string, ((change: SettingChange) => void)[]> = new Map();

  public constructor(device: string = "device-1") {
    const file = join(dirname(fileURLToPath(import.meta.resolve("@noldova/teamrun/package.json"))), "settings.json");
    const declared = JsonReader.parse(readFileSync(file, "utf8"), file).readObjectArray("settings").map(t => SettingDeclaration.fromJson(t));
    this.device = device;
    this.declarations = new Map([...declared, DeclaredSettings.UPDATE_CHECKS, ...DeclaredSettings.FORMATS].map(t => [t.name, t]));
  }

  public read(name: string, _scope: SettingScope | null = null, device: string | null = null): JsonValue {
    const declaration = this.declare(name);
    if (declaration.locality === DeclaredSettings.DEVICE_LOCALITY && Object.isNull(device))
      return declaration.defaultValue;

    const value = this.values.get(this.keyOf(name, device));
    return Object.isUndefined(value) ? declaration.defaultValue : value;
  }

  public write(name: string, value: JsonValue, _scope: SettingScope | null = null, device: string | null = null): void {
    const declaration = this.declare(name);
    if (declaration.locality === DeclaredSettings.DEVICE_LOCALITY && Object.isNull(device))
      throw new Error(`${name} is a device setting given no device.`);
    if (declaration.refuses(value))
      throw new Error(`${name} takes ${declaration.minimum} to ${declaration.maximum}, not ${value}.`);

    this.values.set(this.keyOf(name, device), value);
    this.save(name, device);
    this.notify(name, device);
  }

  public writeFromWindow(name: string, value: JsonValue): void {
    this.write(name, value, null, this.declare(name).locality === DeclaredSettings.DEVICE_LOCALITY ? this.device : null);
  }

  public readAsWindow(name: string): JsonValue {
    return this.read(name, null, this.declare(name).locality === DeclaredSettings.DEVICE_LOCALITY ? this.device : null);
  }

  public reset(name: string, _scope: SettingScope | null = null, device: string | null = null): void {
    this.values.delete(this.keyOf(name, device));
    this.save(name, device);
  }

  public onChanged(name: string, listener: (change: SettingChange) => void): void {
    this.listeners.set(name, [...this.listeners.get(name) ?? [], listener]);
  }

  public onDeviceKnown(_listener: () => void): void {
    throw new Error("The fixture knows its device from the start.");
  }

  public setScopeParent(_scope: SettingScope, _parent: SettingScope | null): void {
    throw new Error("The fixture keeps no scopes.");
  }

  public removeScope(_scope: SettingScope): void {
    throw new Error("The fixture keeps no scopes.");
  }

  public async savedAsync(): Promise<void> {
    for (const saving of [...this.saves.values()]) {
      const failure = await saving;
      if (!Object.isNull(failure))
        throw new ChangesNotSavedException(failure);
    }
  }

  private save(name: string, device: string | null): void {
    const key = this.keyOf(name, device);
    const value = this.values.get(key);
    const ended = this.saving.then(failure => {
      if (Object.isNull(failure))
        DeclaredSettings.keep(this.saved, key, value);
      else if (this.saves.get(key) === ended) {
        DeclaredSettings.keep(this.values, key, this.saved.get(key));
        this.notify(name, device);
      }
      return failure;
    });
    this.saves.set(key, ended);
  }

  private notify(name: string, device: string | null): void {
    for (const listener of this.listeners.get(name) ?? [])
      listener(new SettingChange(new SettingKey(QualifiedName.parse(name), null, device), this.read(name, null, device), this.values.has(this.keyOf(name, device))));
  }

  private static keep(values: Map<string, JsonValue>, key: string, value: JsonValue | undefined): void {
    if (Object.isUndefined(value))
      values.delete(key);
    else
      values.set(key, value);
  }

  private declare(name: string): SettingDeclaration {
    const declaration = this.declarations.get(name);
    if (Object.isUndefined(declaration))
      throw new Error(`No setting ${name} is declared.`);

    return declaration;
  }

  private keyOf(name: string, device: string | null): string {
    return `${name}\u0000${this.declare(name).locality === DeclaredSettings.DEVICE_LOCALITY ? device : DeclaredSettings.SHARED_DEVICE}`;
  }
}
