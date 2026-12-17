import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/types/database.ts";

const storageUrl = process.env.NEXUS_CLEANUP_SUPABASE_URL;
const serviceKey = process.env.NEXUS_CLEANUP_SERVICE_ROLE_KEY;
if (!storageUrl || !serviceKey) {
  throw new Error("Set NEXUS_CLEANUP_SUPABASE_URL and NEXUS_CLEANUP_SERVICE_ROLE_KEY.");
}

const url = new URL(storageUrl);
const projectRef = /^([a-z0-9]{20})\.supabase\.co$/.exec(url.hostname)?.[1];
if (!projectRef || url.href !== `https://${url.hostname}/`) {
  throw new Error("Use the project's HTTPS Supabase origin.");
}

const args = process.argv.slice(2);
const apply = args.length === 1 && args[0] === `--apply=${projectRef}`;
if (args.length > 0 && !apply) {
  throw new Error(`The deletion flag must be --apply=${projectRef}.`);
}

const supabase = createClient<Database>(url.origin, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const { data: candidates, error } = await supabase.rpc("list_expired_post_uploads");
if (error) throw new Error(`Could not list expired post uploads (${error.code}).`);

if (apply) {
  let removed = 0;
  let skipped = 0;
  let failed = 0;
  for (const { object_id } of candidates) {
    const { data: path, error: claimError } = await supabase.rpc("claim_expired_post_upload", {
      p_object_id: object_id,
    });
    if (claimError) { failed++; continue; }
    if (!path) { skipped++; continue; }

    const deletion = await supabase.storage.from("post-files").remove([path]);
    if (deletion.error) failed++;
    else if (deletion.data.length === 0) skipped++;
    else removed++;
  }
  console.log({ projectRef, listed: candidates.length, removed, skipped, failed });
  if (failed > 0) process.exitCode = 1;
} else {
  console.log({ projectRef, listed: candidates.length });
}
