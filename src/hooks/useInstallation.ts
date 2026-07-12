import { useState, useEffect, useCallback, useRef } from 'react'
import { supabase } from '@/lib/supabase'
import type {
  Installation, InstallationEquipement, SessionSableuse, Equipement,
  RechargeAbrasif, PleinGNR, AnomalieMateriel,
} from '@/types'
import { etatGNR, etatTremie, etatSeau, type EtatEquipement } from '@/lib/alertes'

/* ── Taux de conso GNR selon nb de sableuses actives ── */
function gnrConsommationRate(eq: Equipement, nbActives: number): number {
  if (nbActives === 0) return eq.conso_ralenti ?? 0
  if (nbActives === 1) return eq.conso_1_sableuse ?? eq.conso_ralenti ?? 0
  if (nbActives === 2) return eq.conso_2_sableuses ?? eq.conso_1_sableuse ?? 0
  if (nbActives === 3) return eq.conso_3_sableuses ?? eq.conso_2_sableuses ?? 0
  return eq.conso_4_sableuses ?? eq.conso_3_sableuses ?? 0
}

/* ── GNR consommé par intégration sur les intervalles de sessions ── */
function calcGNRConsumed(sessions: SessionSableuse[], compresseur: Equipement): number {
  const events: { t: number; delta: number }[] = []
  const now = Date.now()
  for (const s of sessions) {
    events.push({ t: new Date(s.debut).getTime(), delta: +1 })
    events.push({ t: s.fin ? new Date(s.fin).getTime() : now, delta: -1 })
  }
  events.sort((a, b) => a.t - b.t)
  let consumed = 0, active = 0, lastT: number | null = null
  for (const ev of events) {
    if (lastT !== null && active > 0) {
      consumed += ((ev.t - lastT) / 3_600_000) * gnrConsommationRate(compresseur, active)
    }
    active += ev.delta
    lastT = ev.t
  }
  return consumed
}

/* ── Abrasif consommé pour une liste de sableuses ── */
function calcAbrasifConsumed(
  sableuses: InstallationEquipement[],
  sessions: SessionSableuse[],
): number {
  let total = 0
  const now = Date.now()
  for (const sb of sableuses) {
    const debit = sb.equipements?.debit_abrasif_kg_h ?? 0
    if (!debit) continue
    for (const s of sessions.filter(s => s.installation_equipement_id === sb.id)) {
      const debut = new Date(s.debut).getTime()
      const fin   = s.fin ? new Date(s.fin).getTime() : now
      total += ((fin - debut) / 3_600_000) * debit
    }
  }
  return total
}

function sessionDurationH(sessions: SessionSableuse[], instEqId: string): number {
  const now = Date.now()
  return sessions
    .filter(s => s.installation_equipement_id === instEqId)
    .reduce((acc, s) => {
      const fin = s.fin ? new Date(s.fin).getTime() : now
      return acc + (fin - new Date(s.debut).getTime()) / 3_600_000
    }, 0)
}

function sessionDurationTodayH(sessions: SessionSableuse[], instEqId: string): number {
  const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0)
  const now = Date.now()
  return sessions
    .filter(s => s.installation_equipement_id === instEqId)
    .reduce((acc, s) => {
      const debut = Math.max(new Date(s.debut).getTime(), todayStart.getTime())
      const fin   = s.fin ? new Date(s.fin).getTime() : now
      return acc + Math.max(0, (fin - debut) / 3_600_000)
    }, 0)
}

