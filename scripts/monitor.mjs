import { storage } from "../lib/cloud.ts";

import { monitor } from "../lib/monitor.ts";
const { db, finish: saveStorage } = await storage();
try {
  console.log("New project reminders", monitor(db));
} finally {
  await saveStorage();
}
