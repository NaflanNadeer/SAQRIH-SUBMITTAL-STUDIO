import { test, expect } from "@playwright/test";
import { open, assign, provision } from "../lib/identity";
import { TOTP } from "otpauth";
test("English sign-in, workspace switch, Arabic RTL and logout", async ({
  page,
}) => {
  const db = open(process.env.STUDIO_E2E_PATH!);
  const email = "test@example.test",
    password = "synthetic browser fixture";
  const otp = new TOTP({ secret: await provision(db, email, password) });
  assign(db, email, "Alpha", true);
  assign(db, email, "Beta", true);
  db.close();
  await page.goto("/");
  await page.getByLabel("Company email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByLabel("Authenticator code").fill(otp.generate());
  await page.getByRole("button", { name: /Sign in/ }).click();
  await expect(page.locator("h1")).toHaveText("Alpha");
  await page.getByText("Switch", { exact: true }).click();
  await expect(page.locator("h1")).toHaveText("Beta");
  await page.getByText("العربية").click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.getByText("تسجيل الخروج").click();
  await expect(page.locator("h2")).toHaveText("تسجيل الدخول");
});

test("create project and consultant, preserve Arabic address after reload", async ({
  page,
}) => {
  const db = open(process.env.STUDIO_E2E_PATH!);
  const email = "directory@example.test",
    password = "synthetic project fixture";
  const otp = new TOTP({ secret: await provision(db, email, password) });
  assign(db, email, "Directory", true);
  db.close();
  await page.goto("/");
  await page.getByLabel("Company email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByLabel("Authenticator code").fill(otp.generate());
  await page.getByRole("button", { name: /Sign in/ }).click();
  await page.getByRole("link", { name: "Projects" }).click();
  await page.getByText("New project").click();
  await page.getByLabel("Project title").fill("Sample Tower");
  await page.getByLabel("Project code").fill("QA-01");
  await page.getByLabel("First manager").selectOption({ label: email });
  await page.getByLabel("Arabic address").fill("الدوحة");
  await page.getByLabel("English address").fill("Doha");
  await page.getByRole("button", { name: "Save" }).click();
  await page.getByText("Add contact").click();
  await page.getByLabel("Organization").fill("Sample office");
  await page.getByRole("combobox", { name: "Role" }).selectOption("consultant");
  await page.getByLabel("Contact name").fill("Example contact");
  await page.getByLabel("Phone").fill("123");
  await page
    .locator("details[open]")
    .getByRole("button", { name: "Save" })
    .click();
  await expect(page.locator("aside")).toContainText("Sample office");
  await page.reload();
  await expect(page.locator("dd")).toHaveText(["Qatar", "Doha", "الدوحة"]);
  await expect(page.locator("aside")).toContainText("Consultant");
});

test("editor creates a measured variant and reviews previous values", async ({
  page,
}) => {
  const db = open(process.env.STUDIO_E2E_PATH!);
  const email = "catalogue@example.test",
    password = "synthetic catalogue fixture";
  const otp = new TOTP({ secret: await provision(db, email, password) });
  assign(db, email, "Catalogue Test", true);
  db.close();
  await page.goto("/");
  await page.getByLabel("Company email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByLabel("Authenticator code").fill(otp.generate());
  await page.getByRole("button", { name: /Sign in/ }).click();
  await page.getByRole("link", { name: "Catalogue" }).click();
  await page.getByText("Grant access").click();
  await page.getByLabel("Category name").fill("Sample group");
  await page.getByText("Add category").click();
  await page.getByText("Add attribute").click();
  await page.getByLabel("Attribute name").fill("Length");
  await page
    .getByRole("combobox", { name: "Attribute type" })
    .selectOption("length");
  await page.getByRole("checkbox", { name: "mm" }).check();
  const save = () =>
    page.getByRole("button", { name: "Save", exact: true }).click();
  await save();
  await expect(page.getByText(/Length · v1/)).toBeVisible();
  await page.reload();
  await page.getByText("Add product").click();
  await page.getByLabel("Manufacturer", { exact: true }).fill("Example maker");
  await page.getByLabel("Model", { exact: true }).fill("Sample model");
  await save();
  await page.getByText("Add variant").click();
  await page.getByLabel("SKU").fill("S-01");
  await page.getByLabel("Length", { exact: true }).fill("12.50");
  await page.getByLabel("Length unit").selectOption("mm");
  await save();
  await expect(page.getByText("12.50 mm")).toBeVisible();
  await page.reload();
  await page.getByText("New revision").click();
  await page.getByRole("textbox", { name: "Length" }).fill("14");
  await save();
  await expect(page.getByText("14 mm")).toBeVisible();
  await page.getByText(/Earlier revisions/).click();
  await expect(page.getByText("12.50 mm")).toBeVisible();
});

test("original upload and replacement stay private in quarantine", async ({
  page,
}) => {
  const db = open(process.env.STUDIO_E2E_PATH!);
  const email = "library@example.test",
    password = "synthetic document fixture";
  const otp = new TOTP({ secret: await provision(db, email, password) });
  const tenant = assign(db, email, "Library", true);
  const user = db.prepare("SELECT id FROM users WHERE email=?").get(email)!.id!;
  db.prepare(
    "INSERT INTO projects VALUES(?, 'fixture','QA','Synthetic','QA','{}')",
  ).run(tenant);
  db.prepare("INSERT INTO project_grants VALUES(?,'fixture',?,'manager')").run(
    tenant,
    user,
  );
  await page.goto("/");
  await page.getByLabel("Company email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByLabel("Authenticator code").fill(otp.generate());
  await page.getByRole("button", { name: /Sign in/ }).click();
  await page.getByRole("link", { name: "Documents" }).click();
  await page.getByText("New document").click();
  await page.getByLabel("Title").fill("Synthetic certificate");
  await page
    .getByRole("combobox", { name: "Destination" })
    .selectOption("project:fixture");
  await page
    .getByRole("combobox", { name: "Document type" })
    .selectOption("certificate");
  for (const n of [1, 2]) {
    if (n === 2) await page.getByText("Add version").click();
    await page.locator("details[open] input[type=file]").setInputFiles({
      name: "test.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n" + n),
    });
    await page.getByRole("button", { name: "Upload to quarantine" }).click();
    await expect(page.getByText("Quarantined · pending")).toHaveCount(n);
  }
  const id = db
    .prepare("SELECT id FROM originals WHERE tenant=?")
    .get(tenant)!.id;
  expect((await page.request.get("/library/download?id=" + id)).status()).toBe(
    404,
  );
  db.close();
});

test("studio navigation, scoped site response, invitation boundary and Arabic view", async ({
  page,
}) => {
  const db = open(process.env.STUDIO_E2E_PATH!);
  const email = "studio@example.test",
    password = "synthetic studio fixture";
  const otp = new TOTP({ secret: await provision(db, email, password) });
  const tenant = assign(db, email, "Studio Workspace", true);
  const user = db.prepare("SELECT id FROM users WHERE email=?").get(email)!.id!;
  db.prepare(
    "INSERT INTO projects VALUES(?, 'sample','S01','Pilot site','S01','{}')",
  ).run(tenant);
  db.prepare("INSERT INTO project_grants VALUES(?,'sample',?,'manager')").run(
    tenant,
    user,
  );
  db.close();
  await page.goto("/");
  await page.getByLabel("Company email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByLabel("Authenticator code").fill(otp.generate());
  await page.getByRole("button", { name: /Sign in/ }).click();
  await page.getByRole("link", { name: "Studio", exact: true }).click();
  await page.getByText("Pilot site", { exact: false }).click();
  await page.getByRole("link", { name: "Site requests" }).click();
  await page.getByRole("combobox", { name: "Type" }).selectOption("RFI");
  await page.getByLabel("Subject").fill("Test question");
  await page.getByLabel("Details").fill("Synthetic site request");
  await page.getByText("Create request").click();
  await page.getByLabel("Response").fill("Synthetic response");
  await page.getByText("Record response").click();
  await expect(page.getByText("Synthetic response")).toBeVisible();
  for (const title of [
    "Evidence",
    "Comparison",
    "Submittals",
    "Handover",
    "Access",
  ]) {
    await page.getByRole("link", { name: title, exact: true }).click();
    await expect(page.locator("nav [aria-current]")).toHaveText(title);
  }
  await page.goto("/portal");
  await expect(page.getByText("No open invitations.")).toBeVisible();
  await page.goto("/");
  await page.getByText("العربية").click();
  await page.getByRole("link", { name: "الاستوديو" }).click();
  await page.getByText("Pilot site", { exact: false }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByText("استخدام الشركة")).toBeVisible();
});
