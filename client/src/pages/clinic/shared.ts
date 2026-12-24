import { CLINIC, DEMO_NOW } from '../../data/demo'

export const NAMES = { neema: 'Neema K.', asha: 'Asha M.' } as const
export const OPENS = '08:00'
export const outOfHours = DEMO_NOW.time < OPENS || DEMO_NOW.time >= '16:00'
export const REVIEWER = CLINIC.physio
