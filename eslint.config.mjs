import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier";

/**
 * Engine purity (ADR 0002, spec 07.2, spec 04.1).
 *
 * Code under src/engine may not reach the network, the clock, the
 * environment or randomness, and may only use + - * / arithmetic.
 * The single exception is src/engine/hash.ts, which may import node:crypto
 * for SHA-256 (a pure function of its input).
 */
const engineBannedImports = [
  {
    group: ["node:*", "fs", "fs/*", "path", "os", "crypto", "http", "https", "child_process"],
    message: "src/engine is pure: no Node built-ins (only hash.ts may import node:crypto).",
  },
  {
    group: ["@/hyperliquid", "@/hyperliquid/*", "**/hyperliquid", "**/hyperliquid/*"],
    message: "src/engine is pure: all I/O lives in src/hyperliquid.",
  },
  {
    group: [
      "@/app",
      "@/app/*",
      "**/app/*",
      "@/components",
      "@/components/*",
      "next",
      "next/*",
      "react",
      "react-dom",
    ],
    message: "src/engine may not depend on the web app.",
  },
];

const engineBannedGlobals = [
  { name: "fetch", message: "src/engine is pure: no network." },
  { name: "XMLHttpRequest", message: "src/engine is pure: no network." },
  { name: "WebSocket", message: "src/engine is pure: no network." },
  { name: "process", message: "src/engine is pure: no environment." },
  { name: "performance", message: "src/engine is pure: no clock." },
  { name: "setTimeout", message: "src/engine is pure: no timers." },
  { name: "setInterval", message: "src/engine is pure: no timers." },
  { name: "crypto", message: "src/engine is pure: no randomness (hashing goes through hash.ts)." },
  { name: "localStorage", message: "src/engine is pure: no storage." },
];

const engineBannedSyntax = [
  {
    selector: "NewExpression[callee.name='Date'][arguments.length=0]",
    message: "src/engine is pure: no clock. `new Date()` reads the current time.",
  },
  {
    selector: "CallExpression[callee.name='Date']",
    message: "src/engine is pure: no clock. `Date()` reads the current time.",
  },
  {
    selector: "MemberExpression[object.name='Date'][property.name='now']",
    message: "src/engine is pure: no clock.",
  },
  {
    selector: "MemberExpression[object.name='Math'][property.name='random']",
    message: "src/engine is pure: no randomness.",
  },
  {
    selector:
      "MemberExpression[object.name='Math'][property.name=/^(pow|exp|expm1|log|log2|log10|log1p|sqrt|cbrt|hypot|sin|cos|tan|asin|acos|atan|atan2|sinh|cosh|tanh)$/]",
    message: "Spec 04.1 rule 2: engine arithmetic uses + - * / only.",
  },
  {
    selector: "BinaryExpression[operator='**']",
    message: "Spec 04.1 rule 2: engine arithmetic uses + - * / only.",
  },
  {
    selector: "AssignmentExpression[operator='**=']",
    message: "Spec 04.1 rule 2: engine arithmetic uses + - * / only.",
  },
  {
    selector: "MemberExpression[object.name='globalThis']",
    message: "src/engine is pure: no access to globals through globalThis.",
  },
  {
    selector: "ImportExpression",
    message: "src/engine is pure: no dynamic imports.",
  },
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  prettier,
  {
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      "@typescript-eslint/consistent-type-imports": "error",
    },
  },
  {
    files: ["src/engine/**/*.ts"],
    rules: {
      "no-restricted-imports": ["error", { patterns: engineBannedImports }],
      "no-restricted-globals": ["error", ...engineBannedGlobals],
      "no-restricted-syntax": ["error", ...engineBannedSyntax],
    },
  },
  {
    // SHA-256 is a pure function; this one file may import it.
    files: ["src/engine/hash.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              ...engineBannedImports[0],
              group: engineBannedImports[0].group.filter((g) => g !== "node:*"),
            },
            {
              regex: "^node:(?!crypto$)",
              message: "src/engine/hash.ts may import node:crypto only.",
            },
            ...engineBannedImports.slice(1),
          ],
        },
      ],
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "playwright-report/**",
    "test-results/**",
    "tests/fixtures/**",
    "tests/lint-fixtures/**",
    "data/**",
  ]),
]);

export default eslintConfig;
