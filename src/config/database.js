import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  throw new Error('Faltan variables de entorno: SUPABASE_URL y/o SUPABASE_SERVICE_ROLE_KEY');
}

const clienteOpciones = {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
    detectSessionInUrl: false,
  },
};

// Cliente principal para auth (signIn, signUp, getUser)
export const supabase = createClient(supabaseUrl, supabaseServiceKey, clienteOpciones);

// Cliente separado para queries de BD — nunca toca auth, siempre usa service_role
export const db = createClient(supabaseUrl, supabaseServiceKey, clienteOpciones);
