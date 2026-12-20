import packageJson from "../../package.json";

const buildCommit = process.env.NEXT_PUBLIC_BUILD_COMMIT ?? "unknown";

export default function Footer() {
  return (
    <footer className="w-full text-center text-sm text-neutral-500 p-2">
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
    </footer>
  );
}
