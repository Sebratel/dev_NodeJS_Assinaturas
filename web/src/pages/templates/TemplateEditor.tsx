import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlignLeft, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { SignaturePreview } from '../../components/signature/SignaturePreview'
import {
  TemplateCodeEditor,
  type TemplateCodeEditorHandle,
} from '../../components/templates/TemplateCodeEditor'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Drawer } from '../../components/ui/Drawer'
import { ReadOnlyNote } from '../../components/ui/ReadOnlyNote'
import { Field } from '../../components/ui/Field'
import { Input, Select } from '../../components/ui/Input'
import { Spinner } from '../../components/ui/Spinner'
import { Switch } from '../../components/ui/Switch'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { usePermissions } from '../../hooks/usePermissions'
import { ApiError } from '../../services/api-client'
import { collaboratorService } from '../../services/collaborator.service'
import { derivedQueryRoots, queryKeys } from '../../services/query-keys'
import { signatureTemplateService } from '../../services/signature-template.service'
import type {
  SignatureTemplate,
  SignatureTemplateInput,
  TemplateReach,
} from '../../types/api'
import { formatNumber } from '../../utils/format'
import { formatTemplateHtml } from '../../utils/format-template-html'

interface TemplateEditorProps {
  template: SignatureTemplate | null
  initial: SignatureTemplateInput
  onClose: () => void
}

/** Só os campos que a API aceita (o modelo da lista traz id e datas, que a API recusa). */
const toInput = (t: SignatureTemplateInput): SignatureTemplateInput => ({
  name: t.name,
  description: t.description,
  html: t.html,
  isDefault: t.isDefault,
})

