// Só para o CI: monta o token do Hub Apps como o hub-api monta (jsonwebtoken, HS256, 5 min).
// Uso: node .github/ci/hub-token.mjs <segredo> <appId> <email>
import { createHmac, randomUUID } from 'node:crypto'

const [secret, appId, email] = process.argv.slice(2)
const now = Math.floor(Date.now() / 1000)
const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
// jti único: sem ele, dois tokens do mesmo segundo saem iguais e o segundo cai como "já usado" (HUB_TOKEN_USED).
const claims = { sub: 'ci', email, name: 'CI', appId, iat: now, exp: now + 300, jti: randomUUID() }
const unsigned = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(claims)}`
process.stdout.write(`${unsigned}.${createHmac('sha256', secret).update(unsigned).digest('base64url')}`)
