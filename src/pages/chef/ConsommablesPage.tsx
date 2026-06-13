import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useWorksite } from '@/hooks/useWorksite'
import { supabase } from '@/lib/supabase'
import type { Conteneur } from '@/types'
import ConsommablesSection from '@/components/ConsommablesSection'
import { Container, ChevronRight, Loader } from 'lucide-react'

export default function ConsommablesPage() {
  const navigate = useNavigate()
  const { worksite, operations, loading, error } = useWorksite()
  const opEnCours = operations.find(o => o.status === 'en_cours') ?? null

  const [conteneur, setConteneur] = useState<Conteneur | null>(null)

  useEffect(() => {
    if (!worksite?.conteneur_id) { setConteneur(null); return }
    supabase.from('conteneurs').select('*').eq('id', worksite.conteneur_id).single()
      .then(({ data }) => { if (data) setConteneur(data as Conteneur) })
  }, [worksite?.conteneur_id])

  if (loading) return (
    <div style={{ display: 'flex', justifyContent: 'center', paddingTop: '3rem' }}>
      <Loader size={28} style={{ animation: 'spin 1s linear infinite', color: 'var(--color-texte-doux)' }} />
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )

  if (error || !worksite) return (
    <div className="card" style={{ textAlign: 'center', padding: '2rem', color: 'var(--color-texte-doux)' }}>
      <p>{error ?? 'Aucun chantier actif.'}</p>
    </div>
  )

  return (
    <div>
      {/* Bouton inventaire conteneur */}
      {conteneur && (
        <button
          onClick={() => navigate(`/chef/conteneur/${conteneur.id}`)}
          style={{
            width: '100%', display: 'flex', alignItems: 'center', gap: '1rem',
            padding: '1.1rem 1.25rem', marginBottom: '1.25rem',
            background: 'var(--color-ydem)', color: '#fff',
            border: 'none', borderRadius: '1rem',
            cursor: 'pointer', textAlign: 'left',
            boxShadow: '0 2px 8px rgba(63,160,214,0.35)',
          }}
        >
          <Container size={28} style={{ flexShrink: 0 }} />
          <div style={{ flex: 1 }}>
            <p style={{ margin: 0, fontWeight: 800, fontSize: '1.05rem' }}>
              Inventaire — {conteneur.name}
            </p>
            <p style={{ margin: '0.1rem 0 0', fontSize: '0.82rem', opacity: 0.85 }}>
              Voir le matériel disponible dans ce conteneur
            </p>
          </div>
          <ChevronRight size={22} style={{ flexShrink: 0 }} />
        </button>
      )}

      <div style={{ marginBottom: '1rem' }}>
        <h1 style={{ fontSize: '1.3rem', fontWeight: 700, margin: '0 0 0.2rem' }}>Consommables</h1>
        <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--color-texte-doux)' }}>
          {worksite.name}
        </p>
      </div>

      <ConsommablesSection
        worksiteId={worksite.id}
        operationId={opEnCours?.id ?? null}
        canAddVariance={true}
      />

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
