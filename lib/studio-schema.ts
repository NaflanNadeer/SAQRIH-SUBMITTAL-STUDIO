export const studioSchema =
  `
CREATE TABLE jobs(tenant TEXT NOT NULL,project TEXT NOT NULL,version TEXT NOT NULL,actor TEXT NOT NULL,
 state TEXT NOT NULL,epoch INTEGER NOT NULL DEFAULT 0,attempt INTEGER NOT NULL DEFAULT 0,ready INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(tenant,project,version), FOREIGN KEY(tenant,project) REFERENCES projects,
 FOREIGN KEY(tenant,version) REFERENCES originals,FOREIGN KEY(tenant,actor) REFERENCES memberships);
CREATE TABLE extracts(tenant TEXT NOT NULL,project TEXT NOT NULL,version TEXT NOT NULL,
 hash TEXT NOT NULL,tool TEXT NOT NULL,body TEXT NOT NULL CHECK(json_valid(body)),created INTEGER NOT NULL,
 PRIMARY KEY(tenant,project,version),FOREIGN KEY(tenant,project,version) REFERENCES jobs);
CREATE TABLE facts(tenant TEXT NOT NULL,project TEXT NOT NULL,id TEXT NOT NULL,version TEXT NOT NULL,anchor TEXT NOT NULL,
 quote TEXT NOT NULL,clause TEXT NOT NULL,attribute TEXT NOT NULL,subject TEXT NOT NULL,op TEXT NOT NULL,
 value TEXT NOT NULL,unit TEXT NOT NULL,actor TEXT NOT NULL,created INTEGER NOT NULL,
 PRIMARY KEY(tenant,project,id),FOREIGN KEY(tenant,project,version) REFERENCES extracts,
 FOREIGN KEY(tenant,actor) REFERENCES memberships);
CREATE TABLE checks(tenant TEXT NOT NULL,project TEXT NOT NULL,fact TEXT NOT NULL,actor TEXT NOT NULL,
 verdict TEXT NOT NULL,created INTEGER NOT NULL,PRIMARY KEY(tenant,project,fact),
 FOREIGN KEY(tenant,project,fact) REFERENCES facts,FOREIGN KEY(tenant,actor) REFERENCES memberships);
CREATE TABLE packets(tenant TEXT NOT NULL,project TEXT NOT NULL,id TEXT NOT NULL,number TEXT NOT NULL,revision INTEGER NOT NULL,
 title TEXT NOT NULL,actor TEXT NOT NULL,manifest TEXT NOT NULL,digest TEXT NOT NULL,created INTEGER NOT NULL,
 PRIMARY KEY(tenant,project,id), UNIQUE(tenant,project,number,revision),FOREIGN KEY(tenant,project) REFERENCES projects,
 FOREIGN KEY(tenant,actor) REFERENCES memberships);
CREATE TABLE actions(tenant TEXT NOT NULL,project TEXT NOT NULL,packet TEXT NOT NULL,step TEXT NOT NULL,
 actor TEXT NOT NULL,note TEXT NOT NULL,created INTEGER NOT NULL,PRIMARY KEY(tenant,project,packet,step),
 FOREIGN KEY(tenant,project,packet) REFERENCES packets,FOREIGN KEY(tenant,actor) REFERENCES memberships);
CREATE TABLE tickets(tenant TEXT NOT NULL,project TEXT NOT NULL,id TEXT NOT NULL,kind TEXT NOT NULL,
 subject TEXT NOT NULL,detail TEXT NOT NULL,packet TEXT,actor TEXT NOT NULL,created INTEGER NOT NULL,
 PRIMARY KEY(tenant,project,id),FOREIGN KEY(tenant,project) REFERENCES projects,
 FOREIGN KEY(tenant,project,packet) REFERENCES packets);
CREATE TABLE responses(tenant TEXT NOT NULL,project TEXT NOT NULL,ticket TEXT NOT NULL,actor TEXT NOT NULL,body TEXT NOT NULL,
 created INTEGER NOT NULL,PRIMARY KEY(tenant,project,ticket),FOREIGN KEY(tenant,project,ticket) REFERENCES tickets);
CREATE TABLE boq(tenant TEXT NOT NULL,project TEXT NOT NULL,version TEXT NOT NULL,anchor TEXT NOT NULL,
 item TEXT NOT NULL,qty TEXT NOT NULL,unit TEXT NOT NULL,actor TEXT NOT NULL,
 PRIMARY KEY(tenant,project,version,anchor),FOREIGN KEY(tenant,project,version) REFERENCES extracts);
` +
  [
    "extracts",
    "facts",
    "checks",
    "packets",
    "actions",
    "tickets",
    "responses",
    "boq",
  ]
    .map((table) =>
      ["UPDATE", "DELETE"]
        .map(
          (op) =>
            `CREATE TRIGGER lock_${table}_${op} BEFORE ${op} ON ${table} BEGIN SELECT RAISE(ABORT,'immutable'); END;`,
        )
        .join("\n"),
    )
    .join("\n") +
  "PRAGMA user_version=5;";
