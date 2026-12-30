import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Account data lives in Supabase. Onward does not use ISR or shared server caches.
export default defineCloudflareConfig();
