/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { type Signal, signal } from "@angular/core";
import "@noldova/context.core";
import type { Message } from "@noldova/teamrun.protocol";

import type { HeaderGroups } from "../../models/header-groups";
import type { NameFolds } from "../../models/name-folds";
import type { NoteRows } from "../../models/note-rows";
import type { ReplyGroups } from "../../models/reply-groups";
import type { ReplyPart } from "../../models/reply-part";
import type { ReplySection } from "../../models/reply-section";
import type { RowPlace } from "../../models/row-place";
import type { SourceRows } from "../../models/source-rows";
import { MessageRowRules } from "./message-row-rules";

export abstract class PlacedMessageRow extends MessageRowRules {
  public readonly sourceMessage: Signal<Message>;
  public readonly joinedGroup: Signal<ReplyPart | null>;
  public readonly sectionFolds: Signal<NameFolds | null>;
  public readonly section: Signal<ReplySection | null>;
  public readonly groups: Signal<ReplyGroups | null>;
  public readonly headerGroups: Signal<HeaderGroups | null>;
  public readonly nameFolds: Signal<NameFolds | null>;
  public readonly rows: Signal<SourceRows | null>;
  public readonly noteRows: Signal<NoteRows | null>;
  public readonly flashStart: Signal<Date | null> = signal(null);
  public readonly flashedSteerId: Signal<string | null> = signal(null);
  public readonly ownerRows: Signal<SourceRows | null>;
  public readonly replyRow: Signal<number | null>;
  public readonly isReaderAtEnd: Signal<boolean>;
  protected readonly place: RowPlace;

  public constructor(message: Message, place: RowPlace) {
    super();
    this.sourceMessage = signal(message);
    this.place = place;
    this.joinedGroup = signal(place.joinedGroup);
    this.sectionFolds = signal(place.sectionFolds);
    this.section = signal(place.section);
    this.groups = place.groups;
    this.headerGroups = place.headerGroups;
    this.nameFolds = place.nameFolds;
    this.rows = place.rows;
    this.noteRows = place.noteRows;
    this.ownerRows = signal(place.ownerRows);
    this.replyRow = signal(place.replyRow);
    this.isReaderAtEnd = place.isReaderAtEnd;
  }
}
