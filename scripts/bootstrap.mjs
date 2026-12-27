import { storage } from "../lib/cloud.ts";
import { provision, assign } from "../lib/identity.ts";
import { writeFileSync } from "node:fs";
const [command, email, arg] = process.argv.slice(2);
const { db, finish: saveStorage } = await storage();
try {
  if (command === "account" && email && arg) {
    if (process.stdin.isTTY) throw Error("Supply password via private stdin");
    let password = "";
    process.stdin.setEncoding("utf8");
    for await (const chunk of process.stdin) password += chunk;
    const fd = (await import("node:fs")).openSync(arg, "wx", 0o600);
    try {
      writeFileSync(
        fd,
        (await provision(db, email, password.replace(/\r?\n$/, ""))) + "\n",
      );
    } finally {
      (await import("node:fs")).closeSync(fd);
    }
  } else if ((command === "company" || command === "member") && email && arg)
    assign(db, email, arg, command === "company");
  else
    throw Error(
      "Expected account EMAIL PRIVATE_KEY_FILE, company EMAIL NAME or member EMAIL NAME",
    );
} finally {
  await saveStorage();
}
