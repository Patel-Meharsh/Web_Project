import reactHooks from "eslint-plugin-react-hooks";
import base from "@cashflow/eslint-config";

export default [
  ...base,
  { ignores: ["expo-env.d.ts", ".expo/**", "ios/**", "android/**"] },
  reactHooks.configs.flat.recommended,
];
