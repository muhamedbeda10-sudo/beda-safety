import { useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type { AppUpdate } from '../../lib/domain'
import { useAuth } from '../../auth/AuthProvider'
import { todayRiyadh, formatDateOnly } from '../../lib/format'
import {
  Card,
  Spinner,
  ErrorBox,
  PageHeader,
  Badge,
  EmptyState,
  Modal,
  Field,
  inputCls,
  btnPrimary,
} from '../../components/ui'
import { t, dbErrorMessage } from '../../i18n/ar'

async function fetchUpdates() {
  const { data, error } = await supabase
    .from('app_updates')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []) as AppUpdate[]
}

function UpdateFormModal({ existing, onClose }: { existing?: AppUpdate; onClose: () => void }) {
  const queryClient = useQueryClient()
  const { profile } = useAuth()
  const [title, setTitle] = useState(existing?.title ?? '')
  const [body, setBody] = useState(existing?.body ?? '')
  const [releasedOn, setReleasedOn] = useState(existing?.released_on ?? todayRiyadh())
  const [isPublished, setIsPublished] = useState(existing?.is_published ?? true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    const payload = {
      title: title.trim(),
      body: body.trim(),
      released_on: releasedOn,
      is_published: isPublished,
    }
    const result = existing
      ? await supabase.from('app_updates').update(payload).eq('id', existing.id)
      : await supabase.from('app_updates').insert({ ...payload, created_by: profile?.id ?? null })
    setBusy(false)
    if (result.error) {
      setError(dbErrorMessage(result.error))
      return
    }
    await queryClient.invalidateQueries({ queryKey: ['app-updates-admin'] })
    await queryClient.invalidateQueries({ queryKey: ['app-updates'] })
    onClose()
  }

  return (
    <Modal title={existing ? t.updates.editTitle : t.updates.addTitle} onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-4">
        <Field label={t.updates.headline}>
          <input
            required
            dir="auto"
            className={inputCls}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </Field>
        <Field label={t.updates.body} hint={t.updates.bodyHint}>
          <textarea
            rows={7}
            dir="auto"
            className={`${inputCls} leading-relaxed`}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        </Field>
        <Field label={t.updates.releasedOn}>
          <input
            required
            type="date"
            dir="ltr"
            className={inputCls}
            value={releasedOn}
            onChange={(e) => setReleasedOn(e.target.value)}
          />
        </Field>
        <label className="flex items-center gap-2 font-semibold text-slate-700">
          <input
            type="checkbox"
            className="h-5 w-5 accent-teal-700"
            checked={isPublished}
            onChange={(e) => setIsPublished(e.target.checked)}
          />
          {t.updates.published}
        </label>
        {error && <ErrorBox message={error} />}
        <button type="submit" disabled={busy} className={`${btnPrimary} w-full`}>
          {busy ? t.common.saving : t.common.save}
        </button>
      </form>
    </Modal>
  )
}

/**
 * Where the announcements are written. Publishing one makes it the next thing
 * every person sees when they open the app — so an unpublished draft is the
 * place to work on the wording.
 */
export function UpdatesPage() {
  const queryClient = useQueryClient()
  const [showAdd, setShowAdd] = useState(false)
  const [editTarget, setEditTarget] = useState<AppUpdate | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const { data, isPending, error, refetch } = useQuery({
    queryKey: ['app-updates-admin'],
    queryFn: fetchUpdates,
  })

  if (isPending) return <Spinner />
  if (error) return <ErrorBox message={dbErrorMessage(error)} onRetry={() => void refetch()} />

  async function remove(u: AppUpdate) {
    if (!window.confirm(t.updates.deleteConfirm)) return
    setActionError(null)
    const { error: err } = await supabase.from('app_updates').delete().eq('id', u.id)
    if (err) {
      setActionError(dbErrorMessage(err))
      return
    }
    await refetch()
    await queryClient.invalidateQueries({ queryKey: ['app-updates'] })
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={t.updates.title}
        subtitle={t.updates.subtitle}
        action={
          <button type="button" className={btnPrimary} onClick={() => setShowAdd(true)}>
            {t.updates.addTitle}
          </button>
        }
      />

      {actionError && <ErrorBox message={actionError} />}
      {data.length === 0 && <EmptyState message={t.common.noData} />}

      <div className="space-y-2">
        {data.map((u) => (
          <Card key={u.id}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-bold text-slate-800" dir="auto">
                  {u.title}
                </p>
                <p className="mt-0.5 text-xs font-semibold text-slate-500" dir="ltr">
                  {formatDateOnly(u.released_on)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {!u.is_published && <Badge tone="amber">{t.updates.draft}</Badge>}
                <button
                  type="button"
                  className="rounded-lg px-2 py-1 text-sm font-bold text-teal-700 hover:bg-teal-50"
                  onClick={() => setEditTarget(u)}
                >
                  {t.common.edit}
                </button>
                <button
                  type="button"
                  className="rounded-lg px-2 py-1 text-sm font-bold text-red-600 hover:bg-red-50"
                  onClick={() => void remove(u)}
                >
                  {t.common.delete}
                </button>
              </div>
            </div>
            {u.body && (
              <p
                className="mt-2 whitespace-pre-line border-t border-slate-100 pt-2 text-sm leading-relaxed text-slate-600"
                dir="auto"
              >
                {u.body}
              </p>
            )}
          </Card>
        ))}
      </div>

      {showAdd && <UpdateFormModal onClose={() => setShowAdd(false)} />}
      {editTarget && <UpdateFormModal existing={editTarget} onClose={() => setEditTarget(null)} />}
    </div>
  )
}
