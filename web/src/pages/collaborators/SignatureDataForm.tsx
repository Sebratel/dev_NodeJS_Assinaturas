import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { Button } from '../../components/ui/Button'
import { Field } from '../../components/ui/Field'
import { Input } from '../../components/ui/Input'
import { usePermissions } from '../../hooks/usePermissions'
import { ApiError } from '../../services/api-client'
import {
  collaboratorService,
  type CollaboratorOverrides,
} from '../../services/collaborator.service'
import { derivedQueryRoots, queryKeys } from '../../services/query-keys'
import type { Collaborator } from '../../types/api'
import { cn } from '../../utils/cn'
import { formatPhone } from '../../utils/format'

/** Igual ao COLLABORATOR_NAME_MAX_LENGTH da API: acima disso a pessoa fica Pendente e não é gravada no Gmail. */
const NAME_MAX_LENGTH = 65

/**
 * Nome (de todos) e celular informado (quando a regra usa {{celular_informado}}), editáveis por cima do AD.
 * Os dois já chegam preenchidos com o que está no AD; vazio no AD = campo em branco.
 */
export function SignatureDataForm({
  person,
  showMobile,
}: {
  person: Collaborator
  showMobile: boolean
}) {
  const queryClient = useQueryClient()
  const { canEdit } = usePermissions()
  const [name, setName] = useState(person.name)
  const [mobile, setMobile] = useState(person.informedMobile)
  const save = useMutation({
    mutationFn: (overrides: CollaboratorOverrides) =>
      collaboratorService.updateOverrides(person.id, overrides),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.collaborator(person.id), data)
      derivedQueryRoots
        .filter((k) => k[0] !== 'collaborator')
        .forEach((queryKey) => queryClient.invalidateQueries({ queryKey }))
    },
  })

  const changes: CollaboratorOverrides = {}
  if (name !== person.name) changes.name = name
  if (showMobile && mobile !== person.informedMobile)
    changes.informedMobile = mobile
  const dirty = Object.keys(changes).length > 0
  const nameTooLong = name.trim().length > NAME_MAX_LENGTH

  const apiError = save.error instanceof ApiError ? save.error : null
  const errorOf = (field: keyof CollaboratorOverrides) =>
    apiError?.details.find((d) => d.field === field)
      ? apiError.message
      : undefined
  const generalError =
    apiError && !errorOf('name') && !errorOf('informedMobile')
      ? apiError.message
      : undefined

  /** Um clique: o campo volta a seguir o AD (sem passar pelo Salvar). */
  const backToDirectory = (field: keyof CollaboratorOverrides) => (
    <button
      type="button"
      className="font-semibold text-amber-700 hover:underline disabled:opacity-50 dark:text-amber-300"
      disabled={save.isPending}
      onClick={() => save.mutate({ [field]: null })}
    >
      Voltar ao AD
    </button>
  )

  const directoryMobile = person.corporateMobile
    ? formatPhone(person.corporateMobile)
    : ''
  const nameHint: ReactNode = person.edited.name ? (
    <>
      No AD: {person.directoryName}
      {canEdit && <> · {backToDirectory('name')}</>}
    </>
  ) : (
    'Do AD'
  )
  const mobileHint: ReactNode = person.edited.informedMobile ? (
    <>
      No AD: {directoryMobile || 'vazio'}
      {canEdit && <> · {backToDirectory('informedMobile')}</>}
    </>
  ) : directoryMobile ? (
    'Do AD'
  ) : (
    'Sem celular no AD'
  )

  /** De onde vem o valor, abaixo do campo: quebra linha em vez de alargar a coluna. */
  const source = (content: ReactNode, aside?: ReactNode) => (
    <div className="flex items-start justify-between gap-2 text-[11px] leading-4 text-on-surface-variant">
      <p className="min-w-0 break-words">{content}</p>
      {aside}
    </div>
  )
  const nameCounter = (
    <span
      className={cn(
        'shrink-0 tabular-nums',
        nameTooLong && 'font-semibold text-rose-700 dark:text-rose-300'
      )}
      title={
        nameTooLong
          ? `Acima de ${NAME_MAX_LENGTH} caracteres a assinatura não é gravada no Gmail`
          : undefined
      }
    >
      {name.trim().length}/{NAME_MAX_LENGTH}
    </span>
  )

  return (
    <form
      className="grid gap-3 rounded-2xl border border-outline-variant bg-surface-container-lowest p-3"
      onSubmit={(event) => {
        event.preventDefault()
        if (canEdit && dirty) save.mutate(changes)
      }}
    >
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold">Dados da assinatura</h3>
        {!canEdit && (
          <span className="text-[11px] text-on-surface-variant">
            Somente leitura: alterar exige Editor
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-start gap-3">
        <Field
          label="Nome"
          htmlFor="signature-name"
          error={errorOf('name')}
          className="min-w-0 grow-[2] basis-64"
        >
          <Input
            id="signature-name"
            autoComplete="off"
            maxLength={NAME_MAX_LENGTH}
            value={name}
            readOnly={!canEdit}
            aria-invalid={Boolean(errorOf('name')) || nameTooLong}
            onChange={(e) => setName(e.target.value)}
          />
          {source(nameHint, nameCounter)}
        </Field>
        {showMobile && (
          <Field
            label="Celular"
            htmlFor="signature-mobile"
            error={errorOf('informedMobile')}
            className="min-w-0 grow basis-48"
          >
            <Input
              id="signature-mobile"
              inputMode="tel"
              autoComplete="off"
              maxLength={20}
              placeholder="(51) 99999-0000"
              value={mobile}
              readOnly={!canEdit}
              aria-invalid={Boolean(errorOf('informedMobile'))}
              onChange={(e) => setMobile(e.target.value)}
            />
            {source(mobileHint)}
          </Field>
        )}
      </div>
      {generalError && (
        <p className="text-xs font-medium text-rose-700 dark:text-rose-300">
          {generalError}
        </p>
      )}
      {canEdit && (
        <div className="flex justify-end gap-2">
          {dirty && (
            <Button
              size="sm"
              variant="ghost"
              disabled={save.isPending}
              onClick={() => {
                setName(person.name)
                setMobile(person.informedMobile)
                save.reset()
              }}
            >
              Descartar
            </Button>
          )}
          <Button
            type="submit"
            size="sm"
            variant="primary"
            disabled={!dirty || nameTooLong}
            loading={save.isPending}
          >
            Salvar
          </Button>
        </div>
      )}
    </form>
  )
}
