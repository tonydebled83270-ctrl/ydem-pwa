import { useState, useRef, useEffect } from 'react'
import { X } from 'lucide-react'

interface Props {
  titre: string
  description?: string
  onConfirm: (pin: string) => void
  onCancel: () => void
  erreur?: string | null
  loading?: boolean
}

/* Saisie PIN à 4 chiffres — gros boutons pour usage avec les doigts */
export default function PinModal({ titre, description, onConfirm, onCancel, erreur, loading }: Props) {
  const [digits, setDigits] = useState<string[]>(['', '', '', ''])
  const refs = [
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
  ]

  useEffect(() => {
    refs[0].current?.focus()
  }, [])

  function handleChange(index: number, value: string) {
    if (!/^\d?$/.test(value)) return
    const next = [...digits]
    next[index] = value
    setDigits(next)
    if (value && index < 3) {
      refs[index + 1].current?.focus()
    }
    /* Soumission automatique quand les 4 chiffres sont saisis */
    if (value && index === 3) {
      const pin = [...next.slice(0, 3), value].join('')
      if (pin.length === 4) onConfirm(pin)
    }
  }

  function handleKeyDown(index: number, e: React.KeyboardEvent) {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      refs[index - 1].current?.focus()
    }
    if (e.key === 'Enter') {
      const pin = digits.join('')
      if (pin.length === 4) onConfirm(pin)
    }
  }

  function handleSubmit() {
    const pin = digits.join('')
    if (pin.length === 4) onConfirm(pin)
  }

  return (
    /* Fond semi-transparent */
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 300,
        background: 'rgba(0,0,0,0.5)',
        display: 'flex', alignItems: 'flex-end', justifyContent: 'center',
      }}
      onClick={e => { if (e.target === e.currentTarget) onCancel() }}
    >
      <div
        style={{
          background: 'var(--color-surface)',
          borderRadius: '1.25rem 1.25rem 0 0',
          padding: '1.5rem 1.5rem calc(1.5rem + env(safe-area-inset-bottom))',
          width: '100%',
          maxWidth: '480px',
        }}
      >
        {/* En-tête */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
          <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>{titre}</h2>
          <button
            onClick={onCancel}
            style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0.25rem', color: 'var(--color-texte-doux)' }}
            aria-label="Fermer"
          >
            <X size={20} />
          </button>
        </div>

        {description && (
          <p style={{ margin: '0 0 0.25rem', fontSize: '0.9rem', color: 'var(--color-texte-doux)' }}>
            {description}
          </p>
        )}

        <p style={{ margin: '0 0 0.25rem', fontSize: '0.88rem', color: 'var(--color-texte-doux)', lineHeight: 1.4 }}>
          Saisis ton <strong>code personnel à 4 chiffres</strong> pour confirmer.
        </p>

        {/* 4 cases de saisie */}
        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', margin: '1.25rem 0' }}>
          {digits.map((d, i) => (
            <input
              key={i}
              ref={refs[i]}
              type="password"
              inputMode="numeric"
              maxLength={1}
              value={d}
              onChange={e => handleChange(i, e.target.value)}
              onKeyDown={e => handleKeyDown(i, e)}
              style={{
                width: '3.5rem',
                height: '3.5rem',
                textAlign: 'center',
                fontSize: '1.5rem',
                fontWeight: 700,
                border: `2px solid ${erreur ? 'var(--color-alerte-rouge)' : d ? 'var(--color-ydem)' : 'var(--color-bordure)'}`,
                borderRadius: '0.75rem',
                outline: 'none',
                background: d ? 'var(--color-ydem-light)' : 'var(--color-surface)',
                transition: 'border-color 0.15s',
              }}
            />
          ))}
        </div>

        {/* Erreur PIN */}
        {erreur && (
          <div role="alert" style={{ background: '#fee2e2', border: '1px solid #fca5a5', borderRadius: '0.6rem', padding: '0.65rem 0.85rem', marginBottom: '0.85rem', textAlign: 'center' }}>
            <p style={{ margin: '0 0 0.25rem', color: '#dc2626', fontSize: '0.9rem', fontWeight: 700 }}>
              {erreur}
            </p>
            <p style={{ margin: 0, color: '#b91c1c', fontSize: '0.78rem', lineHeight: 1.4 }}>
              Si tu as oublié ton code, demande à l'administrateur de le réinitialiser.
            </p>
          </div>
        )}

        <button
          className="btn btn-primary btn-lg btn-full"
          onClick={handleSubmit}
          disabled={loading || digits.join('').length < 4}
        >
          {loading ? 'Vérification…' : 'Confirmer'}
        </button>
      </div>
    </div>
  )
}
