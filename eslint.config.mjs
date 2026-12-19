import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = [
  ...nextVitals,
  ...nextTs,
  {
    ignores: ["src-tauri/target/**", "src-tauri/gen/**"],
  },
];

export default eslintConfig;
