import { config } from './config.js';
import { createLocalStore } from './store-local.js';

// Online when Supabase keys are filled in (and still usable offline), otherwise demo mode in this browser.
export async function createStore() {
  if (config.SUPABASE_URL && config.SUPABASE_ANON_KEY) {
    const { createSupabaseStore } = await import('./store-supabase.js');
    const { createOfflineStore } = await import('./store-offline.js');
    return createOfflineStore(createSupabaseStore(config));
  }
  return createLocalStore();
}
