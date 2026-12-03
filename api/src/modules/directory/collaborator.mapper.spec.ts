import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../settings/default-settings.js';
import { CollaboratorMapper } from './collaborator.mapper.js';
import { CollaboratorLevelEnum } from './types/collaborator-level.enum.js';

const settings = DEFAULT_SETTINGS;
const aliases = settings['value-aliases'];
const synonyms = settings['level-synonyms'];

describe('CollaboratorMapper', () => {
  it.each([
    ['Grupo Técnica - Suporte Técnico', 'Técnica', 'Suporte Técnico'],
    ['Grupo Técnica - Suporte Tecnico', 'Técnica', 'Suporte Técnico'],
    ['Grupo Técnica - Infra Implan - Lançamento', 'Técnica', 'Infra Implan - Lançamento'],
    ['Grupo Ti-Help Desk - Ti', 'Ti-Help Desk', 'Ti'],
    ['Grupo Administrativo- Diretoria', 'Administrativo', 'Diretoria'],
    ['Grupo Terceiros', 'Terceiros', 'Terceiros'],
    ['Auditoria', 'Auditoria', 'Auditoria'],
    ['Comercial - Auditoria', 'Comercial', 'Auditoria'],
    ['', '', ''],
  ])('separa "%s" em área "%s" e time "%s"', (department, area, team) => {
    expect(CollaboratorMapper.splitDepartment(department, aliases)).toEqual({ area, team });
  });

  it.each([
    ['Aux de Reparador de Linhas de Telecom', CollaboratorLevelEnum.AUXILIARY],
    ['Supervisor(a) de Vendas', CollaboratorLevelEnum.SUPERVISOR],
    ['Diretora Comercial', CollaboratorLevelEnum.DIRECTOR],
    ['Instalador-Reparador de Redes', CollaboratorLevelEnum.MEMBER],
    ['Líder de Vendas Externo JR', CollaboratorLevelEnum.LEADER],
    ['', CollaboratorLevelEnum.MEMBER],
  ])('cargo "%s" vira nível %s', (title, level) => {
    expect(CollaboratorMapper.levelFromTitle(title, synonyms)).toBe(level);
  });

  describe('nome e celular informado', () => {
    const conta = {
      objectGUID: 'g1',
      sAMAccountName: 'ana.souza',
      displayName: 'Ana Paula de Souza',
      mail: 'ana.souza@sebratel.com.br',
      distinguishedName: 'CN=Ana,OU=Grupo Ti - Dev,DC=corp',
    };

    it('sem edição, seguem o AD: nome de exibição e celular do AD já formatado', () => {
      const ana = CollaboratorMapper.toCollaborator({ ...conta, mobile: '51999990000' }, settings);
      expect(ana).toMatchObject({
        name: 'Ana Paula de Souza',
        directoryName: 'Ana Paula de Souza',
        informedMobile: '(51) 99999-0000',
        edited: { name: false, informedMobile: false },
      });
    });

    it('sem celular no AD, o celular informado fica em branco', () => {
      const ana = CollaboratorMapper.toCollaborator(conta, settings, { name: null, informedMobile: null });
      expect(ana?.informedMobile).toBe('');
      expect(ana?.edited.informedMobile).toBe(false);
    });

    it('o digitado vence o AD, inclusive celular apagado de propósito', () => {
      const editado = CollaboratorMapper.toCollaborator({ ...conta, mobile: '51999990000' }, settings, {
        name: 'Ana Souza',
        informedMobile: '(51) 98888-7777',
      });
      expect(editado).toMatchObject({ name: 'Ana Souza', directoryName: 'Ana Paula de Souza', informedMobile: '(51) 98888-7777' });
      expect(editado?.edited).toEqual({ name: true, informedMobile: true });

      const apagado = CollaboratorMapper.toCollaborator({ ...conta, mobile: '51999990000' }, settings, {
        name: null,
        informedMobile: '',
      });
      expect(apagado?.informedMobile).toBe('');
      expect(apagado?.corporateMobile).toBe('51999990000');
      expect(apagado?.edited).toEqual({ name: false, informedMobile: true });
    });
  });

  it('deixa de fora conta em OU de serviço e conta sem e-mail', () => {
    const base = { objectGUID: 'g1', sAMAccountName: 'x', displayName: 'X', mail: 'x@sebratel.com.br', department: 'Grupo Ti - Dev' };
    expect(
      CollaboratorMapper.toCollaborator({ ...base, distinguishedName: 'CN=X,OU=Grupo Conta de Serviço,DC=corp' }, settings),
    ).toBeNull();
    expect(
      CollaboratorMapper.toCollaborator({ ...base, mail: '', distinguishedName: 'CN=X,OU=Grupo Ti - Dev,DC=corp' }, settings),
    ).toBeNull();
    expect(CollaboratorMapper.toCollaborator({ ...base, distinguishedName: 'CN=X,OU=Grupo Ti - Dev,DC=corp' }, settings)?.team).toBe('Dev');
  });
});
