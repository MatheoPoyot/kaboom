import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cleanAvatar, cleanName, isRude, randomName } from '../src/shared/names.ts'
import { AVATAR_PARTS, LIMITS } from '../src/shared/types.ts'

test('rude names are caught, even disguised', () => {
  for (const n of ['connard', 'Gros Con', 'S4L0PE', 'f.u.u.c.k', 'FuuuckYou', 'pétasse', 'shit', 'Putain du 92', 'motherfucker'])
    assert.ok(isRude(n), n)
})

test('innocent names pass (no Scunthorpe problem)', () => {
  for (const n of ['Conan', 'Constance', 'Château', 'Nigaud', 'Dispute', 'Scunthorpe', 'Cocktail', 'Ana', 'Basile', 'Brocoli Furtif', 'Sexton', 'Bob', 'En retard', 'Tant pis', 'Cone'])
    assert.ok(!isRude(n), n)
})

test('random names are short and clean', () => {
  for (let i = 0; i < 200; i++) for (const lang of ['fr', 'en'] as const) {
    const n = randomName(lang)
    assert.ok([...n].length <= LIMITS.name && !isRude(n) && cleanName(n) === n, n)
  }
})

test('names and avatars from clients are cleaned', () => {
  assert.equal(cleanName('  Léa​ \n  la   reine  '), 'Léa la reine')
  assert.equal(cleanName('x'.repeat(40)).length, LIMITS.name)
  assert.equal(cleanName(42), '')
  const a = { body: 1, color: 2, eyes: 3, mouth: 4, hat: 5 }
  assert.deepEqual(cleanAvatar({ ...a, extra: '<script>' }), a)
  const r = cleanAvatar({ body: 99 })
  assert.ok(r.body < AVATAR_PARTS.body && Number.isInteger(r.hat))
})
