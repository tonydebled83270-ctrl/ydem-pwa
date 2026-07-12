import { useState, useEffect, useRef } from 'react'
import { useWorksite } from '@/hooks/useWorksite'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import {
  Camera, CheckCircle, Circle, Loader, X, Image as ImageIcon,
  ChevronRight, Upload, RotateCcw, FlaskConical, Layers, FileText, ExternalLink,
} from 'lucide-react'
import { PHOTOS_OBLIGATOIRES, opLabel, type OperationType } from '@/types'

/* ── Types ───────────────────────────────────────────────────── */

interface Photo {
  id: string
  url: string
  type: string
  comment: string | null
  taken_at: string
  operation_id: string | null
}

interface AgrandieData { url: string; label: string; comment: string | null }

/* ── Sections du sélecteur ───────────────────────────────────── */

interface PhotoType {
  value: string
  label: string
  flask?: boolean    // icône flacon pour les lots
}

const SECTIONS: { id: string; label: string; types: PhotoType[] }[] = [
  {
    id: 'sablage',
    label: 'Sablage',
    types: [
      { value: 'avant_sablage',    label: 'Avant sablage — état initial' },
      { value: 'sablage_surface',  label: 'Surface sablée — résultat' },
      { value: 'sablage_rugosite', label: 'Mesure rugosité (peigne/comparateur)' },
      { value: 'detail_sablage',   label: 'Détail zone sablée' },
    ],
  },
  {
    id: 'peinture',
    label: 'Peinture',
    types: [
      { value: 'peinture_prep',  label: 'Zone préparée avant peinture' },
      { value: 'peinture_zone',  label: 'Zone peinte — résultat' },
      { value: 'peinture_wft',   label: 'Épaisseur mouillée (jauge WFT)' },
      { value: 'peinture_lot',   label: 'Étiquette du pot de peinture', flask: true },
    ],
  },
  {
    id: 'repli',
    label: 'Repli / Contrôle final',
    types: [
      { value: 'repli_dft',    label: 'Épaisseur sèche (appareil DFT)' },
      { value: 'repli_zone',   label: 'Zone livrée — vue d\'ensemble' },
      { value: 'repli_detail', label: 'Détail finition' },
    ],
  },
  {
    id: 'tolerie',
    label: 'Tôlerie / Chaudronnerie',
    types: [
      { value: 'tolerie_avant', label: 'Tôlerie — état avant travaux' },
      { value: 'tolerie_apres', label: 'Tôlerie — état après travaux' },
    ],
  },
  {
    id: 'autre',
    label: 'Autre',
    types: [
      { value: 'autre', label: 'Photo libre (sans catégorie)' },
    ],
  },
]

/* ── Compression ─────────────────────────────────────────────── */

async function compressImage(file: File, maxPx = 1600, quality = 0.82): Promise<Blob> {
  return new Promise(resolve => {
    const img = new Image()
    img.onload = () => {
      const ratio = maxPx / Math.max(img.width, img.height)
      const w = ratio < 1 ? Math.round(img.width  * ratio) : img.width
      const h = ratio < 1 ? Math.round(img.height * ratio) : img.height
      const canvas = document.createElement('canvas')
      canvas.width = w; canvas.height = h
      canvas.getContext('2d')!.drawImage(img, 0, 0, w, h)
      canvas.toBlob(blob => resolve(blob!), 'image/jpeg', quality)
    }
    img.src = URL.createObjectURL(file)
  })
}

/* ── Libellés ────────────────────────────────────────────────── */

const LABEL_MAP: Record<string, string> = {
  avant_sablage:    'Avant sablage',
  sablage_surface:  'Surface sablée',
  sablage_rugosite: 'Rugosité mesurée',
  detail_sablage:   'Détail sablage',
  peinture_prep:    'Préparation zone',
  peinture_wft:     'Jauge WFT',
  peinture_zone:    'Zone peinte',
  peinture_lot:     'Lot peinture',
  tolerie_avant:    'Tôlerie avant',
  tolerie_apres:    'Tôlerie après',
  repli_dft:        'Épaisseur DFT',
  repli_zone:       'Zone livrée',
  repli_detail:     'Détail finition',
  autre:            'Autre',
}

function typeLabel(type: string) {
  return LABEL_MAP[type] ?? type.replace(/_/g, ' ')
}

/* ── Bande de vignettes ──────────────────────────────────────── */

