export default {
  extends: ["@commitlint/config-conventional"],
  rules: {
    "scope-enum": [
      2,
      "always",
      [
        "web",
        "api",
        "mobile",
        "shared",
        "bridge",
        "tokens",
        "db",
        "e2e",
        "design",
        "docs",
        "deps",
        "ci",
        "repo",
      ],
    ],
  },
};
