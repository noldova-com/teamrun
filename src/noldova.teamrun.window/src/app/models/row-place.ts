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

import type { HeaderGroups } from "./header-groups";
import type { NameFolds } from "./name-folds";
import type { NoteRows } from "./note-rows";
import type { ReplyGroups } from "./reply-groups";
import type { ReplyPart } from "./reply-part";
import type { ReplySection } from "./reply-section";
import type { SourceRows } from "./source-rows";

export class RowPlace {
  public readonly groups: Signal<ReplyGroups | null>;
  public readonly headerGroups: Signal<HeaderGroups | null>;
  public readonly nameFolds: Signal<NameFolds | null>;
  public readonly rows: Signal<SourceRows | null>;
  public readonly noteRows: Signal<NoteRows | null>;
  public readonly isReaderAtEnd: Signal<boolean>;
  public readonly section: ReplySection | null;
  public readonly sectionFolds: NameFolds | null;
  public readonly ownerRows: SourceRows | null;
  public readonly joinedGroup: ReplyPart | null;
  public readonly replyRow: number | null;

  public constructor(groups: Signal<ReplyGroups | null>, headerGroups: Signal<HeaderGroups | null>, nameFolds: Signal<NameFolds | null>, rows: Signal<SourceRows | null>,
    noteRows: Signal<NoteRows | null>, isReaderAtEnd: Signal<boolean>, section: ReplySection | null = null, sectionFolds: NameFolds | null = null,
    ownerRows: SourceRows | null = null, joinedGroup: ReplyPart | null = null, replyRow: number | null = null) {
    this.groups = groups;
    this.headerGroups = headerGroups;
    this.nameFolds = nameFolds;
    this.rows = rows;
    this.noteRows = noteRows;
    this.isReaderAtEnd = isReaderAtEnd;
    this.section = section;
    this.sectionFolds = sectionFolds;
    this.ownerRows = ownerRows;
    this.joinedGroup = joinedGroup;
    this.replyRow = replyRow;
  }

  public ofSection(section: ReplySection, joinedGroup: ReplyPart | null): RowPlace {
    return new RowPlace(signal(null), signal(null), signal(null), signal(null), signal(null), this.isReaderAtEnd, section, this.nameFolds(), this.rows(), joinedGroup);
  }

  public ofSteer(reply: Message): RowPlace {
    return new RowPlace(signal(null), signal(null), signal(null), signal(null), signal(null), this.isReaderAtEnd, null, null, null, null, reply.sequence);
  }
}
