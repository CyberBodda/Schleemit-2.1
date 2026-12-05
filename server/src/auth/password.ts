import argon2 from 'argon2'

// argon2id is the current best-practice way to store passwords. It is slow and
// memory-hungry on purpose, which makes guessing passwords expensive for an
// attacker. The hash also contains its own random salt, so two users with the
// same password get different hashes.
export function hashPassword(password: string): Promise<string> {
  return argon2.hash(password)
}

// Used when the username doesn't exist, so that case takes as long as a real check
const DUMMY_HASH = await argon2.hash('this-is-not-anyones-password')

// Pass null for a user who has no password (or no account at all)
export async function verifyPassword(hash: string | null, password: string): Promise<boolean> {
  if (hash === null) {
    await argon2.verify(DUMMY_HASH, password)
    return false
  }
  return argon2.verify(hash, password)
}
