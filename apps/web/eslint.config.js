import { readdirSync } from "node:fs";
import base from "@cashflow/eslint-config";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import globals from "globals";
import tseslint from "typescript-eslint";

/* Every folder under src/features gets the boundary rules, including ones added later. */
const FEATURES = readdirSync(`${import.meta.dirname}/src/features`, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name);

const noDirectData = {
  group: ["@supabase/*", "pg", "kysely"],
  message:
    "The web app never talks to the database or Supabase directly. Call the API through '@/shared/api' (architecture §4).",
};

const deepFeatureImport = (allowed) => ({
  group: [
    "@/features/*/**",
    ...(allowed ? [`!@/features/${allowed}/**`] : []),
    "**/features/*/**",
    ...(allowed ? [`!**/features/${allowed}/**`] : []),
  ],
  message: "Import another feature through its public index: '@/features/<name>'.",
});

const upwardImports = {
  group: ["@/app", "@/app/**", "../**/app/**"],
  message: "Only src/app may import the app layer (app → features → shared).",
};

/* Raw hex and arbitrary colour values bypass the semantic colour tokens. */
const rawStyle = String.raw`(#[0-9a-fA-F]{3,8}\\b|\\b(?:bg|text|border|ring|outline|shadow|fill|stroke)-\\[[^\\]]+\\](?!:))`;

export default tseslint.config(
  { ignores: ["dist/**", "src/app/routeTree.gen.ts", "playwright-report/**", "test-results/**"] },
  ...base,
  {
    files: ["**/*.{ts,tsx}"],
    languageOptions: { globals: globals.browser },
  },
  reactHooks.configs.flat["recommended-latest"],
  {
    files: ["src/**/*.tsx"],
    ignores: ["src/shared/ui/**", "src/app/routes/**"],
    plugins: { "react-refresh": reactRefresh },
    rules: {
      "react-refresh/only-export-components": ["warn", { allowExportNames: ["Route"] }],
    },
  },
  {
    files: ["src/shared/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/features", "@/features/**", "**/features/**"],
              message: "shared must not depend on features.",
            },
            upwardImports,
            noDirectData,
          ],
        },
      ],
    },
  },
  ...FEATURES.map((feature) => ({
    files: [`src/features/${feature}/**`],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            deepFeatureImport(feature),
            upwardImports,
            noDirectData,
            {
              group: ["../*/**", "../../**"],
              message:
                "Relative imports stay inside the feature; use '@/features/<name>' or '@/shared/…'.",
            },
          ],
        },
      ],
    },
  })),
  {
    files: ["src/app/**"],
    rules: {
      "no-restricted-imports": ["error", { patterns: [deepFeatureImport(null), noDirectData] }],
    },
  },
  {
    files: ["src/features/**/*.{ts,tsx}", "src/app/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-globals": [
        "error",
        {
          name: "fetch",
          message:
            "Call the API through '@/shared/api' (hono/client typed by AppType) so requests and responses use the shared schemas.",
        },
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.property.name='toFixed']",
          message:
            "Amounts are bigint minor units. Format with money.format / money.toNumber from @cashflow/shared, not toFixed.",
        },
        {
          selector: "CallExpression[callee.name='parseFloat']",
          message:
            "Amounts are bigint minor units. Parse user input with money.parse from @cashflow/shared, not parseFloat.",
        },
        {
          selector: `JSXAttribute[name.name='className'] Literal[value=/${rawStyle}/]`,
          message: "Use theme tokens from @cashflow/tokens, not hex colours or arbitrary values.",
        },
        {
          selector: `JSXAttribute[name.name='className'] TemplateElement[value.raw=/${rawStyle}/]`,
          message: "Use theme tokens from @cashflow/tokens, not hex colours or arbitrary values.",
        },
      ],
    },
  },
);
