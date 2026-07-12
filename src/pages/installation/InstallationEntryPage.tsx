import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import { Loader } from 'lucide-react'

export default function InstallationEntryPage() {
  const { user }  = useAuth()
  const navigate  = useNavigate()
  const [status, setStatus] = useState('Chargement…')

  useEffect(() => {
    if (!user?.id) return
    async function route() {
      /* 1. Chantier actif : localStorage d'abord, puis profil */
      const lsWsId = localStorage.getItem('ydem_active_worksite')
      const { data: profile } = await supabase
        .from('users').select('current_worksite_id').eq('id', user!.id).maybeSingle()
      const wsId = lsWsId ?? profile?.current_worksite_id ?? null

      if (!wsId) {
        navigate('/chef/installation/vue', { replace: true }); return
      }

      /* 2. Installation active sur ce chantier */
      setStatus('Recherche de l\'installation…')
      const { data: inst } = await supabase
        .from('installations').select('id, chantier_id')
        .eq('chantier_id', wsId).eq('statut', 'actif').maybeSingle()

      if (!inst) {
        navigate(`/chef/installation/vue?wsid=${wsId}`, { replace: true }); return
      }

      /* 3. Journée d'aujourd'hui */
      setStatus('Vérification de la journée…')
      const today = new Date().toISOString().slice(0, 10)
      const { data: journee } = await supabase
        .from('journees_installation').select('id, heure_fin')
        .eq('installation_id', inst.id).eq('date', today).maybeSingle()

      if (!journee) {
        /* Pas encore de journée → démarrage du matin */
        navigate(`/chef/installation/demarrage?wsid=${wsId}`, { replace: true }); return
      }

      if (journee.heure_fin) {
        /* Journée clôturée → vue monitoring */
        navigate(`/chef/installation/vue?wsid=${wsId}`, { replace: true }); return
      }

      /* Journée en cours → suivi terrain */
      navigate(`/chef/installation/terrain?wsid=${wsId}`, { replace: true })
    }
    route()
  }, [user?.id])

  return (
    <div style={{
      minHeight: '100svh', background: '#f0f5f9',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      gap: 14, fontFamily: 'system-ui,-apple-system,sans-serif',
    }}>
      <Loader size={28} color="#3FA0D6" style={{ animation: 'spin 1s linear infinite' }} />
      <p style={{ margin: 0, fontSize: '0.85rem', color: '#94a3b8', fontWeight: 500 }}>{status}</p>
      <style>{`@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}`}</style>
    </div>
  )
}
