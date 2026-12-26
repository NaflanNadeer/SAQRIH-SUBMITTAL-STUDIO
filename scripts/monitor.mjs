import { open } from "../lib/identity.ts";
import { monitor } from "../lib/monitor.ts";
const db = open();
try {
  console.log("New project reminders", monitor(db));
} finally {
  db.close();
}
