import { spawnSync } from "node:child_process";
import { storage } from "../lib/cloud.ts";
import { tx } from "../lib/identity.ts";
import { recordScan, sha } from "../lib/library.ts";
const { db, finish: saveStorage } = await storage(true);
const image = "clamav/clamav:stable";
const sandbox = [
  "run",
  "--rm",
  "-i",
  "--network",
  "none",
  "--read-only",
  "--tmpfs",
  "/tmp:rw,noexec,nosuid,size=128m",
  "--cap-drop",
  "ALL",
  "--security-opt",
  "no-new-privileges",
  "--pids-limit",
  "32",
  "--cpus",
  "1",
  "--memory",
  "2g",
];
function run(args, input) {
  return spawnSync("docker", [...sandbox, ...args], {
    input,
    timeout: 90000,
    maxBuffer: 65536,
    encoding: "utf8",
  });
}
const imageId = spawnSync(
  "docker",
  ["image", "inspect", "--format", "{{.Id}}", image],
  { encoding: "utf8" },
).stdout?.trim();
const clam = [
  "--mount",
  "type=volume,source=saq-m4-signatures,target=/var/lib/clamav,readonly",
  "--user",
  "100:101",
  "--entrypoint",
  "clamscan",
  imageId || "missing",
];
const version = imageId ? run([...clam, "-V"]).stdout?.trim() : "";
const published = Date.parse((version || "").split("/")[2] + " UTC");
const until = published + 72 * 3600000;
const fresh = published <= Date.now() && until > Date.now();
function check(row) {
  if (sha(row.content) !== row.sha) return "corrupt";
  if (!version) return "error";
  const scan = run(
    [
      ...clam,
      "--no-summary",
      "--alert-encrypted=yes",
      "--alert-exceeds-max=yes",
      "-",
    ],
    row.content,
  );
  if (scan.status === 1) return "infected";
  if (scan.status !== 0 || scan.stdout.trim() !== "stdin: OK") return "error";
  if (!fresh) return "stale";
  const result = run(["saq-validator:m4", row.ext], row.content);
  if (result.status === 3) return "invalid";
  return result.status === 0 && result.stdout.trim() === "valid"
    ? "clean"
    : "error";
}
try {
  const queue = db
    .prepare(
      `SELECT o.tenant,o.id,s.n FROM originals o LEFT JOIN scans s ON s.n=(SELECT max(n) FROM scans WHERE tenant=o.tenant AND version=o.id)
 WHERE s.n IS NULL OR s.state IN ('error','stale') OR (s.state='clean' AND s.until_ms<=?) ORDER BY coalesce(s.at,0),o.created LIMIT 25`,
    )
    .all(Date.now());
  if (!fresh) {
    console.error("Missing or stale ClamAV signatures. Release disabled.");
    process.exitCode = 2;
  }
  for (const { tenant, id, n } of queue) {
    const row = db
      .prepare("SELECT sha,ext,content FROM originals WHERE tenant=? AND id=?")
      .get(tenant, id);
    const state = check(row);
    tx(db, () => {
      const latest = db
        .prepare("SELECT max(n) n FROM scans WHERE tenant=? AND version=?")
        .get(tenant, id).n;
      if (latest !== n) return;
      recordScan(
        db,
        tenant,
        id,
        state,
        version || "unavailable",
        state === "clean" ? until : 0,
      );
      console.log(state);
    });
    if (state === "error") process.exitCode = 2;
  }
} finally {
  await saveStorage();
}
