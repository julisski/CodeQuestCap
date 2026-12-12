import { LEVELS } from '../data/levels.js'

const SAVE_KEY = 'codequest-progress'
export const MAX_LIVES = 5

// A failed write leaves storage behind the current game. Keep that game's
// snapshot across scene changes until a later write succeeds.
let snapshot = '{}'
let unsaved = false
let warning = false

export function hasSaveWarning() {
  return warning
}

function unique(values, isValid) {
  return Array.isArray(values) ? [...new Set(values.filter(isValid))] : []
}

function readRun(old, level, mastered) {
  const { id, enemyXs } = level
  // Only pre-run saves lack the runs field. Never resurrect stale defeats
  // after an ended run, even if monsterProgress still contains them.
  const legacy = !Object.hasOwn(old, 'runs')
  const run = legacy ? { lives: MAX_LIVES, defeated: old.monsterProgress?.[id] } : old.runs?.[id]
  if (!Number.isInteger(run?.lives) || run.lives < 1 || run.lives > MAX_LIVES) return null
  const defeated = unique(
    run.defeated,
    (index) => Number.isInteger(index) && index >= 0 && index < enemyXs.length,
  )
  if (legacy && (!defeated.length || (mastered && defeated.length === enemyXs.length))) return null
  return { lives: run.lives, defeated, checkpoint: run.checkpoint === true }
}

function normalize(old) {
  if (!old || typeof old !== 'object') old = {}
  const knownLevel = (id) => LEVELS.some((level) => level.id === id)
  const completedLevels = unique(old.completedLevels, knownLevel)
  const progress = {
    completedLevels,
    // Older releases used completion alone to unlock the next route.
    masteredLevels: Array.isArray(old.masteredLevels)
      ? unique(old.masteredLevels, knownLevel)
      : [...completedLevels],
    completedChallenges: unique(
      old.completedChallenges,
      (id) => typeof id === 'string' && id.length > 0,
    ),
    hiddenByte: old.hiddenByte === true,
    chestSyntaxFragment: old.chestSyntaxFragment === true,
    chestLoopRune: old.chestLoopRune === true,
    coins: Number.isSafeInteger(old.coins) && old.coins >= 0 ? old.coins : 0,
    runs: {},
    monsterProgress: {},
  }
  for (const level of LEVELS) {
    const { id, reward } = level
    progress[reward] = old[reward] === true
    if (progress[reward]) recordChallenge(progress, id + ':reward')
    const run = readRun(old, level, isLevelMastered(progress, id))
    if (run) {
      progress.runs[id] = run
      progress.monsterProgress[id] = run.defeated
    }
  }
  const unlocked = LEVELS.filter((_, index) => isLevelUnlocked(progress, index))
  const mapNodes = ['camp', 'cave', ...unlocked.map((level) => level.id)]
  progress.mapNode = mapNodes.includes(old.mapNode)
    ? old.mapNode
    : unlocked.length > 1
      ? unlocked.at(-1).id
      : 'camp'
  return progress
}

export function loadProgress() {
  if (!unsaved) {
    try {
      const raw = globalThis.localStorage.getItem(SAVE_KEY) || '{}'
      const progress = normalize(JSON.parse(raw))
      snapshot = raw
      warning = false
      return progress
    } catch {
      warning = true
    }
  }
  return normalize(JSON.parse(snapshot))
}

export function saveProgress(progress) {
  snapshot = JSON.stringify(progress)
  try {
    globalThis.localStorage.setItem(SAVE_KEY, snapshot)
    unsaved = false
    warning = false
  } catch {
    unsaved = true
    warning = true
  }
  return !unsaved
}

export function recordChallenge(progress, id) {
  if (!progress.completedChallenges.includes(id)) progress.completedChallenges.push(id)
}

export function isLevelMastered(progress, levelId) {
  return progress.masteredLevels.includes(levelId)
}

export function isLevelUnlocked(progress, levelIndex) {
  return (
    Boolean(LEVELS[levelIndex]) &&
    LEVELS.slice(0, levelIndex).every((level) => isLevelMastered(progress, level.id))
  )
}
