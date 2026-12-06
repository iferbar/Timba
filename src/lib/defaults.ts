import type { ChipSet } from './chips'

export const DEFAULT_SETS: ChipSet[] = [
  {
    id: 'set-200',
    name: 'Set 200 pc',
    chips: [
      { id: 'blanca', name: 'Blanca', color: '#f4f4f4', value: 5, quantity: 50 },
      { id: 'roja', name: 'Roja', color: '#c0392b', value: 10, quantity: 50 },
      { id: 'verde', name: 'Verde', color: '#1e8449', value: 25, quantity: 50 },
      { id: 'azul', name: 'Azul', color: '#2163b8', value: 50, quantity: 50 },
    ],
  },
  {
    id: 'set-500-hector',
    name: 'Set 500 Héctor',
    chips: [
      { id: 'roja', name: 'Roja', color: '#c0392b', value: 10, quantity: 150 },
      { id: 'morada', name: 'Morada', color: '#6c2c91', value: 20, quantity: 100 },
      { id: 'verde', name: 'Verde', color: '#1e8449', value: 50, quantity: 100 },
      { id: 'gris', name: 'Gris', color: '#8a8f94', value: 100, quantity: 100 },
      { id: 'negra', name: 'Negra', color: '#1b1b1b', value: 500, quantity: 50 },
    ],
  },
]
