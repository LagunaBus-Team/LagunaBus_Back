import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.warn('ADVERTENCIA: Faltan variables SUPABASE_URL y/o SUPABASE_SERVICE_ROLE_KEY. Las operaciones de BD no funcionarán.');
}

const clienteOpciones = {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
    detectSessionInUrl: false,
  },
};

export const supabase = createClient(
  supabaseUrl ?? 'http://localhost',
  supabaseServiceKey ?? 'placeholder',
  clienteOpciones
);

export const db = createClient(
  supabaseUrl ?? 'http://localhost',
  supabaseServiceKey ?? 'placeholder',
  clienteOpciones
);
