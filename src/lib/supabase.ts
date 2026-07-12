import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://placeholder.supabase.co'
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'placeholder-key'

if (!import.meta.env.VITE_SUPABASE_URL || !import.meta.env.VITE_SUPABASE_ANON_KEY) {
  console.warn('⚠️  Variables Supabase manquantes — crée un fichier .env avec VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY.')
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    // Durée de vie du token d'accès : 7 jours (en secondes)
    // Configurer aussi dans Supabase Dashboard → Auth → JWT Expiry
    storageKey: 'ydem-auth',
  },
})
