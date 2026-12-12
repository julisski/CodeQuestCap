import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LEVELS, groundSegments } from '../src/data/levels.js'

test('every spawn, checkpoint and monster is on solid ground, and gaps stay open', () => {
  for (const level of LEVELS) {
    const segments = groundSegments(level)
    for (const x of [level.spawn, level.checkpoint, ...level.enemyXs]) {
      assert.ok(
        segments.some(([start, width]) => x - 15 >= start && x + 15 <= start + width),
        level.id + ' at ' + x,
      )
    }
    assert.equal(segments.length, level.gaps.length + 1)
    for (const [index, [left, right]] of level.gaps.entries()) {
      const [start, width] = segments[index]
      assert.equal(start + width, left)
      assert.equal(segments[index + 1][0], right)
    }
    assert.equal(segments.at(-1)[0] + segments.at(-1)[1], level.length)
  }
})
