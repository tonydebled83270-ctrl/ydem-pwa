/* Service Bluetooth BLE — ESP32 → Tablette
 * Disponible uniquement sur Chrome/Android.
 * Sur iOS (Safari) : isAvailable = false → mode manuel automatique.
 */

export type BLEStatus = 'disconnected' | 'scanning' | 'connected' | 'error' | 'unavailable'

export type BLEMessageHandler = (msg: string) => void

/* UUID BLE de l'ESP32 (à configurer selon le firmware) */
const SERVICE_UUID        = '4fafc201-1fb5-459e-8fcc-c5c9c331914b'
const CHARACTERISTIC_UUID = 'beb5483e-36e1-4688-b7f5-ea07361b26a8'

class BLEService {
  status: BLEStatus = 'disconnected'
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private device: any = null
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private characteristic: any = null
  private handlers: BLEMessageHandler[] = []
  private statusHandlers: ((s: BLEStatus) => void)[] = []

  get isAvailable(): boolean {
    return typeof navigator !== 'undefined' && 'bluetooth' in navigator
  }

  onMessage(fn: BLEMessageHandler) { this.handlers.push(fn) }
  onStatus(fn: (s: BLEStatus) => void) { this.statusHandlers.push(fn) }

  private setStatus(s: BLEStatus) {
    this.status = s
    this.statusHandlers.forEach(fn => fn(s))
  }

  async connect(): Promise<boolean> {
    if (!this.isAvailable) { this.setStatus('unavailable'); return false }
    try {
      this.setStatus('scanning')
      this.device = await (navigator as any).bluetooth.requestDevice({
        filters: [{ services: [SERVICE_UUID] }],
      })
      this.device!.addEventListener('gattserverdisconnected', () => {
        this.setStatus('disconnected')
        this.characteristic = null
        setTimeout(() => this.reconnect(), 3000)
      })
      const server = await this.device!.gatt!.connect()
      const service = await server.getPrimaryService(SERVICE_UUID)
      this.characteristic = await service.getCharacteristic(CHARACTERISTIC_UUID)
      await this.characteristic.startNotifications()
      this.characteristic.addEventListener('characteristicvaluechanged', (ev: any) => {
        const value = new TextDecoder().decode(ev.target.value)
        this.handleMessage(value)
      })
      this.setStatus('connected')
      /* Sauvegarder l'ID pour reconnexion auto */
      if (this.device!.id) localStorage.setItem('ble_esp32_id', this.device!.id)
      return true
    } catch {
      this.setStatus('error')
      return false
    }
  }

  private async reconnect() {
    if (!this.device?.gatt) return
    try {
      this.setStatus('scanning')
      await this.device.gatt.connect()
      this.setStatus('connected')
    } catch {
      this.setStatus('disconnected')
    }
  }

  disconnect() {
    this.device?.gatt?.disconnect()
    this.setStatus('disconnected')
  }

  private handleMessage(raw: string) {
    this.handlers.forEach(fn => fn(raw.trim()))
  }

  /* Parse un message ESP32 et retourne un événement structuré */
  parseMessage(raw: string): BLEEvent | null {
    /* S1_ON_2026-06-13_08h47 */
    const onOff = raw.match(/^S(\d+)_(ON|OFF)_(.+)$/)
    if (onOff) {
      return { type: onOff[2] === 'ON' ? 'start' : 'stop', sableuse: parseInt(onOff[1]), raw }
    }
    /* PING_09h30 */
    if (raw.startsWith('PING_')) return { type: 'ping', raw }
    /* MC_S1_09h15 */
    const mc = raw.match(/^MC_S(\d+)_/)
    if (mc) return { type: 'micro_coupure', sableuse: parseInt(mc[1]), raw }
    /* BATCH:[...] */
    if (raw.startsWith('BATCH:')) return { type: 'batch', payload: raw.slice(6), raw }
    return null
  }
}

export type BLEEvent =
  | { type: 'start' | 'stop'; sableuse: number; raw: string }
  | { type: 'ping' | 'batch'; raw: string; payload?: string }
  | { type: 'micro_coupure'; sableuse: number; raw: string }

export const bleService = new BLEService()

/* Helper affichage durée */
export function fmtDuree(heures: number): string {
  if (heures < 0) return '0h'
  const h = Math.floor(heures)
  const m = Math.round((heures - h) * 60)
  if (h === 0) return `${m}min`
  if (m === 0) return `${h}h`
  return `${h}h${String(m).padStart(2, '0')}`
}
