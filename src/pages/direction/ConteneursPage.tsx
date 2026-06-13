import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase'
import type { Conteneur } from '@/types'
import { Container, Plus, ChevronRight, Loader, X, CheckCircle } from 'lucide-react'

export default function ConteneursPage() {
  const navigate = useNavigate()
  const [conteneurs, setConteneurs] = useState<Conteneur[]>([])
  const [loading,    setLoading]    = useState(true)

  /* Formulaire nouveau conteneur */
  const [showForm, setShowForm] = useState(false)
  const [nom,      setNom]      = useState('')
  const [desc,     setDesc]     = useState('')
  const [creating, setCreating] = useState(false)
  const [created,  setCreated]  = useState(false)

  async function load() {
    const { data } = await supabase
      .from('conteneurs')
      .select('*')
      .order('created_at', { ascending: false })
    setConteneurs((data ?? []) as Conteneur[])
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  async function creer() {
    if (!nom.trim()) return
    setCreating(true)
    const { data } = await supabase
      .from('conteneurs')
      .insert({ name: nom.trim(), description: desc.trim() || null })
      .select().single()
    setCreating(false)
    if (data) {
      setCreated(true)
      setTimeout(() => {
        setCreated(false); setShowForm(false); setNom(''); setDesc('')
        navigate(`/direction/conteneur/${data.id}`)
      }, 1000)
    }
  }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
        <h1 style={{ fontSize: '1.3rem', fontWeight: 700, margin: 0 }}>Conteneurs</h1>
        <button
          className="btn btn-primary"
          style={{ minHeight: '2.5rem', padding: '0.5rem 1rem', fontSize: '0.9rem', gap: '0.35rem' }}
          onClick={() => setShowForm(true)}
        >
          <Plus size={17} />
          Nouveau
        </button>
      </div>

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', paddingTop: '3rem' }}>
          <Loader size={26} style={{ animation: 'spin 1s linear infinite', color: 'var(--color-texte-doux)' }} />
        </div>
      ) : conteneurs.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '2.5rem 1.25rem', color: 'var(--color-texte-doux)' }}>
          <Container size={40} style={{ margin: '0 auto 0.75rem', color: 'var(--color-ydem)', display: 'block' }} />
          <p style={{ margin: '0 0 1rem', fontWeight: 500 }}>Aucun conteneur pour l'instant.</p>
          <button className="btn btn-primary btn-lg" onClick={() => setShowForm(true)}>
            <Plus size={18} /> Créer le premier conteneur
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {conteneurs.map(c => (
            <button
              key={c.id}
              className="card"
              onClick={() => navigate(`/direction/conteneur/${c.id}`)}
              style={{ textAlign: 'left', cursor: 'pointer', width: '100%', display: 'flex', alignItems: 'center', gap: '1rem' }}
            >
              <Container size={28} color="var(--color-ydem)" style={{ flexShrink: 0 }} />
              <div style={{ flex: 1 }}>
                <p style={{ margin: 0, fontWeight: 700, fontSize: '1rem' }}>{c.name}</p>
                {c.description && (
                  <p style={{ margin: '0.15rem 0 0', fontSize: '0.82rem', color: 'var(--color-texte-doux)' }}>
                    {c.description}
                  </p>
                )}
              </div>
              <ChevronRight size={18} color="var(--color-texte-doux)" style={{ flexShrink: 0 }} />
            </button>
          ))}
        </div>
      )}

      {/* Formulaire nouveau conteneur */}
      {showForm && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 400, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'flex-end' }}>
          <div style={{ background: 'var(--color-surface)', width: '100%', borderRadius: '1.25rem 1.25rem 0 0', padding: '1.5rem 1.5rem 2.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>Nouveau conteneur</h2>
              <button onClick={() => setShowForm(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.25rem', color: 'var(--color-texte-doux)' }}>
                <X size={22} />
              </button>
            </div>

            <div>
              <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>
                Nom du conteneur *
              </label>
              <input
                className="input"
                value={nom}
                onChange={e => setNom(e.target.value)}
                placeholder="Ex : Conteneur 1, Camion bleu…"
                autoFocus
              />
            </div>

            <div>
              <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.35rem', fontSize: '0.9rem' }}>
                Description (optionnel)
              </label>
              <input
                className="input"
                value={desc}
                onChange={e => setDesc(e.target.value)}
                placeholder="Ex : Plateau 20 pieds, base Marseille"
              />
            </div>

            <button
              className="btn btn-primary btn-lg btn-full"
              onClick={creer}
              disabled={creating || !nom.trim()}
            >
              {creating
                ? <Loader size={18} style={{ animation: 'spin 1s linear infinite' }} />
                : created
                ? <><CheckCircle size={18} /> Créé !</>
                : <><Plus size={18} /> Créer et configurer l'inventaire</>}
            </button>
          </div>
        </div>
      )}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
