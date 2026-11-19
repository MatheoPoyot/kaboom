import type { Teams } from '@shared/types.ts'
import { ORDER_COLORS } from '@/components/Answer'

/** Team colours follow the team number; names rotate with the room's offset so every game gets new ones. */
export const teamBg = (id: number) => ORDER_COLORS[id % ORDER_COLORS.length]
export const teamName = (id: number, teams: Teams | null, names: readonly string[]) => names[((teams?.offset ?? 0) + id) % names.length]
