import { Briefcase, BookOpen, Calculator, Clapperboard, Cpu, Dumbbell, FlaskConical, Landmark, Languages, Leaf, Lightbulb, Palette, Smile, type LucideIcon } from 'lucide-react'
import type { Subject } from '@shared/quiz.ts'
import { ORDER_COLORS } from '@/components/Answer'
import { SUBJECTS } from '@shared/quiz.ts'

export const SUBJECT_ICONS: Record<Subject, LucideIcon> = {
  general: Lightbulb, history: Landmark, science: FlaskConical, math: Calculator, languages: Languages, literature: BookOpen,
  arts: Palette, nature: Leaf, cinema: Clapperboard, sport: Dumbbell, tech: Cpu, business: Briefcase, fun: Smile,
}
/** Each subject keeps its colour across cards and pages. */
export const subjectBg = (s: Subject) => ORDER_COLORS[SUBJECTS.indexOf(s) % ORDER_COLORS.length]
