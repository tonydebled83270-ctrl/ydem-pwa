import { useAuth } from '@/contexts/AuthContext'

const DEMO_EMAILS = ['admin@ydem.fr', 'chef@ydem.fr', 'direction@ydem.fr', 'op1@ydem.fr', 'op2@ydem.fr']

export default function DemoBanner() {
  const { user } = useAuth()
  if (!user?.email || !DEMO_EMAILS.includes(user.email)) return null

  return (
    <div style={{
      position: 'sticky', top: 0, zIndex: 490,
      backgroundImage: 'repeating-linear-gradient(45deg, #fbbf24 0, #fbbf24 8px, #fef3c7 8px, #fef3c7 16px)',
      color: '#78350f',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      gap: '0.4rem', padding: '0.4rem 1rem',
      fontSize: '0.78rem', fontWeight: 800, letterSpacing: '0.04em',
      textTransform: 'uppercase', textShadow: '0 1px 0 rgba(255,255,255,0.5)',
    }}>
      ⚠ MODE DÉMONSTRATION — données fictives
    </div>
  )
}
