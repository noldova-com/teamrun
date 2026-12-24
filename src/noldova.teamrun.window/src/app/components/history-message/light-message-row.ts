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
import type { SourceRows } from "../../models/source-rows";
import { MessageRowRules } from "./message-row-rules";

export class LightMessageRow extends MessageRowRules {
  public readonly sourceMessage: Signal<Message>;
  public readonly joinedGroup: Signal<ReplyPart | null> = signal(null);
  public readonly sectionFolds: Signal<NameFolds | null> = signal(null);
  public readonly section: Signal<ReplySection | null> = signal(null);
  public readonly groups: Signal<ReplyGroups | null>;
  public readonly headerGroups: Signal<HeaderGroups | null>;
  public readonly nameFolds: Signal<NameFolds | null>;
  public readonly rows: Signal<SourceRows | null>;
  public readonly noteRows: Signal<NoteRows | null>;
  public readonly flashStart: Signal<Date | null> = signal(null);
  public readonly flashedSteerId: Signal<string | null> = signal(null);
  public readonly ownerRows: Signal<SourceRows | null> = signal(null);
  public readonly replyRow: Signal<number | null> = signal(null);
  public readonly isReaderAtEnd: Signal<boolean>;

  public constructor(message: Message, groups: Signal<ReplyGroups | null>, headerGroups: Signal<HeaderGroups | null>, nameFolds: Signal<NameFolds | null>,
    rows: Signal<SourceRows | null>, noteRows: Signal<NoteRows | null>, isReaderAtEnd: Signal<boolean>) {
    super();
    this.sourceMessage = signal(message);
    this.groups = groups;
    this.headerGroups = headerGroups;
    this.nameFolds = nameFolds;
    this.rows = rows;
    this.noteRows = noteRows;
    this.isReaderAtEnd = isReaderAtEnd;
  }

  public get end(): string | null {
    return this.rowEnd();
  }
}