/* ══════════════════════════ INTERFACE ══════════════════════════ */
export interface InstallationState {
  loading:        boolean
  installation:   Installation | null
  compresseurs:   InstallationEquipement[]
  tremies:        InstallationEquipement[]
  sableuses:      InstallationEquipement[]
  depoussiéreurs: InstallationEquipement[]
  sessions:       SessionSableuse[]
  rechargesAbrasif: RechargeAbrasif[]
  pleinsGNR:        PleinGNR[]
  anomalies:        AnomalieMateriel[]
  alertesCount:   number
  /* Calculs globaux */
  abrasifKgRestant:   number
  abrasifPct:         number
  abrasifAutonomieH:  number | null
  abrasifDispo:       number
  /* Calculs par équipement */
  gnrLitresRestant:   (compresseurInstEqId: string) => number
  gnrAutonomieH:      (compresseurInstEqId: string) => number | null
  tremieKgRestant:    (tremieInstEqId: string) => number
  sableuseDureeH:     (id: string) => number
  sableuseDureeTodayH:(id: string) => number
  isActive:           (id: string) => boolean
  /* Partage et alertes */
  sharingMap:         Map<string, InstallationEquipement[]>
  etatIE:             (ie: InstallationEquipement) => EtatEquipement
  alertesIECount:     number
  /* Actions */
  startSableuse:      (instEqId: string) => Promise<void>
  stopSableuse:       (instEqId: string) => Promise<void>
  stopAll:            () => Promise<void>
  addRechargeAbrasif: (instEqId: string, kg: number, userId?: string, note?: string) => Promise<void>
  addPleinGNR:        (instEqId: string, litres: number, userId?: string, note?: string) => Promise<void>
  addAnomalie:        (instEqId: string | null, type: string, desc: string, severite: string, userId?: string) => Promise<void>
  refresh:            () => Promise<void>
}

