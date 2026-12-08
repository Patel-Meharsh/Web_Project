import base from "@cashflow/eslint-config";

/* Imported by apps/web for `AppType`, so these files must stay runtime-agnostic. */
const typeSurface = ["src/app.ts", "src/context.ts", "src/http.ts", "src/routes/**"];

export default [
  ...base,
  {
    files: typeSurface,
    rules: {
      "no-restricted-globals": [
        "error",
        {
          name: "process",
          message:
            "apps/web imports this file for AppType. Read config in src/env.ts and pass it in through createApp's dependencies.",
        },
      ],
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["node:*"],
              message:
                "apps/web imports this file for AppType. Put Node-only code behind a dependency created in src/index.ts (see storage.ts, sms.ts).",
            },
            {
              group: ["@supabase/*"],
              message:
                "Use the storage dependency from the app context; only src/storage.ts talks to Supabase.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/routes/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "CallExpression[callee.name='parseFloat'], CallExpression[callee.property.name='toFixed']",
          message:
            "Money is bigint minor units: parse strings with BigInt and do arithmetic with @cashflow/shared/money.",
        },
      ],
    },
  },
];
