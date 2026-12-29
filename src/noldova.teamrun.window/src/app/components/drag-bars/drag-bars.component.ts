/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  Component, computed, DestroyRef, effect, type ElementRef, inject, input, type InputSignal, type Signal, signal, untracked, viewChild, type WritableSignal
} from "@angular/core";

import "@noldova/context.core";
import type { VirtualListDrag } from "@noldova/ui.components.angular";

import { Resources } from "../../../resources";
import type { ConversationHistorySource } from "../../models/conversation-history-source";
import { DragBarsRoom } from "../../models/drag-bars-room";
import { DragBarsRow } from "../../models/drag-bars-row";
import { RowShapeReads } from "../../models/row-shape-reads";
import { ChatStoreService } from "../../services/chat-store.service";
import { ClockService } from "../../services/clock.service";
import { TimeFormatService } from "../../services/time-format.service";

@Component({
  selector: "nol-teamrun-drag-bars",
  host: { "aria-hidden": "true" },
  templateUrl: "./drag-bars.component.html",
  styleUrls: ["../column.css", "./drag-bars.component.css"]
})
export class DragBarsComponent {
  private readonly store: ChatStoreService = inject(ChatStoreService);
  private readonly clock: ClockService = inject(ClockService);
  private readonly times: TimeFormatService = inject(TimeFormatService);
  private readonly column: Signal<ElementRef<HTMLElement>> = viewChild.required<ElementRef<HTMLElement>>("column");
  private readonly room: WritableSignal<DragBarsRoom | null> = signal(null);
  private stopHide: (() => void) | null = null;

  public readonly chatId: InputSignal<string> = input.required<string>();
  public readonly source: InputSignal<ConversationHistorySource> = input.required<ConversationHistorySource>();
  public readonly drag: InputSignal<VirtualListDrag | null> = input.required<VirtualListDrag | null>();
  public readonly isOpening: InputSignal<boolean> = input.required<boolean>();

  private readonly reads: Signal<RowShapeReads> = computed(() => {
    const chatId = this.chatId();
    return new RowShapeReads(this.source(), (before, limit, abort) => this.store.readShapesAsync(chatId, before, limit, abort));
  });
  protected readonly bars: Signal<readonly DragBarsRow[] | null> = computed(() => {
    const [drag, room] = [this.drag(), this.room()];
    return Object.isNull(drag) || Object.isNull(room) ? null : drag.rows.map(t => DragBarsRow.of(t, this.source().shapeAt(t.index), room));
  });
  public readonly isShown: Signal<boolean> = computed(() => !Object.isNull(this.room()));
  protected readonly time: Signal<string | null> = computed(() => {
    const drag = this.drag();
    const first = drag?.isHeld === true ? drag.rows[0] : undefined;
    const at = Object.isUndefined(first) ? null : this.source().timeNear(first.index);
    return Object.isNull(at) ? null : this.times.dayAndTime(at, this.clock.now());
  });

  public constructor() {
    effect(onCleanup => {
      const reads = this.reads();
      onCleanup(() => reads.end());
    });
    effect(onCleanup => {
      const reads = this.reads();
      if (!this.isOpening())
        onCleanup(this.clock.after(Resources.shapesReadMilliseconds, () => void reads.readAllAsync()));
    });
    effect(() => {
      const missing = this.drag()?.rows.find(t => Object.isNull(this.source().shapeAt(t.index)));
      if (!Object.isUndefined(missing))
        void this.reads().askAsync(missing.index);
    });
    effect(() => {
      const drag = this.drag();
      untracked(() => this.follow(drag));
    });
    inject(DestroyRef).onDestroy(() => this.keep());
  }

  private follow(drag: VirtualListDrag | null): void {
    if (Object.isNull(drag))
      this.hide();
    else if (!drag.isDrawn) {
      this.keep();
      if (!drag.isRead && Object.isNull(this.room()))
        this.room.set(DragBarsRoom.of(this.column().nativeElement));
    }
    else if (!Object.isNull(this.room()))
      this.stopHide ??= this.clock.after(Resources.dragBarsRestMilliseconds, () => this.hide());
  }

  private hide(): void {
    this.keep();
    this.room.set(null);
  }

  private keep(): void {
    this.stopHide?.();
    this.stopHide = null;
  }
}
