/**
 * The Supabase project. Both values are meant to be public: the publishable key
 * only lets someone sign in, and the database rules limit each account to its
 * own data. Never put the secret or service_role key here.
 */
export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL ?? "https://wgnegeztidgnaghgpoja.supabase.co";
export const SUPABASE_KEY: string = import.meta.env.VITE_SUPABASE_KEY ?? "sb_publishable_1GNVi8l3r-2CjWGyJE3L1g_RS9jGHaH";