export function TemplateEditor({
  template,
  initial,
  onClose,
}: TemplateEditorProps) {
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState<SignatureTemplateInput>(() => ({
    ...toInput(initial),
    html: formatTemplateHtml(initial.html),
  }))
  const [confirmDelete, setConfirmDelete] = useState(false)
  const codeRef = useRef<TemplateCodeEditorHandle>(null)
  const variables = useQuery({
    queryKey: queryKeys.templateVariables,
    queryFn: signatureTemplateService.variables,
  })

  // Pessoa da prévia: busca por nome, começa pelo primeiro da lista.
  const [personSearch, setPersonSearch] = useState('')
  const debouncedPersonSearch = useDebouncedValue(personSearch)
  const people = useQuery({
    queryKey: queryKeys.collaborators({
      search: debouncedPersonSearch,
      page: 1,
      pageSize: 8,
    }),
    queryFn: () =>
      collaboratorService.list({
        search: debouncedPersonSearch,
        page: 1,
        pageSize: 8,
      }),
  })
  const [chosenPersonId, setPersonId] = useState('')
  // Escolhida, se ainda estiver na lista; senão a primeira. Busca sem resultado mantém a escolhida.
  const peopleItems = people.data?.items ?? []
  const personId =
    peopleItems.length === 0 || peopleItems.some((p) => p.id === chosenPersonId)
      ? chosenPersonId
      : peopleItems[0].id

  const { canEdit } = usePermissions()
  const debouncedHtml = useDebouncedValue(draft.html, 400)
  const preview = useQuery({
    queryKey: ['template-preview', debouncedHtml, personId],
    queryFn: () => signatureTemplateService.preview(debouncedHtml, personId),
    enabled: Boolean(personId && debouncedHtml.trim()),
    placeholderData: (previous) => previous,
  })
  // Mede o rascunho com todo mundo (mais pesado que a prévia): espera a digitação parar.
  const reachHtml = useDebouncedValue(draft.html, 1200)
  const reach = useQuery({
    queryKey: ['template-reach', reachHtml, template?.id, draft.isDefault],
    queryFn: () =>
      signatureTemplateService.reach(
        reachHtml,
        template?.id ?? null,
        draft.isDefault
      ),
    enabled: Boolean(reachHtml.trim()),
    placeholderData: (previous) => previous,
  })

  const afterChange = () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.templates })
    // Variável nova no modelo vira campo nas regras.
    queryClient.invalidateQueries({ queryKey: queryKeys.templateVariables })
    derivedQueryRoots.forEach((queryKey) =>
      queryClient.invalidateQueries({ queryKey })
    )
    onClose()
  }
  const save = useMutation({
    mutationFn: () =>
      template
        ? signatureTemplateService.update(template.id, toInput(draft))
        : signatureTemplateService.create(toInput(draft)),
    onSuccess: afterChange,
  })
  const remove = useMutation({
    mutationFn: () => signatureTemplateService.remove(template!.id),
    onSuccess: afterChange,
  })

  const apiError =
    save.error instanceof ApiError
      ? save.error
      : remove.error instanceof ApiError
        ? remove.error
        : null
  const problems = preview.data?.problems ?? []
  const tooLong =
    (preview.data?.htmlLength ?? 0) > (preview.data?.gmailLimit ?? Infinity)
  const pendingOnSave = reach.data?.users.over ?? 0
  // Abre na prévia a pessoa da maior assinatura.
  const showPerson = (person: { id: string; name: string }) => {
    setPersonSearch(person.name)
    setPersonId(person.id)
  }

  return (
    <Drawer
      open
      width="lg"
      onClose={onClose}
      title={!canEdit ? 'Modelo' : template ? 'Editar modelo' : 'Novo modelo'}
      subtitle="HTML com tabelas e estilo inline (é o que o Gmail respeita). Texto do AD entra sempre escapado."
      footer={
        !canEdit ? (
          <>
            <ReadOnlyNote className="mr-auto" />
            <Button onClick={onClose}>Fechar</Button>
          </>
        ) : (
          <>
            {template &&
              !template.isDefault &&
              (confirmDelete ? (
                <Button
                  variant="danger"
                  loading={remove.isPending}
                  onClick={() => remove.mutate()}
                >
                  Confirmar exclusão
                </Button>
              ) : (
                <Button
                  variant="ghost"
                  icon={<Trash2 className="size-4" />}
                  onClick={() => setConfirmDelete(true)}
                >
                  Excluir
                </Button>
              ))}
            <span
              className="mr-auto min-w-0 flex-1 text-xs text-rose-700 dark:text-rose-300"
              role="alert"
            >
              {apiError &&
                `${apiError.message} ${apiError.details.map((d) => d.message).join(' ')}`}
              {!apiError &&
                problems.length > 0 &&
                'Corrija os problemas do modelo para salvar.'}
              {!apiError && problems.length === 0 && pendingOnSave > 0 && (
                <span className="text-amber-700 dark:text-amber-300">
                  Ao salvar, {formatNumber(pendingOnSave)}{' '}
                  {pendingOnSave === 1 ? 'pessoa fica' : 'pessoas ficam'}{' '}
                  Pendente{pendingOnSave === 1 ? '' : 's'} (limite do Gmail).
                </span>
              )}
            </span>
            <Button onClick={onClose}>Cancelar</Button>
            <Button
              variant="primary"
              loading={save.isPending}
              disabled={!draft.name.trim() || problems.length > 0}
              onClick={() => save.mutate()}
            >
              Salvar modelo
            </Button>
          </>
        )
      }
    >
      <div className="grid gap-4">
        <fieldset
          disabled={!canEdit}
          className="m-0 grid min-w-0 gap-4 border-0 p-0"
        >
          <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
            <Field label="Nome" htmlFor="tpl-name">
              <Input
                id="tpl-name"
                value={draft.name}
                maxLength={80}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              />
            </Field>
            <Field label="Padrão">
              <div className="flex min-h-[44px] items-center">
                <Switch
                  checked={draft.isDefault}
                  disabled={template?.isDefault}
                  onChange={(isDefault) => setDraft({ ...draft, isDefault })}
                  label={
                    template?.isDefault
                      ? 'É o padrão (escolha outro para trocar)'
                      : 'Usar como padrão'
                  }
                />
              </div>
            </Field>
          </div>
          <Field label="Descrição" htmlFor="tpl-description">
            <Input
              id="tpl-description"
              value={draft.description}
              maxLength={300}
              onChange={(e) =>
                setDraft({ ...draft, description: e.target.value })
              }
              placeholder="Para quem é (opcional)"
            />
          </Field>
        </fieldset>

        <section className="grid gap-2 rounded-2xl border border-primary/25 bg-primary/10 p-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h3 className="text-sm font-semibold">Prévia</h3>
            <div className="flex flex-wrap items-center gap-1.5">
              <Input
                value={personSearch}
                onChange={(e) => setPersonSearch(e.target.value)}
                placeholder="Buscar pessoa"
                className="w-40"
                aria-label="Buscar pessoa da prévia"
              />
              <Select
                value={personId}
                onChange={(e) => setPersonId(e.target.value)}
                className="w-56"
                aria-label="Pessoa da prévia"
              >
                {people.data?.items.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          {preview.data ? (
            <SignaturePreview html={preview.data.html} />
          ) : (
            <Spinner />
          )}
          {preview.data && (
            <p
              className={`text-xs tabular-nums ${tooLong ? 'text-rose-700 dark:text-rose-300' : 'text-on-surface-variant'}`}
            >
              {formatNumber(preview.data.htmlLength)} de{' '}
              {formatNumber(preview.data.gmailLimit)} caracteres do Gmail
            </p>
          )}
          {reach.data && (
            <GmailReachNote reach={reach.data} onShowPerson={showPerson} />
          )}
          {problems.map((problem) => (
            <Badge
              key={problem}
              tone="danger"
              className="whitespace-normal py-1"
            >
              {problem}
            </Badge>
          ))}
        </section>

        <div className="grid gap-1.5">
          {canEdit && (
            <div className="flex flex-wrap items-center gap-1">
              <span className="mr-1 text-xs font-medium">Inserir:</span>
              {variables.data?.fields.map((v) => (
                <button
                  key={v.key}
                  type="button"
                  title={`${v.label}: ${v.description}`}
                  onClick={() => codeRef.current?.insert(`{{${v.key}}}`)}
                  className="rounded border border-outline-variant px-1.5 py-0.5 font-mono text-[11px] text-on-surface-variant hover:border-primary-ink hover:text-primary-ink"
                >
                  {`{{${v.key}}}`}
                </button>
              ))}
              <Button
                size="sm"
                variant="ghost"
                className="ml-auto"
                icon={<AlignLeft className="size-3.5" />}
                onClick={() =>
                  setDraft({ ...draft, html: formatTemplateHtml(draft.html) })
                }
              >
                Organizar código
              </Button>
            </div>
          )}
          <p className="text-[11px] text-on-surface-variant">
            Qualquer nome novo (<code className="font-mono">{'{{teste}}'}</code>
            ) vira um campo nas regras.{' '}
            <code className="font-mono">{'{{#frase}}…{{/frase}}'}</code> só
            aparece se houver frase;{' '}
            <code className="font-mono">{'{{^frase}}…{{/frase}}'}</code> só se
            não houver. A indentação não conta no limite do Gmail.
          </p>
          <TemplateCodeEditor
            ref={codeRef}
            value={draft.html}
            onChange={(html) => setDraft((d) => ({ ...d, html }))}
            readOnly={!canEdit}
          />
        </div>
      </div>
    </Drawer>
  )
}

