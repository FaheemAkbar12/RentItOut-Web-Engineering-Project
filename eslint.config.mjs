import globals from "globals";
export default [
  {
    files: ["backend/**/*.mjs", "frontend/**/*.js", "tests/**/*.mjs", "*.mjs"],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
    rules: {
      "no-undef": "error",
      "no-unused-vars": ["error", { args: "none" }],
      "no-unreachable": "error",
      "no-dupe-keys": "error",
    },
  },
];
