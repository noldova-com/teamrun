/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Writable } from "node:stream";

import "@noldova/context.core";

import type { RepositoryFiles } from "../repository/repository-files.ts";
import type { ICheck } from "./interfaces/i-check.ts";

export class MessageReadCheck implements ICheck {
  private static readonly CORE: string = "src/noldova.teamrun.core/src/";
  private static readonly STATEMENTS: string = `${MessageReadCheck.CORE}resources.ts`;
  private static readonly TABLE: string = `${MessageReadCheck.CORE}services/messages/message-table.ts`;
  private static readonly SOURCE: RegExp = /^src\/[^/]+\/src\/.*(?<!\.d)\.ts$/;
  private static readonly SQL: RegExp = /\b(?:FROM|JOIN|INTO|UPDATE)\s+(?:(?:\\?["'`[])?\w+(?:\\?["'`\]])?\s*\.\s*)?(?:\\?["'`[])?messages\b(?!\.)/i;
  private static readonly MEMBERS: RegExp = /\n {2}(?=(?:public|private) static )/;
  private static readonly MEMBER_NAME: RegExp = /^(?:public|private) static (?:readonly )?(\w+)/;
  private static readonly QUERY: RegExp = /\bMessageQuery(?:\.ofPage)?\(/g;
  private static readonly LINE_SEPARATOR: string = "\n";
  private static readonly ALLOWED: ReadonlyMap<string, readonly string[]> = new Map([
    ["models/message-reach.ts", ["selectUnjoinedReplies", "selectUnjoinedRepliesByChat"]],
    ["models/migrations/held-replies-migration.ts", ["moveHeldReplies"]],
    ["models/migrations/listed-approvals-index-migration.ts", ["fillApprovalChats"]],
    ["models/migrations/message-contents-migration.ts", ["oweCompaction"]],
    ["models/migrations/message-facts-migration.ts", ["joinAllOpenReplySteps", "fillMessageFacts"]],
    ["models/migrations/message-text-migration.ts", ["createMessageText"]],
    ["services/database-context.ts", ["selectVacuumInputs", "selectMessageRowidGaps"]],
    ["services/message-change-cut.ts", ["selectMessageChangeStepRows", "selectCopiedMessages"]],
    ["services/message-compaction.ts", ["selectCompactionStepRows", "selectCompactedMessages", "compactMessage"]],
    ["services/messages/backup-contents.ts", ["selectOneMessageJson"]],
    ["services/messages/message-shortening.ts", ["selectUnshortenedMessage", "selectSameMessage", "compactMessage"]],
    ["services/messages/missing-values.ts", ["selectMessageJson"]],
    ["services/search-index-rebuild.ts", ["selectIndexStepRows", "indexMessageTextRange"]],
    ["services/space/space-mover.ts", ["selectAnyOpenReply"]],
    ["src/noldova.teamrun.runtime/src/services/large-database/large-database-seeder.ts", ["oweCompaction"]]
  ]);

  private readonly root: string;
  private readonly files: RepositoryFiles;

  public readonly title: string = "Message reads";

  public constructor(root: string, files: RepositoryFiles) {
    this.root = root;
    this.files = files;
  }

  public async runAsync(output: Writable): Promise<boolean> {
    const sources = (await this.files.listAsync()).filter(t => MessageReadCheck.SOURCE.test(t));
    const statements = sources.includes(MessageReadCheck.STATEMENTS) ? MessageReadCheck.findStatements(await this.readAsync(MessageReadCheck.STATEMENTS)) : [];
    if (statements.length === 0) {
      output.write(`Found no statement on the messages table in ${MessageReadCheck.STATEMENTS}, so the check read nothing.\n`);
      return false;
    }
    const findings: string[] = [];
    for (const file of sources.filter(t => t !== MessageReadCheck.STATEMENTS && t !== MessageReadCheck.TABLE)) {
      const text = MessageReadCheck.blankQueries(await this.readAsync(file));
      const allowed = MessageReadCheck.ALLOWED.get(file.replace(MessageReadCheck.CORE, "")) ?? [];
      const used = statements.filter(t => !allowed.includes(t));
      const found = new RegExp(`Resources\\.(?:${used.join("|")})\\b`);
      for (const [index, line] of text.split(MessageReadCheck.LINE_SEPARATOR).entries())
        if (found.test(line) || MessageReadCheck.SQL.test(line))
          findings.push(`${file}:${index + 1}: reads or writes the messages table outside MessageTable; pass it a MessageQuery with its reach, as ARCHITECTURE.md says.`);
    }

    for (const finding of findings)
      output.write(`${finding}\n`);
    output.write(`Checked ${sources.length} source files for ${statements.length} statements on the messages table.\n`);
    return findings.length === 0;
  }

  private async readAsync(file: string): Promise<string> {
    return (await readFile(path.join(this.root, file), "utf8")).replaceAll("\r\n", MessageReadCheck.LINE_SEPARATOR);
  }

  private static findStatements(text: string): readonly string[] {
    const members = new Map<string, string>();
    for (const member of text.split(MessageReadCheck.MEMBERS)) {
      const name = MessageReadCheck.MEMBER_NAME.exec(member)?.[1];
      if (!Object.isUndefined(name))
        members.set(name, member);
    }
    const statements = new Set<string>([...members].filter(([, member]) => MessageReadCheck.SQL.test(member)).map(([name]) => name));
    for (const statement of statements)
      for (const [name, member] of members)
        if (new RegExp(`Resources\\.${statement}\\b`).test(member))
          statements.add(name);
    return [...statements].sort();
  }

  private static blankQueries(text: string): string {
    let blanked = text;
    for (const match of text.matchAll(MessageReadCheck.QUERY)) {
      const start = match.index + match[0].length;
      const end = MessageReadCheck.findEnd(text, start);
      blanked = blanked.slice(0, start) + text.slice(start, end).replace(/[^\n]/g, " ") + blanked.slice(end);
    }
    return blanked;
  }

  private static findEnd(text: string, start: number): number {
    let depth = 1;
    let index = start;
    for (; index < text.length && depth > 0; index++)
      depth += text[index] === "(" ? 1 : text[index] === ")" ? -1 : 0;
    return index;
  }
}
