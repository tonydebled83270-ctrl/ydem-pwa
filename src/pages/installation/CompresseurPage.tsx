import { useState, useEffect } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { useInstallation } from '@/hooks/useInstallation'
import { fmtDuree } from '@/services/bleService'
import { ChevronLeft, Fuel, Loader, Check } from 'lucide-react'

function PctBar({ pct }: { pct: number }) {
  const color = pct > 30 ? '#16a34a' : pct > 15 ? '#ea580c' : '#dc2626'
  return (
    <div style={{ height: 14, background: '#334155', borderRadius: 999, overflow: 'hidden', margin: '0.75rem 0' }}>
      <div style={{ height: '100%', width: `${Math.min(100, pct)}%`, background: color, borderRadius: 999, transition: 'width 0.6s' }} />
    </div>
  )
}

export default function CompresseurPage() {
  const { id: instEqId } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { user }  = useAuth()
  const [worksiteId, setWorksiteId] = useState<string | null>(null)
  const [newGNR, setNewGNR] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved,  setSaved]  = useState(false)

  useEffect(() => {
    if (user?.id) {
      supabase.from('users').select('current_worksite_id').eq('id', user.id).maybeSingle()
        .then(({ data }) => { if (data?.current_worksite_id) setWorksiteId(data.current_worksite_id) })
    }
  }, [user?.id])

  const inst = useInstallation(worksiteId)
  const cmp  = inst.compresseurs.find(c => c.id === instEqId)

  if (inst.loading || !cmp) return (
    <div style={{ minHeight: '100svh', background: '#0f172a', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <Loader size={28} style={{ animation: 'spin 1s linear infinite', color: '#64748b' }} />
      <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
    </div>
  )

  const gnrL     = inst.gnrLitresRestant(cmp.id)
  const capacite = cmp.niveau_gnr_depart ?? cmp.equipements?.capacite_gnr ?? 0
  const gnrPct   = capacite > 0 ? (gnrL / capacite) * 100 : 0
  const autoH    = inst.gnrAutonomieH(cmp.id)
  const gnrColor = gnrPct > 30 ? '#16a34a' : gnrPct > 15 ? '#ea580c' : '#dc2626'

  /* Sableuses alimentées par ce compresseur */
  const mes_sableuses = inst.sableuses.filter(sb => sb.equipement_parent_id === cmp.equipement_id)
  const nbActives     = mes_sableuses.filter(sb => inst.isActive(sb.id)).length

  const eq = cmp.equipements
  const consoActuelle = eq ? (
    nbActives === 0 ? eq.conso_ralenti
    : nbActives === 1 ? eq.conso_1_sableuse
    : nbActives === 2 ? eq.conso_2_sableuses
    : nbActives === 3 ? eq.conso_3_sableuses
    : eq.conso_4_sableuses
  ) : null

  async function saisirGNR() {
    const val = parseFloat(newGNR)
    if (isNaN(val) || val < 0 || !instEqId) return
    setSaving(true)
    await supabase.from('installation_equipements').update({ niveau_gnr_depart: val }).eq('id', instEqId)
    setSaving(false); setSaved(true)
    setNewGNR('')
    await inst.refresh()
    setTimeout(() => setSaved(false), 2000)
  }

  return (
    <div style={{ minHeight: '100svh', background: '#0f172a', color: '#fff', display: 'flex', flexDirection: 'column' }}>
      <header style={{ background: '#1e293b', borderBottom: '1px solid #334155', padding: '0.85rem 1rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        <button onClick={() => navigate(-1)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', lineHeight: 0 }}>
          <ChevronLeft size={24} />
        </button>
        <Fuel size={20} color="#3b82f6" />
        <span style={{ flex: 1, fontWeight: 700, fontSize: '1rem' }}>{eq?.nom ?? 'Compresseur'}</span>
      </header>

      <div style={{ flex: 1, padding: '1rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>

        {/* Infos équipement */}
        {eq && (
          <div style={{ background: '#1e293b', borderRadius: '0.85rem', padding: '1rem', border: '1px solid #334155' }}>
            <p style={{ margin: '0 0 0.2rem', fontWeight: 700, fontSize: '1rem' }}>{eq.nom}</p>
            <p style={{ margin: 0, fontSize: '0.82rem', color: '#64748b' }}>
              {eq.marque} {eq.modele}
              {eq.capacite_gnr ? ` · Réservoir ${eq.capacite_gnr} L` : ''}
            </p>
          </div>
        )}

        {/* Niveau GNR */}
        <div style={{ background: '#1e293b', borderRadius: '0.85rem', padding: '1rem', border: `2px solid ${gnrColor}40` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ margin: 0, fontSize: '0.85rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Niveau GNR</h2>
            <span style={{ color: gnrColor, fontWeight: 800, fontSize: '1.3rem' }}>{Math.round(gnrL)} L</span>
          </div>
          <PctBar pct={gnrPct} />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', color: '#64748b' }}>
            <span>0 L</span>
            <span>{Math.round(gnrPct)} % — {capacite} L maxi</span>
          </div>
          {autoH != null && (
            <div style={{ marginTop: '0.75rem', padding: '0.6rem 0.85rem', background: '#0f172a', borderRadius: '0.6rem', display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.82rem', color: '#64748b' }}>Autonomie estimée</span>
              <span style={{ fontWeight: 700, color: autoH < 1.5 ? '#dc2626' : autoH < 3 ? '#ea580c' : '#4ade80', fontSize: '0.9rem' }}>{fmtDuree(autoH)}</span>
            </div>
          )}
        </div>

        {/* Consommation actuelle */}
        <div style={{ background: '#1e293b', borderRadius: '0.85rem', padding: '1rem', border: '1px solid #334155' }}>
          <h2 style={{ margin: '0 0 0.75rem', fontSize: '0.85rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Consommation actuelle</h2>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
            <div style={{ background: '#0f172a', borderRadius: '0.6rem', padding: '0.75rem', textAlign: 'center' }}>
              <p style={{ margin: 0, fontSize: '0.65rem', color: '#64748b', textTransform: 'uppercase' }}>Sableuses actives</p>
              <p style={{ margin: '0.2rem 0 0', fontWeight: 700, fontSize: '1.4rem', color: nbActives > 0 ? '#4ade80' : '#64748b' }}>{nbActives}</p>
            </div>
            <div style={{ background: '#0f172a', borderRadius: '0.6rem', padding: '0.75rem', textAlign: 'center' }}>
              <p style={{ margin: 0, fontSize: '0.65rem', color: '#64748b', textTransform: 'uppercase' }}>Conso. L/h</p>
              <p style={{ margin: '0.2rem 0 0', fontWeight: 700, fontSize: '1.4rem', color: '#e2e8f0' }}>{consoActuelle ?? '—'}</p>
            </div>
          </div>
          {eq && (
            <div style={{ marginTop: '0.6rem', fontSize: '0.75rem', color: '#475569', lineHeight: 1.6 }}>
              Ralenti: {eq.conso_ralenti ?? '—'} L/h ·
              1 sb: {eq.conso_1_sableuse ?? '—'} ·
              2 sb: {eq.conso_2_sableuses ?? '—'} ·
              3 sb: {eq.conso_3_sableuses ?? '—'} ·
              4 sb: {eq.conso_4_sableuses ?? '—'}
            </div>
          )}
        </div>

        {/* Sableuses liées */}
        {mes_sableuses.length > 0 && (
          <div style={{ background: '#1e293b', borderRadius: '0.85rem', padding: '1rem', border: '1px solid #334155' }}>
            <h2 style={{ margin: '0 0 0.65rem', fontSize: '0.85rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Sableuses alimentées</h2>
            {mes_sableuses.map(sb => {
              const active = inst.isActive(sb.id)
              return (
                <div key={sb.id} style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '0.5rem 0', borderBottom: '1px solid #334155' }}>
                  <div style={{ width: 10, height: 10, borderRadius: '50%', background: active ? '#16a34a' : '#334155', flexShrink: 0 }} />
                  <span style={{ flex: 1, fontSize: '0.88rem', fontWeight: 600 }}>{sb.equipements?.nom}</span>
                  <span style={{ fontSize: '0.78rem', color: '#64748b' }}>{fmtDuree(inst.sableuseDureeTodayH(sb.id))} aujourd'hui</span>
                </div>
              )
            })}
          </div>
        )}

        {/* Saisie manuelle niveau GNR */}
        <div style={{ background: '#1e293b', borderRadius: '0.85rem', padding: '1rem', border: '1px solid #334155' }}>
          <h2 style={{ margin: '0 0 0.65rem', fontSize: '0.85rem', fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Saisie manuelle GNR</h2>
          <p style={{ margin: '0 0 0.75rem', fontSize: '0.8rem', color: '#64748b' }}>
            Après remplissage, saisir le nouveau niveau mesuré pour recalibrer l'autonomie.
          </p>
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <input type="number" min="0" value={newGNR} onChange={e => setNewGNR(e.target.value)}
              placeholder="Litres actuels"
              style={{ flex: 1, background: '#0f172a', border: '1.5px solid #334155', color: '#fff', borderRadius: '0.55rem', padding: '0.75rem 0.9rem', fontSize: '1rem', textAlign: 'center', fontWeight: 700, minHeight: '56px' }} />
            <span style={{ color: '#64748b', fontWeight: 700 }}>L</span>
            <button onClick={saisirGNR} disabled={saving || !newGNR}
              style={{ minHeight: '56px', padding: '0.75rem 1.1rem', background: saved ? '#16a34a' : '#3FA0D6', color: '#fff', border: 'none', borderRadius: '0.55rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.4rem', opacity: !newGNR ? 0.4 : 1 }}>
              {saving ? <Loader size={16} style={{ animation: 'spin 1s linear infinite' }} /> : saved ? <Check size={16} /> : 'OK'}
            </button>
          </div>
        </div>
      </div>
      <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
    </div>
  )
}
