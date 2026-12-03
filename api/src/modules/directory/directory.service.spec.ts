import { Logger } from '@nestjs/common';
import { Repository } from 'typeorm';
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../settings/default-settings.js';
import { SettingsService } from '../settings/settings.service.js';
import { SettingKeyEnum } from '../settings/types/setting-key.enum.js';
import { DirectoryService } from './directory.service.js';
import { CollaboratorOverrideEntity } from './entities/collaborator-override.entity.js';
import { DirectorySource } from './sources/directory-source.interface.js';
import { RawDirectoryEntry } from './types/collaborator.js';

Logger.overrideLogger(false);

const ANA: RawDirectoryEntry = {
  objectGUID: 'g-ana',
  sAMAccountName: 'ana.souza',
  displayName: 'Ana Paula de Souza',
  mail: 'ana.souza@sebratel.com.br',
  mobile: '51999990000',
  distinguishedName: 'CN=Ana,OU=Grupo Ti - Dev,DC=corp',
};
const BETO: RawDirectoryEntry = {
  objectGUID: 'g-beto',
  sAMAccountName: 'beto.lima',
  displayName: 'Beto Lima',
  mail: 'beto.lima@sebratel.com.br',
  distinguishedName: 'CN=Beto,OU=Grupo Ti - Dev,DC=corp',
};

/** Tabela collaborator_overrides em memória. */
function fakeOverrides() {
  const rows = new Map<string, CollaboratorOverrideEntity>();
  const repository = {
    find: async () => [...rows.values()],
    findOneBy: async ({ collaboratorId }: { collaboratorId: string }) => rows.get(collaboratorId) ?? null,
    save: async (row: Omit<CollaboratorOverrideEntity, 'updatedAt'>) => {
      rows.set(row.collaboratorId, { ...row, updatedAt: new Date() });
      return row;
    },
  };
  return { rows, repository: repository as unknown as Repository<CollaboratorOverrideEntity> };
}

const settings = {
  findOne: async (key: SettingKeyEnum) => DEFAULT_SETTINGS[key],
  findAll: async () => DEFAULT_SETTINGS,
  getRevision: () => 1,
} as unknown as SettingsService;

const source: DirectorySource = { kind: 'SNAPSHOT', fetchEntries: async () => [ANA, BETO] };

describe('DirectoryService.updateOverrides', () => {
  let rows: Map<string, CollaboratorOverrideEntity>;
  let service: DirectoryService;

  beforeEach(async () => {
    const overrides = fakeOverrides();
    rows = overrides.rows;
    service = new DirectoryService(source, settings, overrides.repository);
    await service.sync({ notifyListeners: false });
  });

  it('aceita nome com exatamente 65 caracteres', async () => {
    expect((await service.updateOverrides('g-ana', { name: 'B'.repeat(65) })).name).toHaveLength(65);
  });

  it('nome editado vale no sistema; o do AD continua visível', async () => {
    const ana = await service.updateOverrides('g-ana', { name: '  Ana   Souza ' });

    expect(ana).toMatchObject({ name: 'Ana Souza', directoryName: 'Ana Paula de Souza', edited: { name: true } });
    expect(rows.get('g-ana')?.name).toBe('Ana Souza');
  });

  it('valor igual ao do AD não congela: volta a seguir o AD', async () => {
    await service.updateOverrides('g-ana', { name: 'Ana Paula de Souza', informedMobile: '51 99999-0000' });

    expect(rows.get('g-ana')).toMatchObject({ name: null, informedMobile: null });
    expect((await service.findOne('g-ana')).edited).toEqual({ name: false, informedMobile: false });
  });

  it('celular: digitado vence o AD; apagado fica em branco; null volta ao do AD', async () => {
    expect((await service.updateOverrides('g-ana', { informedMobile: '51988887777' })).informedMobile).toBe('(51) 98888-7777');

    const apagado = await service.updateOverrides('g-ana', { informedMobile: '' });
    expect(apagado.informedMobile).toBe('');
    expect(apagado.edited.informedMobile).toBe(true);

    const deVolta = await service.updateOverrides('g-ana', { informedMobile: null });
    expect(deVolta.informedMobile).toBe('(51) 99999-0000');
    expect(deVolta.edited.informedMobile).toBe(false);
  });

  it('sem celular no AD, deixar em branco não é edição', async () => {
    const beto = await service.updateOverrides('g-beto', { informedMobile: '' });

    expect(beto.informedMobile).toBe('');
    expect(beto.edited.informedMobile).toBe(false);
  });

  it('campo ausente não mexe no outro', async () => {
    await service.updateOverrides('g-ana', { name: 'Ana Souza' });
    await service.updateOverrides('g-ana', { informedMobile: '51988887777' });

    expect(rows.get('g-ana')).toMatchObject({ name: 'Ana Souza', informedMobile: '(51) 98888-7777' });
  });

  it('recusa nome vazio, nome acima de 65 caracteres e celular sem DDD + 9 dígitos, sem gravar nada', async () => {
    await expect(service.updateOverrides('g-ana', { name: '   ' })).rejects.toMatchObject({ code: 'COLLABORATOR_NAME_REQUIRED' });
    await expect(service.updateOverrides('g-ana', { name: 'A'.repeat(66) })).rejects.toMatchObject({
      code: 'COLLABORATOR_NAME_TOO_LONG',
      details: [{ field: 'name', message: 'até 65 caracteres.' }],
    });
    await expect(service.updateOverrides('g-ana', { informedMobile: '9999-0000' })).rejects.toMatchObject({
      code: 'COLLABORATOR_MOBILE_INVALID',
    });
    expect(rows.size).toBe(0);
  });
});
