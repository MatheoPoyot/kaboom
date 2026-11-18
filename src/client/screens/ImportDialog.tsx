import { CheckCircle2, Download, FileUp, Upload } from 'lucide-react'
import { useMemo, useState } from 'react'
import { importQuestions, template } from '@shared/csv.ts'
import type { Question } from '@shared/types.ts'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { useI18n } from '@/i18n'

/** Paste rows from a spreadsheet (or pick a CSV file): live preview, errors line by line, then add. */
export function ImportDialog({ open, onOpenChange, room, onImport }: { open: boolean; onOpenChange: (o: boolean) => void; room: number; onImport: (qs: Question[]) => void }) {
  const { t, lang } = useI18n()
  const [src, setSrc] = useState('')
  const result = useMemo(() => (src.trim() ? importQuestions(src) : null), [src])
  const n = Math.min(result?.questions.length ?? 0, room)

  function downloadTemplate() {
    const url = URL.createObjectURL(new Blob([template(lang)], { type: 'text/csv;charset=utf-8' }))
    const a = Object.assign(document.createElement('a'), { href: url, download: lang === 'fr' ? 'kaboom-modele.csv' : 'kaboom-template.csv' })
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={t('imp.title')} description={t('imp.intro')} close={t('imp.cancel')}>
      <p className="text-sm">{t('imp.columns')}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="secondary" size="sm" onClick={downloadTemplate}>
          <Download /> {t('imp.template')}
        </Button>
        <label className="neo inline-flex h-10 cursor-pointer items-center gap-2 bg-card px-3 font-display font-semibold shadow-neo-sm focus-within:outline-3 focus-within:outline-offset-3 focus-within:outline-ink">
          <FileUp className="size-5" /> {t('imp.file')}
          <input
            type="file"
            accept=".csv,.tsv,.txt,text/csv,text/plain"
            className="sr-only"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              if (f && f.size < 1_000_000) setSrc(await f.text())
              e.target.value = ''
            }}
          />
        </label>
      </div>
      <label htmlFor="import-src" className="font-display text-lg font-semibold">
        {t('imp.paste')}
      </label>
      <textarea
        id="import-src"
        value={src}
        onChange={(e) => setSrc(e.target.value)}
        rows={7}
        spellCheck={false}
        className="w-full rounded-neo border-3 border-ink bg-bg p-3 font-mono text-sm shadow-neo-sm outline-none focus-visible:shadow-neo"
        placeholder={template(lang).split('\r\n')[1].replaceAll(';', '\t')}
      />
      {result && (
        <div aria-live="polite" className="flex flex-col gap-2">
          {result.questions.length > 0 && (
            <p className="flex items-center gap-2 font-bold">
              <CheckCircle2 className="size-5 text-[#167a3e]" aria-hidden="true" /> {t('imp.ready', { n: result.questions.length })}
            </p>
          )}
          {result.questions.length > room && <p className="font-bold">{t('imp.cut', { n: room })}</p>}
          {result.errors.length > 0 && (
            <ul className="max-h-40 overflow-y-auto rounded-lg border-2 border-ink bg-coral/20 px-3 py-2 text-sm font-bold">
              {result.errors.map((e) => (
                <li key={e.line}>{t(`imp.${e.key}`, { line: e.line, value: e.value ?? '' })}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div className="mt-1 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
          {t('imp.cancel')}
        </Button>
        <Button
          type="button"
          disabled={!n}
          onClick={() => {
            onImport(result!.questions.slice(0, room))
            setSrc('')
            onOpenChange(false)
          }}
        >
          <Upload /> {t('imp.add', { n })}
        </Button>
      </div>
    </Dialog>
  )
}
