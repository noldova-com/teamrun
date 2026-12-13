/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { ArgumentException } from "@noldova/context.exceptions";
import { JsonReader, type JsonObject } from "@noldova/context.json";

import { AbilityPlatform } from "../enums/ability-platform.js";
import { ProviderAbility } from "../enums/provider-ability.js";
import { Resources } from "../resources.js";
import { AbilityCell } from "./ability-cell.js";

export class ProviderAbilities {
  public static readonly names: Readonly<Record<ProviderAbility, string>> = {
    [ProviderAbility.RunTurn]: Resources.abilityRunTurnName,
    [ProviderAbility.Resume]: Resources.abilityResumeName,
    [ProviderAbility.Fork]: Resources.abilityForkName,
    [ProviderAbility.Compact]: Resources.abilityCompactName,
    [ProviderAbility.AutoCompact]: Resources.abilityAutoCompactName,
    [ProviderAbility.Images]: Resources.abilityImagesName,
    [ProviderAbility.Files]: Resources.abilityFilesName,
    [ProviderAbility.ExtraFolders]: Resources.abilityExtraFoldersName,
    [ProviderAbility.SteerTurn]: Resources.abilitySteerTurnName,
    [ProviderAbility.ChatTitle]: Resources.abilityChatTitleName,
    [ProviderAbility.ChooseModel]: Resources.abilityChooseModelName,
    [ProviderAbility.ChooseEffort]: Resources.abilityChooseEffortName,
    [ProviderAbility.ChooseSpeed]: Resources.abilityChooseSpeedName,
    [ProviderAbility.ChooseContext]: Resources.abilityChooseContextName,
    [ProviderAbility.PlanMode]: Resources.abilityPlanModeName,
    [ProviderAbility.ReadOnlyMode]: Resources.abilityReadOnlyModeName,
    [ProviderAbility.UnrestrictedMode]: Resources.abilityUnrestrictedModeName,
    [ProviderAbility.PermissionCards]: Resources.abilityPermissionCardsName,
    [ProviderAbility.ApprovedTools]: Resources.abilityApprovedToolsName,
    [ProviderAbility.Questions]: Resources.abilityQuestionsName,
    [ProviderAbility.PlanChecklist]: Resources.abilityPlanChecklistName,
    [ProviderAbility.ReplyUsage]: Resources.abilityReplyUsageName,
    [ProviderAbility.PlanLimits]: Resources.abilityPlanLimitsName,
    [ProviderAbility.SubAgentRows]: Resources.abilitySubAgentRowsName,
    [ProviderAbility.BackgroundSubAgents]: Resources.abilityBackgroundSubAgentsName,
    [ProviderAbility.StopSubAgent]: Resources.abilityStopSubAgentName,
    [ProviderAbility.BackgroundCommands]: Resources.abilityBackgroundCommandsName,
    [ProviderAbility.MoveCommand]: Resources.abilityMoveCommandName,
    [ProviderAbility.Explorer]: Resources.abilityExplorerName,
    [ProviderAbility.GeneratedImages]: Resources.abilityGeneratedImagesName,
    [ProviderAbility.TeamRunTools]: Resources.abilityTeamRunToolsName,
    [ProviderAbility.SharedStdioServers]: Resources.abilitySharedStdioServersName,
    [ProviderAbility.SharedHttpServers]: Resources.abilitySharedHttpServersName,
    [ProviderAbility.OwnServersSwitch]: Resources.abilityOwnServersSwitchName,
    [ProviderAbility.OwnServersList]: Resources.abilityOwnServersListName,
    [ProviderAbility.SignIn]: Resources.abilitySignInName,
    [ProviderAbility.SignOut]: Resources.abilitySignOutName,
    [ProviderAbility.SeveralAccounts]: Resources.abilitySeveralAccountsName,
    [ProviderAbility.Account]: Resources.abilityAccountName,
    [ProviderAbility.Install]: Resources.abilityInstallName,
    [ProviderAbility.CompactCommand]: Resources.abilityCompactCommandName,
    [ProviderAbility.ListedCommands]: Resources.abilityListedCommandsName,
    [ProviderAbility.BuiltInCommands]: Resources.abilityBuiltInCommandsName,
    [ProviderAbility.CustomCommands]: Resources.abilityCustomCommandsName,
    [ProviderAbility.LogoutCommand]: Resources.abilityLogoutCommandName
  };

  public static readonly commands: readonly ProviderAbility[] = [ProviderAbility.CompactCommand, ProviderAbility.ListedCommands, ProviderAbility.BuiltInCommands, ProviderAbility.CustomCommands, ProviderAbility.LogoutCommand];

  private static readonly nodePlatforms: ReadonlyMap<string, AbilityPlatform> = new Map([[Resources.nodeMacPlatform, AbilityPlatform.Mac],
    [Resources.nodeLinuxPlatform, AbilityPlatform.Linux], [Resources.nodeWindowsPlatform, AbilityPlatform.Windows]]);

  public readonly cells: Readonly<Record<ProviderAbility, AbilityCell>>;
  public readonly platform: AbilityPlatform | null;

  public constructor(cells: Readonly<Record<ProviderAbility, AbilityCell>>, platform: AbilityPlatform | null = null) {
    for (const ability of Object.values(ProviderAbility))
      if (!(cells[ability] instanceof AbilityCell))
        throw new ArgumentException(Resources.formatAbilityMissing(ability), Resources.cellsField);
    if (Object.keys(cells).length !== Object.values(ProviderAbility).length)
      throw new ArgumentException(Resources.unknownAbility, Resources.cellsField);
    if (!Object.isNull(platform) && !Object.values(AbilityPlatform).includes(platform))
      throw new ArgumentException(Resources.invalidAbilityPlatform, Resources.abilityPlatformField);

    this.cells = Object.freeze({ ...cells });
    this.platform = platform;
  }

  public cellOf(ability: ProviderAbility): AbilityCell {
    return this.cells[ability].on(this.platform);
  }

  public forPlatform(platform: string): ProviderAbilities {
    return new ProviderAbilities(this.cells, ProviderAbilities.nodePlatforms.get(platform) ?? null);
  }

  public static fromJson(value: unknown, path?: string): ProviderAbilities {
    return ProviderAbilities.fromReader(JsonReader.fromValue(value, path));
  }

  public static fromReader(reader: JsonReader): ProviderAbilities {
    const cells = reader.readObject(Resources.cellsField);
    return new ProviderAbilities(Object.fromEntries(Object.keys(cells.toJson()).map(t => {
      const cell = cells.readObject(t);
      return [t, AbilityCell.fromReader(cell)];
    })) as Record<ProviderAbility, AbilityCell>,
    reader.hasField(Resources.abilityPlatformField) && !Object.isNull(reader.readNullableString(Resources.abilityPlatformField))
      ? reader.readOneOf(Resources.abilityPlatformField, Object.values(AbilityPlatform)) : null);
  }

  public toJson(): JsonObject {
    return {
      [Resources.cellsField]: Object.fromEntries(Object.values(ProviderAbility).map(t => [t, this.cells[t].toJson()])),
      [Resources.abilityPlatformField]: this.platform
    };
  }
}
