/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { Component, DestroyRef, type OutputEmitterRef, type Signal, type WritableSignal, computed, inject, output, signal } from "@angular/core";

import "@noldova/context.core";
import { type IWindowPartContext, WindowPartTokens } from "@noldova/desktop.window";
import { IconButtonComponent, TooltipDirective } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import type { ICopiedLine } from "../../interfaces/i-copied-line";
import { CopiedPart } from "../../models/copied-part";
import { ChatStoreService } from "../../services/chat-store.service";

@Component({
  selector: "nol-teamrun-checkpoint-note",
  imports: [IconButtonComponent, TooltipDirective],
  host: { "role": "note", "[attr.aria-labelledby]": "titleId" },
  templateUrl: "./checkpoint-note.component.html",
  styleUrl: "./checkpoint-note.component.css"
})
export class CheckpointNoteComponent implements ICopiedLine {
  private static nextId: number = 0;
  private readonly context: IWindowPartContext = inject(WindowPartTokens.context);
  private readonly store: ChatStoreService = inject(ChatStoreService);

  protected readonly resources: typeof Resources = Resources;
  protected readonly titleId: string = `nol-teamrun-checkpoint-note-${CheckpointNoteComponent.nextId++}`;
  protected readonly followsIgnoreFiles: WritableSignal<boolean> = signal(this.context.readSetting(Resources.followIgnoreFilesSetting) === true);

  public readonly dismissed: OutputEmitterRef<void> = output<void>();
  public readonly copiedParts: Signal<readonly CopiedPart[]> = computed(() => [CopiedPart.words(Resources.checkpointTooLargeTitle),
    ...Resources.checkpointTooLargePoints.map(t => CopiedPart.words(t)),
    ...this.followsIgnoreFiles() ? [] : [CopiedPart.words(Resources.followIgnoreFilesHint)]]);

  public constructor() {
    inject(DestroyRef).onDestroy(this.context.onSettingChanged(Resources.followIgnoreFilesSetting, t => this.followsIgnoreFiles.set(t === true)));
  }

  protected openSetting(): Promise<void> {
    return this.store.openSettings(Resources.checkpointsSettingsPage);
  }
}
