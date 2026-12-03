// ESLint for the extension: likely bugs (eslint), code smells and cognitive
// complexity (sonarjs), and limits that keep functions readable.
import js from "@eslint/js";
import globals from "globals";
import sonarjs from "eslint-plugin-sonarjs";

export default [
  js.configs.recommended,
  sonarjs.configs.recommended,
  {
    files: ["src/**/*.js"],
    languageOptions: {
      sourceType: "script", // content scripts, see src/editor/core.js
      ecmaVersion: 2024,
      globals: { ...globals.browser, ...globals.serviceworker, chrome: "readonly", varimargo: "readonly" },
    },
    rules: {
      "complexity": ["error", 12],
      "max-lines-per-function": ["error", { max: 60, skipComments: true, skipBlankLines: true, IIFEs: false }],
      "eqeqeq": ["error", "always", { null: "ignore" }],
      "no-shadow": "error",
      "no-var": "error",
      "prefer-const": "error",
      "consistent-return": "error",
    },
  },
];
