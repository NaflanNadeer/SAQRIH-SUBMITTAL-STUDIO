import { storage } from "../lib/cloud.ts";

import { claim, finish } from "../lib/jobs.ts";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
const { db, finish: saveStorage } = await storage(true);
try {
  for (let i = 0; i < 25; i++) {
    const task = claim(db);
    if (!task) break;
    if (task.blocked) {
      process.exitCode = 1;
      continue;
    }
    const name = "saq-" + randomUUID();
    const result = spawnSync(
      "docker",
      [
        "run",
        "--rm",
        "--name",
        name,
        "-i",
        "--network",
        "none",
        "--read-only",
        "--cap-drop",
        "ALL",
        "--security-opt",
        "no-new-privileges",
        "--pids-limit",
        "16",
        "--cpus",
        "1",
        "--memory",
        "1g",
        "--entrypoint",
        "python",
        "saq-validator:m4",
        "-I",
        "-B",
        "/extract.py",
        task.src.ext,
      ],
      {
        input: task.bytes,
        timeout: 90000,
        maxBuffer: 4100000,
        encoding: "utf8",
      },
    );
    if (result.error) spawnSync("docker", ["kill", name], { timeout: 5000 });
    if (!finish(db, task.j, result.status === 0 ? result.stdout : null)) {
      process.exitCode = 1;
      console.error("Extraction failed or lease lost");
    } else console.log("Extraction saved");
  }
} finally {
  await saveStorage();
}
