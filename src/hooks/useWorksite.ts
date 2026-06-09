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

/* Charge le premier chantier "en_cours" trouvé.
   En Phase 1, un seul chantier actif à la fois suffit.
   Phase future : sélection multi-chantiers. */
export function useWorksite(): WorksiteData {
  const [worksite, setWorksite] = useState<Worksite | null>(null)
  const [operations, setOperations] = useState<Operation[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)

  function refresh() {
    setTick(t => t + 1)
  }

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)

    async function load() {
      /* 1. Charge le chantier en cours */
      const { data: ws, error: wsErr } = await supabase
        .from('worksites')
        .select('*')
        .eq('status', 'en_cours')
        .order('created_at', { ascending: false })
        .limit(1)
        .single()

      if (cancelled) return

      if (wsErr || !ws) {
        /* Pas de chantier en cours — essaie n'importe quel chantier */
        const { data: any } = await supabase
          .from('worksites')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(1)
          .single()

        if (cancelled) return
        if (!any) {
          setError('Aucun chantier trouvé.')
          setLoading(false)
          return
        }
        setWorksite(any as Worksite)
        await loadOperations(any.id)
        return
      }

      setWorksite(ws as Worksite)
      await loadOperations(ws.id)
    }

    async function loadOperations(worksiteId: string) {
      const { data: ops, error: opsErr } = await supabase
        .from('operations')
        .select('*')
        .eq('worksite_id', worksiteId)
        .order('"order"', { ascending: true })

      if (cancelled) return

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
