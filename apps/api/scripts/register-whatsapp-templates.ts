import { existsSync } from "node:fs";
import path from "node:path";
import { parseWhatsAppConfig } from "../src/config/whatsapp-config";
import { createTemplate, findTemplatesByName, templateCreationBody } from "../src/infrastructure/whatsapp/whatsapp-client";
import { WHATSAPP_TEMPLATE_LANGUAGE, WHATSAPP_TEMPLATES } from "../src/infrastructure/whatsapp/whatsapp-templates";

/**
 * Submits the booking-notice templates (`src/infrastructure/whatsapp/whatsapp-templates.ts`) to Meta for review
 * (WhatsApp fase 1). Run it once per WhatsApp Business account, and again after adding a template; one that already
 * exists in Meta is reported and left as is (Meta does not allow editing an approved template's text by name).
 *
 * Usage (from the repo root):
 *
 *   npm run whatsapp:templates --workspace=apps/api             # submit the missing ones
 *   npm run whatsapp:templates --workspace=apps/api -- --dry-run  # only print what would be sent
 *
 * Reads `WHATSAPP_ACCESS_TOKEN` and `WHATSAPP_BUSINESS_ACCOUNT_ID` from the environment, or from `apps/api/.env` or
 * the root `.env` when they exist (both are git-ignored). Prints template names and statuses only: never the token.
 * The dry run needs neither variable.
 */

function loadLocalEnvFiles(): void {
  for (const file of [path.resolve(__dirname, "../.env"), path.resolve(__dirname, "../../../.env")]) {
    if (existsSync(file)) {
      // Never overrides a variable already set in the shell.
      process.loadEnvFile(file);
    }
  }
}

async function main(): Promise<void> {
  const dryRun = process.argv.includes("--dry-run");
  const definitions = Object.values(WHATSAPP_TEMPLATES);

  if (dryRun) {
    for (const definition of definitions) {
      console.log(JSON.stringify(templateCreationBody(definition), null, 2));
    }
    console.log(`Dry run: ${definitions.length} templates, nothing sent.`);
    return;
  }

  loadLocalEnvFiles();
  const config = parseWhatsAppConfig(process.env);
  const businessAccountId = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID?.trim() ?? "";
  if (config === null || !/^\d{5,20}$/.test(businessAccountId)) {
    console.error("Set WHATSAPP_ACCESS_TOKEN and WHATSAPP_BUSINESS_ACCOUNT_ID (digits) in apps/api/.env first.");
    process.exitCode = 1;
    return;
  }

  let failures = 0;
  for (const definition of definitions) {
    const existing = await findTemplatesByName(config, businessAccountId, definition.name);
    if (!existing.ok) {
      failures += 1;
      console.error(`${definition.name}: could not check (${describeFailure(existing)}).`);
      continue;
    }
    const sameLanguage = existing.value.find(
      (template) => template.name === definition.name && template.language === WHATSAPP_TEMPLATE_LANGUAGE,
    );
    if (sameLanguage) {
      console.log(`${definition.name}: already in Meta, status ${sameLanguage.status}.`);
      continue;
    }
    const created = await createTemplate(config, businessAccountId, definition);
    if (created.ok) {
      console.log(`${definition.name}: submitted, status ${created.value}.`);
    } else {
      failures += 1;
      console.error(`${definition.name}: not submitted (${describeFailure(created)}).`);
    }
  }
  if (failures > 0) {
    process.exitCode = 1;
  }
}

function describeFailure(result: { reason: string; httpStatus?: number; metaErrorCode?: number }): string {
  return [result.reason, result.httpStatus, result.metaErrorCode].filter((part) => part !== undefined).join(" ");
}

main().catch((err: unknown) => {
  console.error(`Template registration failed: ${err instanceof Error ? err.name : "unknown error"}.`);
  process.exitCode = 1;
});