export const deliverySchema = `
CREATE TABLE authority(tenant TEXT NOT NULL,project TEXT NOT NULL,user TEXT NOT NULL,duty TEXT NOT NULL,
 PRIMARY KEY(tenant,project,user), FOREIGN KEY(tenant,project,user) REFERENCES project_grants ON DELETE CASCADE);
CREATE TABLE rendered(tenant TEXT NOT NULL,project TEXT NOT NULL,packet TEXT NOT NULL,pdf BLOB NOT NULL,hash TEXT NOT NULL,
 PRIMARY KEY(tenant,project,packet),FOREIGN KEY(tenant,project,packet) REFERENCES packets);
CREATE TRIGGER keep_pdf BEFORE UPDATE ON rendered BEGIN SELECT RAISE(ABORT,'immutable'); END;
CREATE TRIGGER retain_pdf BEFORE DELETE ON rendered BEGIN SELECT RAISE(ABORT,'immutable'); END;
CREATE TABLE invitations(tenant TEXT NOT NULL,project TEXT NOT NULL,id TEXT NOT NULL,packet TEXT,
 recipient TEXT NOT NULL REFERENCES users,issuer TEXT NOT NULL REFERENCES users, purpose TEXT NOT NULL,expires INTEGER NOT NULL,revoked INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(tenant,project,id),FOREIGN KEY(tenant,project) REFERENCES projects,FOREIGN KEY(tenant,project,packet) REFERENCES packets);
CREATE TABLE limits(tenant TEXT PRIMARY KEY REFERENCES tenants,seats INTEGER NOT NULL,storage INTEGER NOT NULL,jobs INTEGER NOT NULL);
CREATE TABLE connectors(tenant TEXT NOT NULL,project TEXT NOT NULL,service TEXT NOT NULL,enabled INTEGER NOT NULL,PRIMARY KEY(tenant,project,service),FOREIGN KEY(tenant,project) REFERENCES projects);
CREATE TABLE exchange(tenant TEXT NOT NULL,project TEXT NOT NULL,service TEXT NOT NULL,event TEXT NOT NULL,body TEXT NOT NULL,PRIMARY KEY(tenant,project,service,event),FOREIGN KEY(tenant,project,service) REFERENCES connectors);
PRAGMA user_version=6;`;

export const closeoutSchema =
  `
CREATE UNIQUE INDEX recipient_binding ON invitations(tenant,project,id,packet,recipient);
CREATE TABLE decisions(tenant TEXT NOT NULL,project TEXT NOT NULL,packet TEXT NOT NULL,invite TEXT NOT NULL,actor TEXT NOT NULL,
 status TEXT NOT NULL,note TEXT NOT NULL,created INTEGER NOT NULL,PRIMARY KEY(tenant,project,invite),
 FOREIGN KEY(tenant,project,invite,packet,actor) REFERENCES invitations(tenant,project,id,packet,recipient));
CREATE TABLE closeouts(tenant TEXT NOT NULL,project TEXT NOT NULL,id TEXT NOT NULL,system TEXT NOT NULL,actor TEXT NOT NULL,
 items TEXT NOT NULL,created INTEGER NOT NULL,PRIMARY KEY(tenant,project,id),FOREIGN KEY(tenant,project) REFERENCES projects);
CREATE TABLE manuals(tenant TEXT NOT NULL,project TEXT NOT NULL,id TEXT NOT NULL,pdf BLOB NOT NULL,hash TEXT NOT NULL,
 PRIMARY KEY(tenant,project,id),FOREIGN KEY(tenant,project,id) REFERENCES closeouts);
` +
  ["decisions", "closeouts", "manuals"]
    .map((table) =>
      ["UPDATE", "DELETE"]
        .map(
          (op) =>
            `CREATE TRIGGER lock_${table}_${op} BEFORE ${op} ON ${table} BEGIN SELECT RAISE(ABORT,'immutable'); END;`,
        )
        .join("\n"),
    )
    .join("\n") +
  "PRAGMA user_version=7;";
export const sharingSchema = `
CREATE TABLE project_sources(tenant TEXT NOT NULL,project TEXT NOT NULL,version TEXT NOT NULL,actor TEXT NOT NULL,created INTEGER NOT NULL,
 PRIMARY KEY(tenant,project,version),FOREIGN KEY(tenant,project) REFERENCES projects,FOREIGN KEY(tenant,version) REFERENCES originals,FOREIGN KEY(tenant,actor) REFERENCES memberships);
CREATE TABLE reminders(tenant TEXT NOT NULL,project TEXT NOT NULL,version TEXT NOT NULL,kind TEXT NOT NULL,created INTEGER NOT NULL,
 PRIMARY KEY(tenant,project,version,kind), FOREIGN KEY(tenant,project) REFERENCES projects,FOREIGN KEY(tenant,version) REFERENCES originals);
CREATE INDEX grants_by_user ON project_grants(tenant,user,project);
CREATE INDEX documents_project ON documents(tenant,project);
PRAGMA user_version=8;`;