const countPeople = (n: number) =>
  n === 1 ? '1 pessoa' : `${formatNumber(n)} pessoas`

/**
 * Limite do Gmail com o rascunho: entre quem fica com o modelo ao salvar e, se ninguém fica,
 * se ele fosse de todos. Só avisa; quem passar fica Pendente e não é gravado.
 */
function GmailReachNote({
  reach,
  onShowPerson,
}: {
  reach: TemplateReach
  onShowPerson: (person: { id: string; name: string }) => void
}) {
  const { users, everyone } = reach
  const scope = users.people > 0 ? users : everyone
  const longest = scope.longest
  const biggest = longest && (
    <>
      {' · '}
      <button
        type="button"
        title={`Ver na prévia: ${longest.name}`}
        onClick={() => onShowPerson(longest)}
        className="font-semibold tabular-nums underline-offset-2 hover:underline"
      >
        maior: {formatNumber(scope.maxLength)}
      </button>
    </>
  )
  const [tone, text] =
    users.people > 0
      ? users.over > 0
        ? [
            'text-rose-700 dark:text-rose-300',
            `${formatNumber(users.over)} de ${countPeople(users.people)} que ficam com este modelo ${users.over === 1 ? 'passa' : 'passam'} do limite e ${users.over === 1 ? 'fica Pendente' : 'ficam Pendentes'}`,
          ]
        : [
            'text-on-surface-variant',
            `Cabe para ${users.people === 1 ? 'a pessoa' : `as ${countPeople(users.people)}`} que ficam com este modelo`,
          ]
      : everyone.over > 0
        ? [
            'text-amber-700 dark:text-amber-300',
            `Ninguém usa este modelo ainda. Se fosse de todos, ${countPeople(everyone.over)} ${everyone.over === 1 ? 'passaria' : 'passariam'} do limite`,
          ]
        : [
            'text-on-surface-variant',
            'Ninguém usa este modelo ainda; caberia para todos',
          ]
  return (
    <p className={`text-xs ${tone}`} role="status">
      {text}
      {biggest}
    </p>
  )
}
