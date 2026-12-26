export const projectsSchema = `
CREATE TABLE projects(
 tenant TEXT NOT NULL REFERENCES tenants, id TEXT NOT NULL,
 code TEXT NOT NULL, title TEXT NOT NULL, prefix TEXT NOT NULL,
 address TEXT NOT NULL CHECK(json_valid(address)),
 PRIMARY KEY(tenant,id), UNIQUE(tenant,code), UNIQUE(tenant,prefix)
);
CREATE TABLE project_grants(
 tenant TEXT NOT NULL, project TEXT NOT NULL, user TEXT NOT NULL,
 access TEXT NOT NULL CHECK(access IN ('manager','reader')),
 PRIMARY KEY(tenant,project,user),
 FOREIGN KEY(tenant,project) REFERENCES projects,
 FOREIGN KEY(tenant,user) REFERENCES memberships
);
CREATE TRIGGER revoke_project_access AFTER UPDATE OF active ON memberships
WHEN NEW.active=0 BEGIN
 DELETE FROM project_grants WHERE tenant=NEW.tenant AND user=NEW.user;
END;
CREATE TABLE parties(
 tenant TEXT NOT NULL REFERENCES tenants,id TEXT NOT NULL,name TEXT NOT NULL,
 PRIMARY KEY(tenant,id), UNIQUE(tenant,name)
);
CREATE TABLE project_contacts(
 tenant TEXT NOT NULL,project TEXT NOT NULL,id TEXT NOT NULL,party TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('customer','consultant','manufacturer','supplier')),
 person TEXT NOT NULL,email TEXT NOT NULL,phone TEXT NOT NULL,
 PRIMARY KEY(tenant,project,id),
 FOREIGN KEY(tenant,project) REFERENCES projects,
 FOREIGN KEY(tenant,party) REFERENCES parties
);
PRAGMA user_version=2;
`;

export const catalogueSchema =
  `
CREATE TABLE editors(tenant TEXT NOT NULL,user TEXT NOT NULL,PRIMARY KEY(tenant,user),
 FOREIGN KEY(tenant,user) REFERENCES memberships);
CREATE TRIGGER remove_editor AFTER UPDATE OF active ON memberships WHEN NEW.active=0 BEGIN
 DELETE FROM editors WHERE tenant=NEW.tenant AND user=NEW.user;
END;
CREATE TABLE categories(tenant TEXT NOT NULL REFERENCES tenants,id TEXT NOT NULL,name TEXT NOT NULL COLLATE NOCASE,
 PRIMARY KEY(tenant,id),UNIQUE(tenant,name));
CREATE TABLE attributes(tenant TEXT NOT NULL,category TEXT NOT NULL,name TEXT NOT NULL COLLATE NOCASE,
 revision INTEGER NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('text','decimal')),dimension TEXT NOT NULL,units TEXT NOT NULL CHECK(json_valid(units)),
 PRIMARY KEY(tenant,category,name,revision),FOREIGN KEY(tenant,category) REFERENCES categories);
CREATE TABLE products(tenant TEXT NOT NULL,id TEXT NOT NULL,category TEXT NOT NULL,maker TEXT NOT NULL,model TEXT NOT NULL COLLATE NOCASE,
 PRIMARY KEY(tenant,id),UNIQUE(tenant,maker,model),FOREIGN KEY(tenant,category) REFERENCES categories,
 FOREIGN KEY(tenant,maker) REFERENCES parties);
CREATE TABLE variants(tenant TEXT NOT NULL,id TEXT NOT NULL,product TEXT NOT NULL,sku TEXT NOT NULL,
 PRIMARY KEY(tenant,id),UNIQUE(tenant,sku),FOREIGN KEY(tenant,product) REFERENCES products);
CREATE TABLE variant_history(tenant TEXT NOT NULL,variant TEXT NOT NULL,revision INTEGER NOT NULL,
 actor TEXT NOT NULL,created INTEGER NOT NULL,snapshot TEXT NOT NULL CHECK(json_valid(snapshot)),
 PRIMARY KEY(tenant,variant,revision),FOREIGN KEY(tenant,variant) REFERENCES variants,FOREIGN KEY(tenant,actor) REFERENCES memberships);
CREATE TABLE supply(tenant TEXT NOT NULL,variant TEXT NOT NULL,revision INTEGER NOT NULL,supplier TEXT NOT NULL,
 PRIMARY KEY(tenant,variant,revision,supplier),FOREIGN KEY(tenant,variant,revision) REFERENCES variant_history,
 FOREIGN KEY(tenant,supplier) REFERENCES parties);
` +
  ["attributes", "variant_history", "supply"]
    .map((table) =>
      ["UPDATE", "DELETE"]
        .map(
          (op) =>
            `CREATE TRIGGER lock_${table}_${op} BEFORE ${op} ON ${table} BEGIN SELECT RAISE(ABORT,'immutable'); END;`,
        )
        .join("\n"),
    )
    .join("\n") +
  "PRAGMA user_version=3;";

export const librarySchema =
  `
CREATE TABLE documents(tenant TEXT NOT NULL,id TEXT NOT NULL,project TEXT,variant TEXT,variant_rev INTEGER,
 title TEXT NOT NULL,kind TEXT NOT NULL,PRIMARY KEY(tenant,id),
 CHECK((project IS NOT NULL AND variant IS NULL AND variant_rev IS NULL) OR (project IS NULL AND variant IS NOT NULL AND variant_rev IS NOT NULL)),
 FOREIGN KEY(tenant,project) REFERENCES projects,FOREIGN KEY(tenant,variant,variant_rev) REFERENCES variant_history);
CREATE TABLE originals(tenant TEXT NOT NULL,id TEXT NOT NULL,document TEXT NOT NULL,seq INTEGER NOT NULL,
 actor TEXT NOT NULL,created INTEGER NOT NULL,filename TEXT NOT NULL,ext TEXT NOT NULL,sha TEXT NOT NULL,
 starts TEXT NOT NULL,ends TEXT NOT NULL,terms TEXT NOT NULL,content BLOB NOT NULL CHECK(length(content) BETWEEN 1 AND 10485760),
 PRIMARY KEY(tenant,id),UNIQUE(tenant,document,seq),FOREIGN KEY(tenant,document) REFERENCES documents,
 FOREIGN KEY(tenant,actor) REFERENCES memberships);
CREATE TABLE scans(n INTEGER PRIMARY KEY,tenant TEXT NOT NULL,version TEXT NOT NULL,state TEXT NOT NULL,
 engine TEXT NOT NULL,at INTEGER NOT NULL,until_ms INTEGER NOT NULL,
 FOREIGN KEY(tenant,version) REFERENCES originals);
CREATE INDEX latest_scan ON scans(tenant,version,n);
CREATE TRIGGER permanent_hold BEFORE INSERT ON scans WHEN EXISTS(
 SELECT 1 FROM scans WHERE tenant=NEW.tenant AND version=NEW.version AND state IN ('infected','invalid','corrupt'))
 BEGIN SELECT RAISE(ABORT,'quarantined'); END;
` +
  ["documents", "originals", "scans"]
    .map((table) =>
      ["UPDATE", "DELETE"]
        .map(
          (op) =>
            `CREATE TRIGGER lock_${table}_${op} BEFORE ${op} ON ${table} BEGIN SELECT RAISE(ABORT,'immutable'); END;`,
        )
        .join("\n"),
    )
    .join("\n") +
  "PRAGMA user_version=4;";
