export interface HopperData {
  id: string
  name: string
  levelPercent: number
  remainingTons: number
  status: 'ok' | 'alert'
}

export interface SandblasterData {
  id: string
  name: string
  status: 'running' | 'stopped' | 'paused'
  pressureBar: number | null
  consumptionKgH: number | null
  chain: string | null
}

export interface CompressorData {
  id: string
  name: string
  model: 'trak-12-235' | 'compair' | 'skid-10-105'
  status: 'running' | 'stopped'
  usageHours: number
  fuelPercent: number
  estimatedRemainingHours: number
}

export interface DustCollectorData {
  id: string
  name: string
  status: 'running' | 'stopped'
  bucketFillPercent: number
  estimatedRemainingKg: number
}

export const COMPRESSOR_IMAGE: Record<CompressorData['model'], string> = {
  'trak-12-235': '/images/installation/compresseur-12-235.png',
  'compair':     '/images/installation/compresseur-compair.png',
  'skid-10-105': '/images/installation/compresseur-10-105.png',
}

export const mockInstallationEquipment = {
  hoppers: [
    { id: 'hopper-1', name: 'Trémie 1', levelPercent: 78, remainingTons: 2.34, status: 'ok' as const },
    { id: 'hopper-2', name: 'Trémie 2', levelPercent: 52, remainingTons: 1.56, status: 'ok' as const },
  ],
  sandblasters: [
    { id: 'sb-1', name: 'Sableuse 1', status: 'running' as const, pressureBar: 6.2, consumptionKgH: 320, chain: 'Chaîne A' },
    { id: 'sb-2', name: 'Sableuse 2', status: 'running' as const, pressureBar: 6.0, consumptionKgH: 310, chain: 'Chaîne B' },
    { id: 'sb-3', name: 'Sableuse 3', status: 'running' as const, pressureBar: 6.1, consumptionKgH: 305, chain: 'Chaîne C' },
    { id: 'sb-4', name: 'Sableuse 4', status: 'stopped' as const, pressureBar: null, consumptionKgH: null, chain: null },
  ],
  compressor: {
    id: 'compressor-1',
    name: 'Compresseur 12/235',
    model: 'trak-12-235' as const,
    status: 'running' as const,
    usageHours: 128,
    fuelPercent: 68,
    estimatedRemainingHours: 13,
  },
  dustCollector: {
    id: 'dust-1',
    name: 'Dépoussiéreur 22 KW',
    status: 'running' as const,
    bucketFillPercent: 64,
    estimatedRemainingKg: 102,
  },
}
