/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { ComponentFixture } from "@angular/core/testing";

import type { JsonValue } from "@noldova/context.json";
import type { MethodName } from "@noldova/teamrun.protocol";

import { PartReads } from "./part-reads.fixture";
import { RecordedRequest } from "./recorded-request.fixture";

export class OrganizationDrag<T> {
  public static readonly over: string = "nol-teamrun-organization-drop-over";
  public readonly asked: RecordedRequest[] = [];
  private readonly fixture: ComponentFixture<T>;

  public constructor(fixture: ComponentFixture<T>) {
    this.fixture = fixture;
  }

  public partOf(selector: string): HTMLElement {
    return PartReads.one(PartReads.elementOf(this.fixture.nativeElement), selector);
  }

  public isOver(selector: string): boolean {
    return this.partOf(selector).classList.contains(OrganizationDrag.over);
  }

  public fire(selector: string, type: string, data: DataTransfer): DragEvent {
    const event = new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: data });
    this.partOf(selector).dispatchEvent(event);
    return event;
  }

  public async dragAsync(from: string, to: string): Promise<boolean> {
    const data = new DataTransfer();
    this.fire(from, "dragstart", data);
    const taken = this.fire(to, "dragover", data).defaultPrevented;
    await this.fixture.whenStable();
    const highlighted = this.isOver(to);
    this.fire(to, "drop", data);
    this.fire(from, "dragend", data);
    await this.fixture.whenStable();
    return taken && highlighted && !this.isOver(to);
  }

  public record(method: MethodName, parameters: JsonValue): null {
    this.asked.push(new RecordedRequest(method, parameters));
    return null;
  }
}
