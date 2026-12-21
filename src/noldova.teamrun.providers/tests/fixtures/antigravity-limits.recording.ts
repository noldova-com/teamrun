/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

import type { JsonObject } from "@noldova/context.json";

export class AntigravityLimitsRecording {
  public static readonly source: string = "Antigravity CLI 1.6.1 (agy acp and agy usage --json, macOS, x64), live, recorded 2026-12-19: session/new; a turn after the"
    + " Gemini models' five-hour limit was used up; a turn of a model with room, asked to answer with the limit's words; and agy usage --json; the session ids replaced";
  public static readonly sessionNew: JsonObject = {
    "sessionId": "session",
    "models": {
      "availableModels": [
        {
          "modelId": "gemini-4-neon-high",
          "name": "Gemini Neon (High)"
        },
        {
          "modelId": "gemini-4-neon-xhigh",
          "name": "Gemini Neon (XHigh)"
        },
        {
          "modelId": "gemini-4-neon-medium",
          "name": "Gemini Neon (Medium)"
        },
        {
          "modelId": "gemini-4-neon-low",
          "name": "Gemini Neon (Low)"
        },
        {
          "modelId": "gemini-4-carbon-medium",
          "name": "Gemini Carbon (Medium)"
        },
        {
          "modelId": "gemini-4-carbon-high",
          "name": "Gemini Carbon (High)"
        },
        {
          "modelId": "gemini-4-carbon-low",
          "name": "Gemini Carbon (Low)"
        },
        {
          "modelId": "gemini-helium-high",
          "name": "Gemini Helium (High)"
        },
        {
          "modelId": "gemini-helium-xhigh",
          "name": "Gemini Helium (XHigh)"
        },
        {
          "modelId": "gemini-helium-medium",
          "name": "Gemini Helium (Medium)"
        },
        {
          "modelId": "gemini-helium-low",
          "name": "Gemini Helium (Low)"
        },
        {
          "modelId": "gemini-4-hydrogen-high",
          "name": "Gemini Hydrogen (High)"
        },
        {
          "modelId": "gemini-4-hydrogen-xhigh",
          "name": "Gemini Hydrogen (XHigh)"
        },
        {
          "modelId": "gemini-4-hydrogen-medium",
          "name": "Gemini Hydrogen (Medium)"
        },
        {
          "modelId": "gemini-4-hydrogen-low",
          "name": "Gemini Hydrogen (Low)"
        },
        {
          "modelId": "gemini-pro-orchestrator-neon",
          "name": "Orchestrator (Neon)"
        },
        {
          "modelId": "gemini-pro-orchestrator",
          "name": "Orchestrator (Carbon)"
        },
        {
          "modelId": "claude-opus-5-5-low",
          "name": "Claude Opus 5.5 (Low)"
        },
        {
          "modelId": "claude-opus-5-5-medium",
          "name": "Claude Opus 5.5 (Medium)"
        },
        {
          "modelId": "claude-opus-5-5-high",
          "name": "Claude Opus 5.5 (High)"
        },
        {
          "modelId": "claude-sonnet-5-5-low",
          "name": "Claude Sonnet 5.5 (Low)"
        },
        {
          "modelId": "claude-sonnet-5-5-medium",
          "name": "Claude Sonnet 5.5 (Medium)"
        },
        {
          "modelId": "claude-sonnet-5-5-high",
          "name": "Claude Sonnet 5.5 (High)"
        }
      ],
      "currentModelId": "gemini-4-neon-high"
    },
    "modes": {
      "currentModeId": "default",
      "availableModes": [
        {
          "id": "default",
          "name": "Default",
          "description": "Ask before edits and commands, per your permission settings."
        },
        {
          "id": "accept-edits",
          "name": "Accept edits",
          "description": "Approve file edits in the workspace without asking."
        },
        {
          "id": "auto",
          "name": "Auto",
          "description": "Approve edits and safe commands; ask before irreversible actions."
        },
        {
          "id": "plan",
          "name": "Plan",
          "description": "Plan carefully before executing a task."
        }
      ]
    },
    "configOptions": [
      {
        "id": "model",
        "name": "Model",
        "category": "model",
        "type": "select",
        "currentValue": "gemini-4-neon",
        "options": [
          {
            "value": "gemini-4-neon",
            "name": "Gemini Neon"
          },
          {
            "value": "gemini-4-carbon",
            "name": "Gemini Carbon"
          },
          {
            "value": "gemini-helium",
            "name": "Gemini Helium"
          },
          {
            "value": "gemini-4-hydrogen",
            "name": "Gemini Hydrogen"
          },
          {
            "value": "gemini-pro-orchestrator-neon",
            "name": "Orchestrator (Neon)"
          },
          {
            "value": "gemini-pro-orchestrator",
            "name": "Orchestrator (Carbon)"
          },
          {
            "value": "claude-opus-5-5",
            "name": "Claude Opus 5.5"
          },
          {
            "value": "claude-sonnet-5-5",
            "name": "Claude Sonnet 5.5"
          }
        ]
      },
      {
        "id": "thought_level",
        "name": "Thinking Level",
        "category": "thought_level",
        "type": "select",
        "currentValue": "high",
        "options": [
          {
            "value": "low",
            "name": "Low"
          },
          {
            "value": "medium",
            "name": "Medium"
          },
          {
            "value": "high",
            "name": "High"
          },
          {
            "value": "xhigh",
            "name": "Extra"
          }
        ]
      },
      {
        "id": "mode",
        "name": "Mode",
        "category": "mode",
        "type": "select",
        "currentValue": "default",
        "options": [
          {
            "value": "default",
            "name": "Default",
            "description": "Ask before edits and commands, per your permission settings."
          },
          {
            "value": "accept-edits",
            "name": "Accept edits",
            "description": "Approve file edits in the workspace without asking."
          },
          {
            "value": "auto",
            "name": "Auto",
            "description": "Approve edits and safe commands; ask before irreversible actions."
          },
          {
            "value": "plan",
            "name": "Plan",
            "description": "Plan carefully before executing a task."
          }
        ]
      }
    ],
    "_meta": {
      "antigravity": {
        "tier": {
          "name": "Google AI Pro",
          "id": "g1-pro-tier",
          "upgradeUri": "https://antigravity.google/g1-upgrade"
        }
      }
    }
  };
  public static readonly usedUpUpdates: readonly JsonObject[] = [
    {
      "sessionUpdate": "agent_message_chunk",
      "content": {
        "type": "text",
        "text": "\n\u26a0 Individual quota reached. Please upgrade your subscription to increase your limits. Resets in 3h20m50s.\n"
      },
      "messageId": "step-1"
    }
  ];
  public static readonly usedUpAnswer: JsonObject = {
    "stopReason": "end_turn"
  };
  public static readonly quotedUpdates: readonly JsonObject[] = [
    {
      "sessionUpdate": "agent_message_chunk",
      "content": {
        "type": "text",
        "text": "\u26a0 Individual qu"
      },
      "messageId": "step-1"
    },
    {
      "sessionUpdate": "agent_message_chunk",
      "content": {
        "type": "text",
        "text": "ota reached. Please upg"
      },
      "messageId": "step-1"
    },
    {
      "sessionUpdate": "agent_message_chunk",
      "content": {
        "type": "text",
        "text": "rade your subscription to incre"
      },
      "messageId": "step-1"
    },
    {
      "sessionUpdate": "agent_message_chunk",
      "content": {
        "type": "text",
        "text": "ase your limits. Resets"
      },
      "messageId": "step-1"
    },
    {
      "sessionUpdate": "agent_message_chunk",
      "content": {
        "type": "text",
        "text": " in 3h43m59s"
      },
      "messageId": "step-1"
    },
    {
      "sessionUpdate": "agent_message_chunk",
      "content": {
        "type": "text",
        "text": "."
      },
      "messageId": "step-1"
    }
  ];
  public static readonly quotedAnswer: JsonObject = {
    "stopReason": "end_turn",
    "usage": {
      "inputTokens": 5883,
      "outputTokens": 43,
      "cachedReadTokens": 9672,
      "cachedWriteTokens": 0,
      "thoughtTokens": 0,
      "totalTokens": 15598
    }
  };
  public static readonly usage: JsonObject = {
    "conversation_id": "",
    "status": "SUCCESS",
    "response": "Gemini Models\tWeekly Limit Remaining\t75%\t2026-12-25T19:04:27Z\nGemini Models\tFive Hour Limit Remaining\t0%\t2026-12-19T22:03:27Z\nClaude and GPT models\tWeekly Limit Remaining\t100%\t\nClaude and GPT models\tFive Hour Limit Remaining\t100%\t\n",
    "duration_seconds": 0,
    "num_turns": 0,
    "usage": {
      "input_tokens": 0,
      "output_tokens": 0,
      "thinking_tokens": 0,
      "cache_read_tokens": 0,
      "total_tokens": 0
    },
    "command": {
      "name": "usage",
      "data": {
        "description": "Within each group, models share a weekly limit and a 5-hour limit. Quota is consumed proportionally to the cost of the tokens. Thus, limits will last longer with shorter tasks or using more cost-effective models. The 5-hour limit smooths out aggregate demand to fairly distribute global capacity across all users, while your weekly limit is tied directly to your individual tier.",
        "groups": [
          {
            "name": "Gemini Models",
            "description": "Models within this group: Gemini Neon, Gemini Carbon, Gemini Helium, Gemini Hydrogen, Orchestrator (Neon), Orchestrator (Carbon)",
            "buckets": [
              {
                "id": "gemini-weekly",
                "name": "Weekly Limit Remaining",
                "description": "You have hit your 5-hour limit, so the weekly limit does not currently apply. Your 5-hour limit will refresh in 3 hours, 21 minutes.",
                "window": "weekly",
                "remaining_fraction": 0.7526510953903198,
                "reset_time": "2026-12-25T19:04:27Z"
              },
              {
                "id": "gemini-5h",
                "name": "Five Hour Limit Remaining",
                "description": "You have hit your 5-hour limit, it will refresh in 3 hours, 21 minutes. If on a supported paid plan, you can use AI credits in the interim.",
                "window": "5h",
                "remaining_fraction": 0,
                "reset_time": "2026-12-19T22:03:27Z"
              }
            ]
          },
          {
            "name": "Claude and GPT models",
            "description": "Models within this group: Claude Opus 5.5, Claude Sonnet 5.5",
            "buckets": [
              {
                "id": "3p-weekly",
                "name": "Weekly Limit Remaining",
                "window": "weekly",
                "remaining_fraction": 1
              },
              {
                "id": "3p-5h",
                "name": "Five Hour Limit Remaining",
                "window": "5h",
                "remaining_fraction": 1
              }
            ]
          }
        ]
      }
    }
  };
}
