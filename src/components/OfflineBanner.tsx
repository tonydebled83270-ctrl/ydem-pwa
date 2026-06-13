import { WifiOff } from 'lucide-react'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'

export default function OfflineBanner() {
  const isOnline = useOnlineStatus()
  if (isOnline) return null

  return (
    <div style={{
      position: 'sticky', top: 0, zIndex: 500,
      background: '#92400e', color: '#fff',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      gap: '0.5rem', padding: '0.45rem 1rem',
      fontSize: '0.8rem', fontWeight: 600,
    }}>
      <WifiOff size={14} />
      Hors-ligne — vos actions seront synchronisées au retour du réseau
    </div>
  )
}
