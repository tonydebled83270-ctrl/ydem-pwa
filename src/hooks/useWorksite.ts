import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import type { Worksite, Operation } from '@/types'

interface WorksiteData {
  worksite: Worksite | null
  operations: Operation[]
  loading: boolean
  error: string | null
  refresh: () => void
}

export function useWorksite(): WorksiteData {
  const [worksite,   setWorksite]   = useState<Worksite | null>(null)
  const [operations, setOperations] = useState<Operation[]>([])
  const [loading,    setLoading]    = useState(true)
  const [error,      setError]      = useState<string | null>(null)
  const [tick,       setTick]       = useState(0)

  function refresh() { setTick(t => t + 1) }

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)

    async function load() {
      /* Récupère l'ID de l'utilisateur connecté */
      const { data: { session } } = await supabase.auth.getSession()
      const userId = session?.user?.id

      let ws: Worksite | null = null

      /* 0. Chantier assigné directement au profil utilisateur (opérateur assigné par le chef) */
      if (userId) {
        const { data: profile } = await supabase
          .from('users')
          .select('current_worksite_id')
          .eq('id', userId)
          .maybeSingle()
        if (profile?.current_worksite_id) {
          const { data } = await supabase
            .from('worksites')
            .select('*')
            .eq('id', profile.current_worksite_id)
            .neq('status', 'termine')
            .maybeSingle()
          if (data) ws = data as Worksite
        }
      }

      /* 1. Chantier assigné explicitement à cet utilisateur (chef référent) */
      if (!ws && userId) {
        const { data } = await supabase
          .from('worksites')
          .select('*')
          .eq('assigned_chef_id', userId)
          .neq('status', 'termine')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle()
        if (data) ws = data as Worksite
      }

      /* 2. Fallback : premier chantier "en_cours" */
      if (!ws) {
        const { data } = await supabase
          .from('worksites')
          .select('*')
          .eq('status', 'en_cours')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle()
        if (data) ws = data as Worksite
      }

      /* 3. Dernier recours : n'importe quel chantier non terminé */
      if (!ws) {
        const { data } = await supabase
          .from('worksites')
          .select('*')
          .neq('status', 'termine')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle()
        if (data) ws = data as Worksite
      }

      if (cancelled) return

      if (!ws) {
        setError('Aucun chantier actif trouvé.')
        setLoading(false)
        return
      }

      setWorksite(ws)
      await loadOperations(ws.id, cancelled)
    }

    async function loadOperations(worksiteId: string, isCancelled: boolean) {
      const { data: ops, error: opsErr } = await supabase
        .from('operations')
        .select('*')
        .eq('worksite_id', worksiteId)
        .order('"order"', { ascending: true })

      if (isCancelled) return

      if (opsErr) {
        setError('Impossible de charger les opérations.')
      } else {
        setOperations((ops ?? []) as Operation[])
      }
      setLoading(false)
    }

    load()
    return () => { cancelled = true }
  }, [tick])

  return { worksite, operations, loading, error, refresh }
}
