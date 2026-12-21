import type { ReactNode } from "react";
import packageJson from "../../package.json";

const buildCommit = process.env.NEXT_PUBLIC_BUILD_COMMIT ?? "unknown";

interface FooterProps {
  toast?: ReactNode;
}

export default function Footer({ toast }: FooterProps) {
  return (
    <footer className="w-full shrink-0 text-center text-sm text-neutral-500 p-2">
      <div className="relative mx-auto flex h-[5.25rem] w-full max-w-4xl items-center justify-center overflow-hidden">
        <div className="flex h-full w-full flex-col items-center justify-center">
          <p>
            <a
              href="https://github.com/QuadratClown/shipping-label-cropper"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:underline"
            >
              View on GitHub
            </a>
          </p>
          <p className="mt-1 text-xs">
            Version {packageJson.version} · Build {buildCommit}
          </p>
        </div>
        <div className="pointer-events-none absolute inset-0 flex">{toast}</div>
      </div>
    </footer>
  );
}
