import assert from 'node:assert/strict'
import { beforeEach, afterEach, test } from 'node:test'
import { LEVELS } from '../src/data/levels.js'
import { BattleManager } from '../src/systems/BattleManager.js'
import {
  MAX_LIVES,
  hasSaveWarning,
  isLevelMastered,
  isLevelUnlocked,
  loadProgress,
  recordChallenge,
  saveProgress,
} from '../src/systems/ProgressManager.js'

const [village, peaks] = LEVELS
const key = 'codequest-progress'
const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
let store

beforeEach(() => {
  store = new Map()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (name) => store.get(name) ?? null,
      setItem: (name, value) => store.set(name, value),
    },
  })
  loadProgress()
})

afterEach(() => {
  if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage)
  else delete globalThis.localStorage
})

test('old completion and collectibles survive migration without relocking routes', () => {
  store.set(
    key,
    JSON.stringify({
      completedLevels: ['village', 'village', 'unknown'],
      syntaxFragment: true,
      hiddenByte: true,
      chestLoopRune: true,
      completedChallenges: ['village:reward', 'village:reward', null],
      coins: 12,
      monsterProgress: { peaks: [0, 1, 0, -1, '2', 9] },
    }),
  )
  const p = loadProgress()
  assert.deepEqual(p.completedLevels, ['village'])
  assert.deepEqual(p.masteredLevels, ['village'])
  assert.deepEqual(p.completedChallenges, ['village:reward'])
  assert.equal(p.coins, 12)
  assert.ok(p.hiddenByte && p.syntaxFragment && p.chestLoopRune)
  assert.equal(p.mapNode, 'peaks')
  assert.ok(isLevelUnlocked(p, 1))
  assert.equal(isLevelUnlocked(p, 2), false)
  assert.deepEqual(new BattleManager(p, peaks).defeated, new Set([0, 1]))
})

test('invalid saves recover and explicit mastery controls route access', () => {
  store.set(key, '{')
  assert.equal(loadProgress().coins, 0)
  assert.equal(hasSaveWarning(), true)
  store.set(
    key,
    JSON.stringify({
      coins: '500',
      hiddenByte: 'false',
      mapNode: 'docks',
      completedLevels: ['village', 'peaks'],
      masteredLevels: [],
      runs: { village: { lives: 0, defeated: [1] } },
      monsterProgress: { village: [0, 1] },
    }),
  )
  const p = loadProgress()
  assert.equal(p.coins, 0)
  assert.equal(p.hiddenByte, false)
  assert.equal(p.mapNode, 'camp')
  assert.equal(isLevelUnlocked(p, 1), false)
  assert.deepEqual(p.runs, {})
  assert.equal(hasSaveWarning(), false)
})

test('reload keeps lost lives, checkpoint and defeated monsters together per level', () => {
  const p = loadProgress()
  const battle = new BattleManager(p, village)
  assert.equal(battle.defeat(0), true)
  assert.equal(battle.defeat(0), false)
  assert.equal(battle.defeat(-1), false)
  assert.equal(battle.defeat(1.5), false)
  assert.equal(battle.defeat(village.enemyXs.length), false)
  battle.activateCheckpoint()
  assert.equal(battle.loseLife(), false)
  const restored = loadProgress()
  const resumed = new BattleManager(restored, village)
  assert.equal(resumed.lives, MAX_LIVES - 1)
  assert.equal(resumed.checkpoint, true)
  assert.deepEqual(resumed.defeated, new Set([0]))
  assert.equal(new BattleManager(restored, peaks).lives, MAX_LIVES)
  assert.deepEqual(restored.completedChallenges, ['village:monster:0'])
})

test('game over immediately clears the run and preserves permanent history', () => {
  const battle = new BattleManager(loadProgress(), village)
  battle.defeat(0)
  battle.activateCheckpoint()
  for (let i = 1; i <= MAX_LIVES; i++) assert.equal(battle.loseLife(), i === MAX_LIVES)
  assert.equal(battle.lives, 0)
  assert.equal(battle.defeat(1), false)
  const p = loadProgress()
  assert.deepEqual(p.completedChallenges, ['village:monster:0'])
  assert.deepEqual(p.runs, {})
  assert.deepEqual(p.monsterProgress, {})
  const restart = new BattleManager(p, village)
  assert.equal(restart.lives, MAX_LIVES)
  assert.equal(restart.checkpoint, false)
  assert.equal(restart.defeated.size, 0)
})

test('mastery requires every monster and resets the run before leaving the victory screen', () => {
  const battle = new BattleManager(loadProgress(), village)
  assert.equal(battle.complete(), false)
  village.enemyXs.forEach((_, index) => battle.defeat(index))
  assert.equal(battle.allDefeated, true)
  assert.equal(isLevelUnlocked(loadProgress(), 1), false)
  assert.equal(battle.complete(), true)
  assert.equal(battle.complete(), false)
  const p = loadProgress()
  assert.ok(p.syntaxFragment && isLevelMastered(p, 'village'))
  assert.ok(p.completedChallenges.includes('village:final'))
  assert.ok(p.completedChallenges.includes('village:reward'))
  assert.equal(isLevelUnlocked(p, 1), true)
  assert.equal(isLevelUnlocked(p, 2), false)
  assert.equal(new BattleManager(p, village).defeated.size, 0)
  assert.deepEqual(p.runs, {})
})

test('a failed write preserves newer progress across scenes and recovers on retry', () => {
  const p = loadProgress()
  recordChallenge(p, 'cave')
  p.hiddenByte = true
  saveProgress(p)
  const { setItem } = globalThis.localStorage
  globalThis.localStorage.setItem = () => {
    throw new Error('Quota exceeded')
  }
  const battle = new BattleManager(p, village)
  village.enemyXs.forEach((_, index) => battle.defeat(index))
  battle.complete()
  assert.equal(hasSaveWarning(), true)
  const inMemory = loadProgress()
  assert.equal(isLevelUnlocked(inMemory, 1), true)
  assert.equal(inMemory.hiddenByte, true)
  globalThis.localStorage.setItem = setItem
  assert.equal(saveProgress(inMemory), true)
  assert.equal(hasSaveWarning(), false)
  assert.ok(JSON.parse(store.get(key)).masteredLevels.includes('village'))
})

test('blocked reads keep the last successful save available', () => {
  const p = loadProgress()
  p.coins = 42
  assert.ok(saveProgress(p))
  globalThis.localStorage.getItem = () => {
    throw new Error('Blocked')
  }
  assert.equal(loadProgress().coins, 42)
  assert.equal(hasSaveWarning(), true)
})

test('old victories do not skip the next run, but replay progress resumes before the final', () => {
  const enemies = village.enemyXs.map((_, i) => i)
  store.set(
    key,
    JSON.stringify({
      completedLevels: ['village'],
      monsterProgress: { village: enemies },
    }),
  )
  const replay = new BattleManager(loadProgress(), village)
  assert.equal(replay.defeated.size, 0)
  replay.loseLife()
  enemies.forEach((index) => replay.defeat(index))
  const resumed = new BattleManager(loadProgress(), village)
  assert.equal(resumed.lives, MAX_LIVES - 1)
  assert.ok(resumed.allDefeated)
  assert.ok(resumed.complete())
  const p = loadProgress()
  assert.deepEqual(p.completedLevels, ['village'])
  assert.deepEqual(p.masteredLevels, ['village'])
  assert.deepEqual(p.runs, {})
})
