'use client'

import { useCallback, useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Dialog, DialogTrigger } from '@/components/ui/dialog'
import { LoadingSpinner } from '@/components/ui/loading-spinner'
import { ErrorState } from '@/components/ui/error-state'
import { EmptyStateIllustration } from '@/components/ui/empty-state-illustration'
import { api, ApiError, type ApiKey, type ApiKeyScope } from '@/lib/api'
import { expiryFromOption } from '@/lib/api-key-scopes'
import { useAuthenticatedSession } from '@/components/session-provider'
import { CreateApiKeyDialog } from '@/components/settings/api-keys/create-api-key-dialog'
import { ApiKeyRevealDialog } from '@/components/settings/api-keys/api-key-reveal-dialog'
import { ApiKeyList } from '@/components/settings/api-keys/api-key-list'
import { RevokeApiKeyDialog } from '@/components/settings/api-keys/revoke-api-key-dialog'

export default function ApiKeysPage() {
  const { token } = useAuthenticatedSession()
  const [keys, setKeys] = useState<ApiKey[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [revokingId, setRevokingId] = useState<string | null>(null)
  const [newKeyResult, setNewKeyResult] = useState<{ apiKey: ApiKey; fullKey: string } | null>(null)
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [revokeDialogOpen, setRevokeDialogOpen] = useState(false)
  const [revokeTarget, setRevokeTarget] = useState<ApiKey | null>(null)
  const [keyRevealDialogOpen, setKeyRevealDialogOpen] = useState(false)

  const load = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true)
      setError(null)
      try {
        const data = await api.listApiKeys(token, signal)
        setKeys(data)
      } catch (cause) {
        if (cause instanceof DOMException && cause.name === 'AbortError') return
        if (cause instanceof ApiError && cause.status === 0) throw cause
        setError(cause instanceof Error ? cause.message : 'Could not load API keys')
      } finally {
        setLoading(false)
      }
    },
    [token]
  )

  useEffect(() => {
    const controller = new AbortController()
    void load(controller.signal)
    return () => controller.abort()
  }, [load])

  async function createKey(name: string, scopes: ApiKeyScope[], expiry: string) {
    setCreating(true)
    setError(null)
    try {
      const result = await api.createApiKey(token, name, {
        scopes,
        expiresAt: expiryFromOption(expiry),
      })
      setNewKeyResult({ apiKey: result.api_key, fullKey: result.full_key })
      setCreateDialogOpen(false)
      setKeyRevealDialogOpen(true)
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create API key')
    } finally {
      setCreating(false)
    }
  }

  function dismissNewKey() {
    setNewKeyResult(null)
    setKeyRevealDialogOpen(false)
  }

  function openRevoke(key: ApiKey) {
    setRevokeTarget(key)
    setRevokeDialogOpen(true)
  }

  function closeRevoke() {
    setRevokeDialogOpen(false)
    setRevokeTarget(null)
  }

  async function confirmRevoke() {
    if (!revokeTarget) return
    setRevokingId(revokeTarget.id)
    setError(null)
    try {
      await api.revokeApiKey(token, revokeTarget.id)
      closeRevoke()
      await load()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not revoke API key')
    } finally {
      setRevokingId(null)
    }
  }

  if (error && !keys) {
    return <ErrorState message={error} onRetry={() => void load()} />
  }

  return (
    <div className="space-y-6">
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold tracking-tight">API Keys</h2>
          <p className="text-dim text-sm">
            Manage keys for programmatic access to your merchant account.
          </p>
        </div>

        <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
          <DialogTrigger asChild>
            <Button size="sm">
              <Plus className="size-4" aria-hidden />
              New key
            </Button>
          </DialogTrigger>
          <CreateApiKeyDialog creating={creating} onCreate={createKey} />
        </Dialog>
      </div>

      <ApiKeyRevealDialog
        open={keyRevealDialogOpen}
        result={newKeyResult}
        onDismiss={dismissNewKey}
      />

      {loading && !keys ? (
        <div className="flex justify-center py-16">
          <LoadingSpinner />
        </div>
      ) : !keys || keys.length === 0 ? (
        <div className="bg-panel border-hairline flex flex-col items-center gap-3 rounded-2xl border py-12 text-center">
          <EmptyStateIllustration variant="empty" className="size-16" />
          <p className="text-dim text-sm max-w-xs">
            No API keys yet. Create one to start building integrations.
          </p>
        </div>
      ) : (
        <ApiKeyList
          keys={keys}
          revokingId={revokingId}
          onRevoke={openRevoke}
          renderRevokeDialog={(key) => (
            <RevokeApiKeyDialog
              keyName={key.name}
              open={revokeDialogOpen && revokeTarget?.id === key.id}
              revoking={revokingId === key.id}
              onOpenChange={(open) => {
                if (!open) closeRevoke()
              }}
              onCancel={closeRevoke}
              onConfirm={confirmRevoke}
            />
          )}
        />
      )}
    </div>
  )
}