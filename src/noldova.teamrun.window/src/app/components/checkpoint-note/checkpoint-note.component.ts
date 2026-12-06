/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, DestroyRef, type OutputEmitterRef, type WritableSignal, inject, output, signal } from "@angular/core";

import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import { IconButtonComponent } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";

@Component({
  selector: "nol-teamrun-checkpoint-note",
  imports: [IconButtonComponent],
  host: { "role": "note", "[attr.aria-labelledby]": "titleId" },
  templateUrl: "./checkpoint-note.component.html",
  styleUrl: "./checkpoint-note.component.css"
})
export class CheckpointNoteComponent {
  private static nextId: number = 0;
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);

  protected readonly resources: typeof Resources = Resources;
  protected readonly titleId: string = `nol-teamrun-checkpoint-note-${CheckpointNoteComponent.nextId++}`;
  protected readonly followsIgnoreFiles: WritableSignal<boolean> = signal(this.context.readSetting(Resources.followIgnoreFilesSetting) === true);

  public readonly dismissed: OutputEmitterRef<void> = output<void>();

  public constructor() {
    inject(DestroyRef).onDestroy(this.context.onSettingChanged(Resources.followIgnoreFilesSetting, t => this.followsIgnoreFiles.set(t === true)));
  }

  protected openSetting(): void {
    void this.context.runCommandAsync(Resources.openSettingsCommand, { [Resources.settingsPageArgument]: Resources.checkpointsSettingsPage }).catch(() => undefined);
  }
}
