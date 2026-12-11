/**
 * @license
 * Copyright (c) Noldova.
 *
 * This source code is licensed under the license found in the
 * LICENSE file in the root directory of this source tree.
 */

export const AntigravitySessionModesRecording: {
  readonly source: string;
  readonly sessionNew: {
    readonly models: { readonly availableModels: readonly { readonly modelId: string; readonly name: string }[]; readonly currentModelId: string };
    readonly modes: { readonly currentModeId: string; readonly availableModes: readonly { readonly id: string; readonly name: string; readonly description: string }[] };
    readonly configOptions: readonly [
      { readonly id: string; readonly name: string; readonly category: string; readonly type: string; readonly currentValue: string;
        readonly options: readonly { readonly value: string; readonly name: string; readonly description?: string }[] },
      { readonly id: string; readonly name: string; readonly category: string; readonly type: string; readonly currentValue: string;
        readonly options: readonly { readonly value: string; readonly name: string; readonly description?: string }[] },
      { readonly id: string; readonly name: string; readonly category: string; readonly type: string; readonly currentValue: string;
        readonly options: readonly { readonly value: string; readonly name: string; readonly description?: string }[] }
    ];
  };
} = {
  "source": "Google's Antigravity CLI 1.5.28 (agy acp) on macOS x64, live: the session/new result of a session started with no prompt, after a Google sign-in, recorded 2026-12-11; its sessionId and _meta.antigravity tier left out",
  "sessionNew": {
    "models": {
      "availableModels": [
        {
          "modelId": "gemini-4-hydrogen-high",
          "name": "Gemini 4 Hydrogen (High)"
        },
        {
          "modelId": "gemini-4-hydrogen-xhigh",
          "name": "Gemini 4 Hydrogen (XHigh)"
        },
        {
          "modelId": "gemini-4-hydrogen-medium",
          "name": "Gemini 4 Hydrogen (Medium)"
        },
        {
          "modelId": "gemini-4-hydrogen-low",
          "name": "Gemini 4 Hydrogen (Low)"
        }
      ],
      "currentModelId": "gemini-4-hydrogen-high"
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
        "currentValue": "gemini-4-hydrogen",
        "options": [
          {
            "value": "gemini-4-hydrogen",
            "name": "Gemini 4 Hydrogen"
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
    ]
  }
};
