import { describe, expect, it } from 'vitest';
import { outputsWithoutRamalPrefix } from './1796050000000-RemoveRamalPrefix.js';

describe('migration RemoveRamalPrefix', () => {
  it('tira o prefixo "Ramal" do campo Ramal e mantém o resto da regra', () => {
    const before = {
      templateId: 't1',
      variables: [
        { key: 'contato', source: 'FIELD', field: 'ramal', prefix: 'Ramal', suffix: null, text: null },
        { key: 'contato_ramal', source: 'FIELD', field: 'ramal', prefix: ' ramal: ', suffix: '(fixo)', text: null },
        { key: 'setor', source: 'FIELD', field: 'time', prefix: 'Time', suffix: null, text: null },
      ],
    };
    const after = JSON.parse(outputsWithoutRamalPrefix(JSON.stringify(before)) ?? 'null');
    expect(after).toEqual({
      templateId: 't1',
      variables: [
        { key: 'contato', source: 'FIELD', field: 'ramal', prefix: null, suffix: null, text: null },
        { key: 'contato_ramal', source: 'FIELD', field: 'ramal', prefix: null, suffix: '(fixo)', text: null },
        { key: 'setor', source: 'FIELD', field: 'time', prefix: 'Time', suffix: null, text: null },
      ],
    });
  });

  it('não mexe em outro prefixo, em texto fixo nem em regra sem ramal', () => {
    const keep = [
      { variables: [{ key: 'contato_ramal', source: 'FIELD', field: 'ramal', prefix: 'Tel.' }] },
      { variables: [{ key: 'contato_ramal', source: 'TEXT', field: null, prefix: 'Ramal', text: '{{ramal}}' }] },
      { variables: [{ key: 'contato_ramal', source: 'EMPTY' }] },
      { phone0800Mode: 'DIRECTORY', contact: 'EXTENSION' },
    ];
    for (const outputs of keep) expect(outputsWithoutRamalPrefix(JSON.stringify(outputs))).toBeNull();
    expect(outputsWithoutRamalPrefix('não é json')).toBeNull();
  });
});