/* ══════════════════════════ HOOK ══════════════════════════════ */
export function useInstallation(
  worksiteId:     string | null | undefined,
  installationId?: string | null,
): InstallationState {
  const [loading,          setLoading]          = useState(true)
  const [installation,     setInstallation]     = useState<Installation | null>(null)
  const [allIE,            setAllIE]            = useState<InstallationEquipement[]>([])
  const [sessions,         setSessions]         = useState<SessionSableuse[]>([])
  const [rechargesAbrasif, setRechargesAbrasif] = useState<RechargeAbrasif[]>([])
  const [pleinsGNR,        setPleinsGNR]        = useState<PleinGNR[]>([])
  const [anomalies,        setAnomalies]        = useState<AnomalieMateriel[]>([])
  const [alertesCount,     setAlertesCount]     = useState(0)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const load = useCallback(async () => {
    if (!worksiteId && !installationId) { setLoading(false); return }

    /* Si on a l'ID direct de l'installation, on l'utilise (priorité) */
    const { data: inst } = installationId
      ? await supabase.from('installations').select('*').eq('id', installationId).maybeSingle()
      : await supabase.from('installations').select('*').eq('chantier_id', worksiteId!).eq('statut', 'actif').maybeSingle()

    if (!inst) {
      setInstallation(null); setAllIE([]); setSessions([])
      setRechargesAbrasif([]); setPleinsGNR([]); setAnomalies([])
      setLoading(false); return
    }
    setInstallation(inst as Installation)

    const { data: ieData } = await supabase
      .from('installation_equipements')
      .select('*, equipements(*)')
      .eq('installation_id', inst.id)

    const ies = (ieData ?? []) as InstallationEquipement[]
    setAllIE(ies)

    if (ies.length > 0) {
      const ids = ies.map(i => i.id)

      const [sessRes, rechargesRes, pleinsRes, anomaliesRes, alertesRes] = await Promise.all([
        supabase.from('sessions_sableuse').select('*').in('installation_equipement_id', ids).order('debut'),
        supabase.from('recharges_abrasif').select('*').eq('installation_id', inst.id).order('created_at'),
        supabase.from('pleins_gnr').select('*').eq('installation_id', inst.id).order('created_at'),
        supabase.from('anomalies_materiel').select('*').eq('installation_id', inst.id).order('created_at', { ascending: false }),
        supabase.from('alertes').select('id', { count: 'exact', head: true }).eq('installation_id', inst.id).eq('acquittee', false),
      ])

      setSessions((sessRes.data ?? []) as SessionSableuse[])
      setRechargesAbrasif((rechargesRes.data ?? []) as RechargeAbrasif[])
      setPleinsGNR((pleinsRes.data ?? []) as PleinGNR[])
      setAnomalies((anomaliesRes.data ?? []) as AnomalieMateriel[])
      setAlertesCount(
        (alertesRes.count ?? 0) +
        ((anomaliesRes.data ?? []) as AnomalieMateriel[]).filter(a => a.statut === 'ouverte').length
      )
    }
    setLoading(false)
  }, [worksiteId, installationId])

  useEffect(() => {
    load()
    timerRef.current = setInterval(load, 30_000)
    return () => { if (timerRef.current) clearInterval(timerRef.current) }
  }, [load])

  /* ── Dérivés ── */
  const compresseurs   = allIE.filter(ie => ie.equipements?.type === 'compresseur')
  const tremies        = allIE.filter(ie => ie.equipements?.type === 'tremie')
  const sableuses      = allIE.filter(ie => ie.equipements?.type === 'sableuse')
  const depoussiéreurs = allIE.filter(ie => ie.equipements?.type === 'depoussiéreur')

  const totalRechargesKg = rechargesAbrasif.reduce((s, r) => s + r.kg_ajoutes, 0)
  const abrasifDispo     = tremies.reduce((s, t) => s + (t.quantite_abrasif_depart ?? 0), 0) + totalRechargesKg
  const abrasifConsumed  = calcAbrasifConsumed(sableuses, sessions)
  const abrasifKgRestant = Math.max(0, abrasifDispo - abrasifConsumed)
  const abrasifPct       = abrasifDispo > 0 ? (abrasifKgRestant / abrasifDispo) * 100 : 0
  const activeSableuses  = sableuses.filter(sb => sessions.some(s => s.installation_equipement_id === sb.id && !s.fin))
  const currentDebit     = activeSableuses.reduce((s, sb) => s + (sb.equipements?.debit_abrasif_kg_h ?? 0), 0)
  const abrasifAutonomieH = currentDebit > 0 ? abrasifKgRestant / currentDebit : null

  /* Niveau restant par trémie (heuristique : première moitié → T1, reste → T2) */
  function tremieKgRestant(tremieInstEqId: string): number {
    const tremie = tremies.find(t => t.id === tremieInstEqId)
    if (!tremie) return 0
    const initial = tremie.quantite_abrasif_depart ?? 0
    const recharges = rechargesAbrasif
      .filter(r => r.installation_equipement_id === tremieInstEqId)
      .reduce((s, r) => s + r.kg_ajoutes, 0)
    const idx = tremies.indexOf(tremie)
    const half = Math.ceil(sableuses.length / 2)
    const mySableuses = sableuses.filter((_, i) => idx === 0 ? i < half : i >= half)
    const consumed = calcAbrasifConsumed(mySableuses, sessions)
    return Math.max(0, initial + recharges - consumed)
  }

  function gnrLitresRestant(cmpId: string): number {
    const cmp = compresseurs.find(c => c.id === cmpId)
    if (!cmp || !cmp.equipements) return 0
    const totalPleins = pleinsGNR
      .filter(p => p.installation_equipement_id === cmpId)
      .reduce((s, p) => s + p.litres_ajoutes, 0)
    const cmpSableuses = sableuses.filter(sb => sb.compresseur_ie_id === cmp.id)
    const cmpSessions  = sessions.filter(s => cmpSableuses.some(sb => sb.id === s.installation_equipement_id))
    const consumed = calcGNRConsumed(cmpSessions, cmp.equipements)
    return Math.max(0, (cmp.niveau_gnr_depart ?? 0) + totalPleins - consumed)
  }

  function gnrAutonomieH(cmpId: string): number | null {
    const cmp = compresseurs.find(c => c.id === cmpId)
    if (!cmp || !cmp.equipements) return null
    const nbActives = activeSableuses.filter(sb => sb.compresseur_ie_id === cmp.id).length
    const rate = gnrConsommationRate(cmp.equipements, nbActives)
    if (rate <= 0) return null
    return gnrLitresRestant(cmpId) / rate
  }

  const isActive = (id: string) => sessions.some(s => s.installation_equipement_id === id && !s.fin)

  /* ── Carte de partage : ieId → sableuses qui le référencent ── */
  const sharingMap = new Map<string, InstallationEquipement[]>()
  for (const sb of sableuses) {
    for (const refId of [sb.compresseur_ie_id, sb.tremie_ie_id, sb.depoussiéreur_ie_id]) {
      if (!refId) continue
      const list = sharingMap.get(refId) ?? []
      list.push(sb)
      sharingMap.set(refId, list)
    }
  }

  /* ── État d'alerte d'un IE (GNR, trémie, seau) ── */
  function etatIE(ie: InstallationEquipement): EtatEquipement {
    const type = ie.equipements?.type
    if (type === 'compresseur') {
      const litres = gnrLitresRestant(ie.id)
      const capacite = ie.equipements?.capacite_gnr ?? 300
      const autoH = gnrAutonomieH(ie.id)
      return etatGNR(litres, capacite, autoH)
    }
    if (type === 'tremie') {
      const kg = tremieKgRestant(ie.id)
      const total = (ie.quantite_abrasif_depart ?? 0) +
        rechargesAbrasif.filter(r => r.installation_equipement_id === ie.id).reduce((s, r) => s + r.kg_ajoutes, 0)
      return etatTremie(kg, total, currentDebit)
    }
    if (type === 'depoussiéreur') {
      const fillPct = Math.min(100, Math.round((abrasifConsumed / (ie.equipements?.volume_seau ?? 150)) * 100))
      return etatSeau(fillPct)
    }
    return { niveau: 'ok', valeur: 100, autonomieH: null }
  }

  /* Compte les IEs uniques en alerte (warning ou danger) */
  const alertesIECount = [...compresseurs, ...tremies, ...depoussiéreurs]
    .filter(ie => etatIE(ie).niveau !== 'ok').length

  /* ── Actions ── */
  async function startSableuse(instEqId: string) {
    if (isActive(instEqId)) return
    await supabase.from('sessions_sableuse').insert({
      installation_equipement_id: instEqId,
      debut: new Date().toISOString(),
      source: 'manuel',
    })
    await load()
  }

  async function stopSableuse(instEqId: string) {
    const active = sessions.find(s => s.installation_equipement_id === instEqId && !s.fin)
    if (!active) return
    const fin = new Date()
    await supabase.from('sessions_sableuse').update({
      fin: fin.toISOString(),
      duree_secondes: Math.round((fin.getTime() - new Date(active.debut).getTime()) / 1000),
    }).eq('id', active.id)
    await load()
  }

  async function stopAll() {
    const openSessions = sessions.filter(s => !s.fin)
    if (openSessions.length === 0) return
    const fin = new Date().toISOString()
    await Promise.all(openSessions.map(s =>
      supabase.from('sessions_sableuse').update({
        fin,
        duree_secondes: Math.round((new Date(fin).getTime() - new Date(s.debut).getTime()) / 1000),
      }).eq('id', s.id)
    ))
    await load()
  }

  async function addRechargeAbrasif(instEqId: string, kg: number, userId?: string, note?: string) {
    if (!installation) return
    await supabase.from('recharges_abrasif').insert({
      installation_id: installation.id,
      installation_equipement_id: instEqId,
      kg_ajoutes: kg,
      note: note ?? null,
      created_by: userId ?? null,
      created_at: new Date().toISOString(),
    })
    await load()
  }

  async function addPleinGNR(instEqId: string, litres: number, userId?: string, note?: string) {
    if (!installation) return
    await supabase.from('pleins_gnr').insert({
      installation_id: installation.id,
      installation_equipement_id: instEqId,
      litres_ajoutes: litres,
      note: note ?? null,
      created_by: userId ?? null,
      created_at: new Date().toISOString(),
    })
    await load()
  }

  async function addAnomalie(
    instEqId: string | null,
    type: string,
    desc: string,
    severite: string,
    userId?: string,
  ) {
    if (!installation) return
    await supabase.from('anomalies_materiel').insert({
      installation_id: installation.id,
      installation_equipement_id: instEqId,
      type,
      description: desc,
      severite,
      statut: 'ouverte',
      created_by: userId ?? null,
      created_at: new Date().toISOString(),
    })
    await load()
  }

  return {
    loading, installation, compresseurs, tremies, sableuses, depoussiéreurs,
    sessions, rechargesAbrasif, pleinsGNR, anomalies, alertesCount,
    abrasifKgRestant, abrasifPct, abrasifAutonomieH, abrasifDispo,
    gnrLitresRestant, gnrAutonomieH, tremieKgRestant,
    sableuseDureeH:      (id) => sessionDurationH(sessions, id),
    sableuseDureeTodayH: (id) => sessionDurationTodayH(sessions, id),
    isActive,
    startSableuse, stopSableuse, stopAll,
    addRechargeAbrasif, addPleinGNR, addAnomalie,
    refresh: load,
    sharingMap, etatIE, alertesIECount,
  }
}
