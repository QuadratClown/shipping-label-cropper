import { execFileSync } from "node:child_process";
import type { NextConfig } from "next";

function getBuildCommit(): string {
  try {
    return execFileSync("git", ["rev-parse", "--short", "HEAD"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "unknown";
  }
}

const nextConfig: NextConfig = {
  output: "export",
  env: {
    NEXT_PUBLIC_BUILD_COMMIT: getBuildCommit(),
  },
};

export default nextConfig;
