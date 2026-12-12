import { MAX_LIVES, recordChallenge, saveProgress } from './ProgressManager.js'

export class BattleManager {
  #ended = false

  constructor(progress, level) {
    this.progress = progress
    this.level = level
    this.run = progress.runs[level.id] ?? { lives: MAX_LIVES, defeated: [], checkpoint: false }
  }

  get lives() {
    return this.run.lives
  }

  get defeated() {
    return new Set(this.run.defeated)
  }

  get allDefeated() {
    return this.run.defeated.length === this.level.enemyXs.length
  }

  get checkpoint() {
    return this.run.checkpoint
  }

  activateCheckpoint() {
    if (this.#ended || this.checkpoint) return
    this.run.checkpoint = true
    this.#save()
  }

  defeat(index) {
    if (
      this.#ended ||
      !Number.isInteger(index) ||
      index < 0 ||
      index >= this.level.enemyXs.length ||
      this.run.defeated.includes(index)
    )
      return false
    this.run.defeated.push(index)
    recordChallenge(this.progress, this.level.id + ':monster:' + index)
    this.#save()
    return true
  }

  loseLife() {
    if (!this.#ended) {
      this.run.lives--
      this.#ended = this.lives === 0
      this.#save()
    }
    return this.lives === 0
  }

  complete() {
    if (this.#ended || !this.allDefeated) return false
    const { id, reward } = this.level
    const { completedLevels, masteredLevels } = this.progress
    if (!completedLevels.includes(id)) completedLevels.push(id)
    if (!masteredLevels.includes(id)) masteredLevels.push(id)
    this.progress[reward] = true
    this.progress.mapNode = id
    recordChallenge(this.progress, id + ':final')
    recordChallenge(this.progress, id + ':reward')
    this.#ended = true
    this.#save()
    return true
  }

  #save() {
    const { id } = this.level
    // Persist the end of the run before showing the results. Reloading from
    // that screen must behave like pressing the restart or return button.
    if (this.#ended) {
      delete this.progress.runs[id]
      delete this.progress.monsterProgress[id]
    } else {
      this.progress.runs[id] = this.run
      this.progress.monsterProgress[id] = this.run.defeated
    }
    saveProgress(this.progress)
  }
}