function PhotoStrip({ items, onTap }: { items: Photo[]; onTap: (p: Photo) => void }) {
  if (items.length === 0) return null
  return (
    <div style={{ display: 'flex', gap: '0.45rem', overflowX: 'auto', paddingBottom: '0.35rem' }}>
      {items.map(p => (
        <button key={p.id} onClick={() => onTap(p)}
          style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', border: 'none', padding: 0, cursor: 'pointer', background: 'none', gap: '0.2rem', width: '72px' }}>
          <div style={{ width: '72px', height: '72px', borderRadius: '0.5rem', overflow: 'hidden', background: '#e2e8f0' }}>
            <img src={p.url} alt={typeLabel(p.type)}
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
          </div>
          <span style={{ fontSize: '0.58rem', color: 'var(--color-texte-doux)', lineHeight: 1.2, textAlign: 'left', maxWidth: '72px', overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
            {p.comment || typeLabel(p.type)}
          </span>
        </button>
      ))}
    </div>
  )
}

/* ── Composant principal ──────────────────────────────────────── */

export default function PhotosPage() {
  const { user }                 = useAuth()
  const { worksite, operations } = useWorksite()
  const cameraRef                = useRef<HTMLInputElement>(null)
  const galleryRef               = useRef<HTMLInputElement>(null)
  const pdfRef                   = useRef<HTMLInputElement>(null)

  const [photos,       setPhotos]       = useState<Photo[]>([])
  const [loading,      setLoading]      = useState(true)
  const [showModal,    setShowModal]    = useState(false)
  const [typeChoisi,   setTypeChoisi]   = useState<string | null>(null)
  const [preview,      setPreview]      = useState<string | null>(null)
  const [fichier,      setFichier]      = useState<File | null>(null)
  const [commentaire,  setCommentaire]  = useState('')
  const [uploading,      setUploading]      = useState(false)
  const [uploadOk,       setUploadOk]       = useState(false)
  const [erreur,         setErreur]         = useState('')
  const [agrandie,       setAgrandie]       = useState<AgrandieData | null>(null)
  const [fromGalerie,    setFromGalerie]    = useState(false)
  const [showAllTypes,   setShowAllTypes]   = useState(false)
  const [visibleClient,  setVisibleClient]  = useState(false)

  /* Rapport Positector PDF */
  const [positectorPdfs, setPositectorPdfs] = useState<{ kind: string; url: string; at: string }[]>([])
  const [uploadingPdf,   setUploadingPdf]   = useState(false)
  const [pdfKindPending, setPdfKindPending] = useState<string | null>(null)
  const [pdfErreur,      setPdfErreur]      = useState('')

  const d     = new Date()
  const today = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`

  const opEnCours   = operations.find(o => o.status === 'en_cours') ?? null
  const isPeinture  = opEnCours?.type === 'peinture'
  const obligos     = opEnCours ? (PHOTOS_OBLIGATOIRES[opEnCours.type as OperationType] ?? []) : []
  const obligoTypes = new Set(obligos.map(o => o.type))

  const photosDuJour      = photos.filter(p => p.taken_at.startsWith(today))
  const photosAnterieures = photos.filter(p => !p.taken_at.startsWith(today))
  const photosLots        = photos.filter(p => p.type === 'peinture_lot')
  /* typesDone couvre toute l'opération (pas seulement aujourd'hui) */
  const photosOp    = opEnCours ? photos.filter(p => p.operation_id === opEnCours.id) : []
  const typesDone   = new Set(photosOp.map(p => p.type))
  const nbObligDone       = obligos.filter(o => typesDone.has(o.type)).length
  const allObligOk        = obligos.length === 0 || nbObligDone === obligos.length

  /* ── Chargement ─────────────────────────────────────────────── */

  async function load() {
    if (!worksite) { setLoading(false); return }
    setLoading(true)
    const opId = operations.find(o => o.status === 'en_cours')?.id ?? null
    const [{ data: ph }, { data: pdfs }] = await Promise.all([
      supabase.from('photos').select('id, url, type, comment, taken_at, operation_id')
        .eq('worksite_id', worksite.id).order('taken_at', { ascending: false }).limit(300),
      opId
        ? supabase.from('measurements').select('kind, photo_url, at')
            .eq('operation_id', opId)
            .in('kind', ['positector_rugosite', 'positector_dft'])
            .not('photo_url', 'is', null)
        : Promise.resolve({ data: [] }),
    ])
    setPhotos((ph ?? []) as Photo[])
    setPositectorPdfs(
      (pdfs ?? [])
        .filter((m: any) => m.photo_url)
        .map((m: any) => ({ kind: m.kind, url: m.photo_url, at: m.at }))
    )
    setLoading(false)
  }

  useEffect(() => { load() }, [worksite?.id, opEnCours?.id])

  /* ── Modal ───────────────────────────────────────────────────── */

  function ouvrirModal(typeForce?: string) {
    setShowModal(true)
    setTypeChoisi(typeForce ?? null)
    setPreview(null); setFichier(null)
    setCommentaire(''); setErreur(''); setUploadOk(false)
    setFromGalerie(false)
    setShowAllTypes(false)
    /* Photos obligatoires : incluses dans le rapport par défaut */
    const isObligo = typeForce ? (opEnCours ? (PHOTOS_OBLIGATOIRES[opEnCours.type as OperationType] ?? []).some(o => o.type === typeForce) : false) : false
    setVisibleClient(isObligo)
    if (typeForce) setTimeout(() => cameraRef.current?.click(), 60)
  }

  function fermerModal() { setShowModal(false); setFromGalerie(false) }

  function choisirType(type: string, galerie = false) {
    setTypeChoisi(type)
    setFromGalerie(false)
    setTimeout(() => (galerie ? galleryRef : cameraRef).current?.click(), 60)
  }

  function handleFichier(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setFichier(file); setPreview(URL.createObjectURL(file))
    e.target.value = ''
  }

  function recommencer() { setPreview(null); setFichier(null); setCommentaire(''); setErreur(''); setVisibleClient(false) }

  /* ── Upload ──────────────────────────────────────────────────── */

  async function uploadPhoto() {
    if (!fichier || !typeChoisi || !user || !worksite) return
    setUploading(true); setErreur('')
    try {
      const blob = await compressImage(fichier)
      const path = `${worksite.id}/${today}/${typeChoisi}_${Date.now()}.jpg`
      const { data: up, error: upErr } = await supabase.storage
        .from('photos')
        .upload(path, blob, { contentType: 'image/jpeg', upsert: false })
      if (upErr || !up) throw upErr ?? new Error('upload failed')
      const { data: pub } = supabase.storage.from('photos').getPublicUrl(up.path)
      const { error: dbErr } = await supabase.from('photos').insert({
        worksite_id:    worksite.id,
        operation_id:   opEnCours?.id ?? null,
        type:           typeChoisi,
        url:            pub.publicUrl,
        comment:        commentaire.trim() || null,
        legende:        commentaire.trim() || null,
        visible_client: visibleClient,
        taken_by:       user.id,
        taken_at:       new Date().toISOString(),
      })
      if (dbErr) throw dbErr
      setUploadOk(true)
      await load()
      setTimeout(() => { setUploadOk(false); fermerModal() }, 1400)
    } catch {
      setErreur('Envoi échoué. Vérifie ta connexion et réessaie.')
    }
    setUploading(false)
  }

  /* ── Upload Positector PDF ───────────────────────────────────── */

  async function uploadPositector(file: File, kind: string) {
    if (!user || !worksite || !opEnCours) return
    setUploadingPdf(true); setPdfErreur('')
    try {
      const ext  = file.name.split('.').pop() ?? 'pdf'
      const path = `positector/${worksite.id}/${opEnCours.id}_${kind}_${Date.now()}.${ext}`
      const { data: up, error: upErr } = await supabase.storage
        .from('photos')
        .upload(path, file, { contentType: 'application/pdf', upsert: false })
      if (upErr || !up) throw upErr ?? new Error('upload failed')
      const { data: pub } = supabase.storage.from('photos').getPublicUrl(up.path)
      const { error: dbErr } = await supabase.from('measurements').insert({
        operation_id: opEnCours.id,
        kind,
        value:     0,
        unit:      'pdf',
        photo_url: pub.publicUrl,
        at:        new Date().toISOString(),
        by:        user.id,
      })
      if (dbErr) throw dbErr
      await load()
    } catch {
      setPdfErreur('Envoi échoué. Vérifie ta connexion.')
    }
    setUploadingPdf(false); setPdfKindPending(null)
  }

  function handlePdfInput(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file || !pdfKindPending) return
    e.target.value = ''
    uploadPositector(file, pdfKindPending)
  }

  /* ── Rendu ───────────────────────────────────────────────────── */

  return (
    <div style={{ paddingBottom: '1rem' }}>

      {/* En-tête */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.85rem' }}>
        <h1 style={{ fontSize: '1.3rem', fontWeight: 700, margin: 0 }}>Photos</h1>
        {opEnCours && (
          <span style={{ fontSize: '0.75rem', background: 'var(--color-ydem-light)', color: 'var(--color-ydem-dark)', padding: '0.2rem 0.6rem', borderRadius: '999px', fontWeight: 700 }}>
            {opLabel(opEnCours)}
          </span>
        )}
      </div>

      {/* ── Lots peinture (peinture uniquement) ── */}
      {isPeinture && (
        <div className="card" style={{ marginBottom: '0.85rem', border: '1.5px solid #c084fc', background: '#faf5ff' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.55rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <FlaskConical size={15} color="#7c3aed" />
              <span style={{ fontWeight: 700, fontSize: '0.85rem', color: '#4c1d95' }}>Lots de peinture</span>
              {photosLots.length > 0 && (
                <span style={{ fontSize: '0.68rem', background: '#7c3aed', color: '#fff', borderRadius: '999px', padding: '0.05rem 0.4rem', fontWeight: 700 }}>
                  {photosLots.length}
                </span>
              )}
            </div>
            <button onClick={() => ouvrirModal('peinture_lot')}
              style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', background: '#7c3aed', color: '#fff', border: 'none', borderRadius: '0.45rem', padding: '0.3rem 0.65rem', fontSize: '0.75rem', fontWeight: 700, cursor: 'pointer' }}>
              <Camera size={12} /> Ajouter
            </button>
          </div>
          {photosLots.length > 0
            ? <PhotoStrip items={photosLots} onTap={p => setAgrandie({ url: p.url, label: typeLabel(p.type), comment: p.comment })} />
            : <p style={{ margin: 0, fontSize: '0.75rem', color: '#6d28d9', opacity: 0.65 }}>Photographiez les étiquettes des lots utilisés.</p>}
        </div>
      )}

      {/* ── Rapport Positector (sablage → rugosité / repli → DFT) ── */}
      {(opEnCours?.type === 'sablage' || opEnCours?.type === 'repli') && (
        <div className="card" style={{ marginBottom: '0.85rem', border: '1.5px solid #0ea5e9', background: '#f0f9ff' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.55rem' }}>
            <FileText size={15} color="#0369a1" />
            <span style={{ fontWeight: 700, fontSize: '0.85rem', color: '#0c4a6e' }}>
              Rapport Positector — {opEnCours.type === 'sablage' ? 'Rugosité' : 'Épaisseur DFT'}
            </span>
          </div>

          {/* PDF(s) déjà chargé(s) */}
          {positectorPdfs
            .filter(p => p.kind === (opEnCours.type === 'sablage' ? 'positector_rugosite' : 'positector_dft'))
            .map((p, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: '#e0f2fe', borderRadius: '0.45rem', padding: '0.4rem 0.6rem', marginBottom: '0.4rem' }}>
                <FileText size={14} color="#0369a1" style={{ flexShrink: 0 }} />
                <span style={{ flex: 1, fontSize: '0.78rem', color: '#0c4a6e', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  Rapport {i + 1} — {new Date(p.at).toLocaleDateString('fr-FR')}
                </span>
                <a href={p.url} target="_blank" rel="noopener noreferrer"
                  style={{ display: 'flex', alignItems: 'center', gap: '0.2rem', color: '#0369a1', fontSize: '0.72rem', fontWeight: 700, textDecoration: 'none', flexShrink: 0 }}>
                  <ExternalLink size={12} /> Ouvrir
                </a>
              </div>
            ))
          }

          {pdfErreur && <p style={{ margin: '0 0 0.4rem', fontSize: '0.75rem', color: '#dc2626' }}>{pdfErreur}</p>}

          <button
            onClick={() => {
              const kind = opEnCours.type === 'sablage' ? 'positector_rugosite' : 'positector_dft'
              setPdfKindPending(kind); setPdfErreur('')
              setTimeout(() => pdfRef.current?.click(), 60)
            }}
            disabled={uploadingPdf}
            style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', background: uploadingPdf ? '#94a3b8' : '#0369a1', color: '#fff', border: 'none', borderRadius: '0.45rem', padding: '0.45rem 0.8rem', fontSize: '0.8rem', fontWeight: 700, cursor: uploadingPdf ? 'not-allowed' : 'pointer' }}>
            {uploadingPdf
              ? <><Loader size={13} style={{ animation: 'spin 1s linear infinite' }} /> Envoi…</>
              : <><Upload size={13} /> Joindre le PDF Positector</>
            }
          </button>

          <p style={{ margin: '0.4rem 0 0', fontSize: '0.7rem', color: '#0369a1', opacity: 0.8 }}>
            Format PDF uniquement · depuis tes fichiers ou l'app Positector
          </p>
        </div>
      )}

      {/* Input PDF caché */}
      <input ref={pdfRef} type="file" accept="application/pdf,.pdf" style={{ display: 'none' }} onChange={handlePdfInput} />

      {/* ── Statut obligatoires ── */}
      {obligos.length > 0 && (
        <div className="card" style={{ marginBottom: '0.85rem', background: allObligOk ? '#dcfce7' : '#fff7ed', border: `1.5px solid ${allObligOk ? '#16a34a' : '#fb923c'}` }}>
          <p style={{ margin: '0 0 0.35rem', fontWeight: 700, fontSize: '0.82rem', color: allObligOk ? '#14532d' : '#92400e' }}>
            {allObligOk ? '✅ Photos obligatoires complètes' : `⚠️ ${nbObligDone} / ${obligos.length} photos obligatoires`}
          </p>
          {obligos.map(o => (
            <div key={o.type} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.18rem' }}>
              {typesDone.has(o.type)
                ? <CheckCircle size={13} color="#16a34a" style={{ flexShrink: 0 }} />
                : <Circle      size={13} color="#ea580c" style={{ flexShrink: 0 }} />}
              <span style={{ flex: 1, fontSize: '0.8rem', color: typesDone.has(o.type) ? '#14532d' : '#92400e' }}>{o.label}</span>
              {!typesDone.has(o.type) && (
                <button onClick={() => ouvrirModal(o.type)}
                  style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', background: '#ea580c', color: '#fff', border: 'none', borderRadius: '0.35rem', padding: '0.22rem 0.5rem', fontSize: '0.7rem', fontWeight: 700, cursor: 'pointer', flexShrink: 0 }}>
                  <Camera size={11} /> Prendre
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* ── Boutons photo ── */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '1.25rem' }}>
        {/* Photo rapide — va directement à la caméra */}
        <button onClick={() => ouvrirModal('autre')}
          style={{ width: '100%', padding: '1.1rem 1rem', borderRadius: '0.9rem', background: 'var(--color-ydem)', color: '#fff', border: 'none', display: 'flex', alignItems: 'center', gap: '0.9rem', cursor: 'pointer', boxShadow: '0 4px 14px rgba(63,160,214,0.38)' }}>
          <Camera size={32} color="#fff" style={{ flexShrink: 0 }} />
          <div style={{ textAlign: 'left' }}>
            <div style={{ fontWeight: 800, fontSize: '1rem' }}>Photo rapide</div>
            <div style={{ fontSize: '0.78rem', opacity: 0.9, marginTop: '0.08rem' }}>
              Prendre directement — sans choisir le type
            </div>
          </div>
        </button>

        {/* Choisir le type — pour les photos précises */}
        <button onClick={() => ouvrirModal()}
          style={{ width: '100%', padding: '0.75rem 1rem', borderRadius: '0.75rem', background: 'var(--color-fond)', color: 'var(--color-texte)', border: '1.5px solid var(--color-bordure)', display: 'flex', alignItems: 'center', gap: '0.65rem', cursor: 'pointer' }}>
          <Camera size={20} color="var(--color-ydem-dark)" style={{ flexShrink: 0 }} />
          <div style={{ textAlign: 'left' }}>
            <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>Photo avec catégorie</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--color-texte-doux)', marginTop: '0.05rem' }}>
              Sablage · Peinture · Rugosité · Autre
            </div>
          </div>
        </button>
      </div>

      {/* ── Photos du jour ── */}
      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '2rem 0' }}>
          <Loader size={22} style={{ animation: 'spin 1s linear infinite', color: 'var(--color-texte-doux)' }} />
        </div>
      ) : photosDuJour.length > 0 ? (
        <div style={{ marginBottom: '1.25rem' }}>
          <p style={{ margin: '0 0 0.45rem', fontSize: '0.68rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Aujourd'hui · {photosDuJour.length} photo{photosDuJour.length > 1 ? 's' : ''}
          </p>
          <PhotoStrip items={photosDuJour} onTap={p => setAgrandie({ url: p.url, label: typeLabel(p.type), comment: p.comment })} />
        </div>
      ) : (
        <div style={{ textAlign: 'center', padding: '1rem', color: 'var(--color-texte-doux)' }}>
          <ImageIcon size={28} style={{ margin: '0 auto 0.45rem', display: 'block', opacity: 0.2 }} />
          <p style={{ margin: 0, fontSize: '0.82rem' }}>Aucune photo aujourd'hui</p>
        </div>
      )}

      {/* ── Photos précédentes ── */}
      {photosAnterieures.length > 0 && (
        <div>
          <p style={{ margin: '0 0 0.45rem', fontSize: '0.68rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Précédentes
          </p>
          <PhotoStrip items={photosAnterieures.slice(0, 24)} onTap={p => setAgrandie({ url: p.url, label: typeLabel(p.type), comment: p.comment })} />
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════
          Modale — Sélecteur type + caméra + aperçu
      ══════════════════════════════════════════════════════════ */}
      {showModal && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 400, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}
          onClick={e => { if (e.target === e.currentTarget) fermerModal() }}>
          <div style={{ background: '#fff', width: '100%', maxWidth: '500px', borderRadius: '1rem 1rem 0 0', maxHeight: '92svh', display: 'flex', flexDirection: 'column' }}>

            {/* Header */}
            <div style={{ padding: '0.85rem 1.2rem 0.65rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--color-bordure)', flexShrink: 0 }}>
              <span style={{ fontWeight: 700, fontSize: '0.95rem' }}>
                {uploadOk ? '✅ Photo enregistrée !'
                  : preview ? `Aperçu — ${typeLabel(typeChoisi ?? 'autre')}`
                  : 'Quel type de photo ?'}
              </span>
              <button onClick={fermerModal} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.2rem', lineHeight: 0 }}>
                <X size={21} color="var(--color-texte-doux)" />
              </button>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', padding: '0.9rem 1.2rem 1.5rem' }}>

              {/* Succès */}
              {uploadOk && (
                <div style={{ textAlign: 'center', padding: '2rem 0' }}>
                  <CheckCircle size={50} color="#16a34a" style={{ margin: '0 auto 0.6rem', display: 'block' }} />
                  <p style={{ fontWeight: 700, fontSize: '1rem', margin: 0 }}>Photo enregistrée !</p>
                  <p style={{ margin: '0.35rem 0 0', fontSize: '0.78rem', color: 'var(--color-texte-doux)' }}>Elle apparaîtra dans le rapport.</p>
                </div>
              )}

              {/* Aperçu */}
              {!uploadOk && preview && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
                  <img src={preview} alt="Aperçu"
                    style={{ width: '100%', borderRadius: '0.7rem', maxHeight: '44svh', objectFit: 'cover', display: 'block' }} />

                  <div style={{ background: 'var(--color-fond)', borderRadius: '0.5rem', padding: '0.4rem 0.7rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <Camera size={13} color="var(--color-ydem)" style={{ flexShrink: 0 }} />
                    <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>{typeLabel(typeChoisi ?? 'autre')}</span>
                    {opEnCours && <span style={{ fontSize: '0.68rem', color: 'var(--color-texte-doux)', marginLeft: 'auto' }}>{opLabel(opEnCours)}</span>}
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.28rem' }}>
                      Légende <span style={{ fontWeight: 400, color: 'var(--color-texte-doux)' }}>(optionnel)</span>
                    </label>
                    <input value={commentaire} onChange={e => setCommentaire(e.target.value)}
                      placeholder="Ex : 1ère couche tribord, rugosité Ra 75 µm, lot n°24056…"
                      maxLength={120}
                      style={{ width: '100%', boxSizing: 'border-box', padding: '0.55rem 0.7rem', borderRadius: '0.45rem', border: '1.5px solid var(--color-bordure)', fontSize: '0.88rem', fontFamily: 'inherit' }} />
                  </div>

                  {/* Toggle visible dans le rapport client */}
                  <button onClick={() => setVisibleClient(v => !v)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '0.6rem',
                      background: visibleClient ? '#e8f4fc' : 'var(--color-fond)',
                      border: `1.5px solid ${visibleClient ? 'var(--color-ydem)' : 'var(--color-bordure)'}`,
                      borderRadius: '0.55rem', padding: '0.55rem 0.8rem',
                      cursor: 'pointer', width: '100%', textAlign: 'left',
                    }}>
                    {/* Interrupteur visuel */}
                    <div style={{
                      width: 36, height: 20, borderRadius: 999, flexShrink: 0,
                      background: visibleClient ? 'var(--color-ydem)' : '#cbd5e1',
                      position: 'relative', transition: 'background 0.2s',
                    }}>
                      <div style={{
                        position: 'absolute', top: 3, left: visibleClient ? 18 : 3,
                        width: 14, height: 14, borderRadius: '50%', background: '#fff',
                        transition: 'left 0.2s',
                      }} />
                    </div>
                    <div>
                      <p style={{ margin: 0, fontSize: '0.82rem', fontWeight: 600, color: visibleClient ? 'var(--color-ydem-dark)' : 'var(--color-texte)' }}>
                        Inclure dans le rapport client
                      </p>
                      <p style={{ margin: 0, fontSize: '0.7rem', color: 'var(--color-texte-doux)' }}>
                        {visibleClient ? 'Visible par le client dans le rapport final' : 'Photo interne uniquement'}
                      </p>
                    </div>
                  </button>

                  {erreur && (
                    <div style={{ background: '#fee2e2', border: '1.5px solid #fca5a5', borderRadius: '0.55rem', padding: '0.65rem 0.85rem' }}>
                      <p style={{ margin: '0 0 0.3rem', color: '#dc2626', fontSize: '0.82rem', fontWeight: 700 }}>Envoi échoué</p>
                      <p style={{ margin: '0 0 0.55rem', color: '#b91c1c', fontSize: '0.78rem', lineHeight: 1.4 }}>
                        Ta photo est prête mais n'a pas pu être envoyée. Vérifie ta connexion puis clique sur « Réessayer ».
                      </p>
                      <button onClick={uploadPhoto} disabled={uploading}
                        style={{ background: '#dc2626', color: '#fff', border: 'none', borderRadius: '0.45rem', padding: '0.5rem 0.85rem', fontSize: '0.85rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        <RotateCcw size={14} /> Réessayer
                      </button>
                    </div>
                  )}

                  {!erreur && (
                    <button onClick={uploadPhoto} disabled={uploading}
                      style={{ background: 'var(--color-ydem)', color: '#fff', border: 'none', borderRadius: '0.65rem', padding: '0.85rem', fontSize: '0.93rem', fontWeight: 700, cursor: uploading ? 'not-allowed' : 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.45rem', opacity: uploading ? 0.7 : 1 }}>
                      {uploading ? <><Loader size={17} style={{ animation: 'spin 1s linear infinite' }} /> Envoi…</> : <><Upload size={17} /> Enregistrer</>}
                    </button>
                  )}

                  <button onClick={recommencer}
                    style={{ background: 'none', border: '1.5px solid var(--color-bordure)', borderRadius: '0.55rem', padding: '0.6rem', fontSize: '0.83rem', fontWeight: 600, cursor: 'pointer', color: 'var(--color-texte-doux)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem' }}>
                    <RotateCcw size={14} /> Reprendre
                  </button>
                </div>
              )}

              {/* ── Sélecteur par thème ── */}
              {!uploadOk && !preview && (() => {
                const opSectionMap: Record<string, string> = {
                  sablage: 'sablage', peinture: 'peinture', repli: 'repli', tolerie: 'tolerie',
                }
                const primarySectionId = opEnCours ? (opSectionMap[opEnCours.type] ?? null) : null
                const sectionsToShow = (!primarySectionId || showAllTypes)
                  ? SECTIONS
                  : SECTIONS.filter(s => s.id === primarySectionId || s.id === 'autre')

                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0' }}>
                    {fromGalerie && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: '#eff6ff', border: '1.5px solid #93c5fd', borderRadius: '0.55rem', padding: '0.5rem 0.75rem', marginBottom: '0.65rem' }}>
                        <span style={{ fontSize: '0.8rem', color: '#1e40af', fontWeight: 600 }}>
                          📁 Mode galerie — choisis le type, puis sélectionne ta photo
                        </span>
                      </div>
                    )}

                    {sectionsToShow.map((sec, si) => (
                      <div key={sec.id} style={{ marginBottom: '0.75rem' }}>
                        {/* Titre de section */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.35rem' }}>
                          {sec.id === 'sablage'  && <Layers       size={13} color="var(--color-texte-doux)" />}
                          {sec.id === 'peinture' && <FlaskConical size={13} color="var(--color-texte-doux)" />}
                          {sec.id === 'tolerie'  && <Camera       size={13} color="var(--color-texte-doux)" />}
                          <p style={{ margin: 0, fontSize: '0.68rem', fontWeight: 700, color: 'var(--color-texte-doux)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                            {sec.label}
                          </p>
                        </div>

                        {/* Types de cette section */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.28rem' }}>
                          {sec.types.map(t => {
                            const isObligo = obligoTypes.has(t.value)
                            const isDone   = typesDone.has(t.value)
                            const isDashed = t.value === 'autre'

                            let borderColor = 'var(--color-bordure)'
                            let bg = 'var(--color-surface)'
                            if (isObligo && isDone) { borderColor = '#16a34a'; bg = '#f0fdf4' }
                            else if (isObligo)       { borderColor = 'var(--color-ydem)'; bg = 'var(--color-ydem-light)' }
                            else if (t.flask)        { borderColor = '#c084fc'; bg = '#faf5ff' }

                            return (
                              <button key={t.value} onClick={() => choisirType(t.value, fromGalerie)}
                                style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', padding: '0.65rem 0.8rem', borderRadius: '0.55rem', border: `${isDashed ? '1.5px dashed' : '1.5px solid'} ${borderColor}`, background: bg, cursor: 'pointer', width: '100%', textAlign: 'left' }}>
                                {isObligo && isDone  ? <CheckCircle size={17} color="#16a34a" style={{ flexShrink: 0 }} />
                                  : isObligo         ? <Camera size={17} color="var(--color-ydem)" style={{ flexShrink: 0 }} />
                                  : t.flask          ? <FlaskConical size={17} color="#7c3aed" style={{ flexShrink: 0 }} />
                                  :                    <Camera size={16} color="var(--color-texte-doux)" style={{ flexShrink: 0 }} />}

                                <span style={{ flex: 1, fontSize: '0.86rem', fontWeight: isObligo ? 600 : 400, color: isObligo && isDone ? '#14532d' : isObligo ? 'var(--color-ydem-dark)' : t.flask ? '#4c1d95' : 'var(--color-texte)' }}>
                                  {t.label}
                                </span>

                                {isObligo && !isDone && (
                                  <span style={{ fontSize: '0.6rem', fontWeight: 700, color: 'var(--color-ydem-dark)', background: 'var(--color-ydem-light)', border: '1px solid var(--color-ydem)', borderRadius: '3px', padding: '0.05rem 0.3rem', flexShrink: 0 }}>
                                    REQUIS
                                  </span>
                                )}
                                {isObligo && isDone && (
                                  <span style={{ fontSize: '0.62rem', fontWeight: 700, color: '#16a34a', flexShrink: 0 }}>✓ Faite</span>
                                )}
                                <ChevronRight size={14} color="var(--color-texte-doux)" style={{ flexShrink: 0 }} />
                              </button>
                            )
                          })}
                        </div>

                        {/* Séparateur entre sections (sauf dernière) */}
                        {si < sectionsToShow.length - 1 && (
                          <div style={{ height: '1px', background: 'var(--color-bordure)', margin: '0.65rem 0 0' }} />
                        )}
                      </div>
                    ))}

                    {/* Bouton "Voir toutes les catégories" — affiché seulement quand on filtre */}
                    {primarySectionId && !showAllTypes && (
                      <button onClick={() => setShowAllTypes(true)}
                        style={{ textAlign: 'center', background: 'none', border: '1.5px dashed var(--color-bordure)', borderRadius: '0.55rem', cursor: 'pointer', color: 'var(--color-texte-doux)', fontSize: '0.8rem', padding: '0.55rem', fontWeight: 600, marginBottom: '0.5rem' }}>
                        Voir toutes les catégories
                      </button>
                    )}

                    {/* Galerie */}
                    <button
                      onClick={() => setFromGalerie(g => !g)}
                      style={{ textAlign: 'center', background: fromGalerie ? '#eff6ff' : 'none', border: fromGalerie ? '1px solid #93c5fd' : 'none', borderRadius: '0.45rem', cursor: 'pointer', color: fromGalerie ? '#1d4ed8' : 'var(--color-texte-doux)', fontSize: '0.78rem', padding: '0.4rem', textDecoration: 'underline', fontWeight: fromGalerie ? 700 : 400 }}>
                      {fromGalerie ? '📁 Mode galerie activé (choisir le type ci-dessus)' : 'Choisir depuis la galerie'}
                    </button>
                  </div>
                )
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Inputs fichiers */}
      <input ref={cameraRef}  type="file" accept="image/*" capture="environment" onChange={handleFichier} style={{ display: 'none' }} />
      <input ref={galleryRef} type="file" accept="image/*"                        onChange={handleFichier} style={{ display: 'none' }} />

      {/* Visionneuse */}
      {agrandie && (
        <div onClick={() => setAgrandie(null)}
          style={{ position: 'fixed', inset: 0, zIndex: 500, background: 'rgba(0,0,0,0.93)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <img src={agrandie.url} alt={agrandie.label}
            style={{ maxWidth: '100%', maxHeight: '80svh', borderRadius: '0.5rem', objectFit: 'contain' }} />
          <div style={{ marginTop: '0.75rem', textAlign: 'center' }}>
            <p style={{ margin: 0, color: '#fff', fontWeight: 700, fontSize: '0.88rem' }}>{agrandie.label}</p>
            {agrandie.comment && <p style={{ margin: '0.2rem 0 0', color: 'rgba(255,255,255,0.7)', fontSize: '0.8rem' }}>{agrandie.comment}</p>}
          </div>
          <button onClick={() => setAgrandie(null)}
            style={{ position: 'absolute', top: '1rem', right: '1rem', background: 'rgba(255,255,255,0.15)', border: 'none', borderRadius: '999px', padding: '0.4rem', cursor: 'pointer', lineHeight: 0 }}>
            <X size={21} color="#fff" />
          </button>
        </div>
      )}

      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  )
}
