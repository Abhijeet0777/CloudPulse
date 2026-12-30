import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto'
import { promisify } from 'node:util'
import { check } from '../domain.js'

const derive = promisify(scrypt)
export const token = () => randomBytes(32).toString('hex')
export const digest = value => createHash('sha256').update(value).digest('hex')

export function credentials(body) {
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  check(email.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email), 'Enter a valid email.')
  const password = body?.password
  check(typeof password === 'string' && password.trim().length >= 10 && password.length <= 128,
    'Use a password of 10–128 characters.')
  return {email, password}
}

export async function hash(password, salt = token()) {
  const key = await derive(password, salt, 64, { N: 32768, maxmem: 64*1024*1024 })
  return salt + ':' + key.toString('hex')
}

export async function verify(password, stored) {
  const candidate = await hash(password, stored.split(':')[0])
  return timingSafeEqual(Buffer.from(candidate), Buffer.from(stored))
}
