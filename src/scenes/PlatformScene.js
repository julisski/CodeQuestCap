import Phaser from 'phaser'
import { GROUND_Y, LEDGE_HEIGHT, LEVELS, groundSegments } from '../data/levels.js'
import { BattleManager } from '../systems/BattleManager.js'
import {
  isLevelUnlocked,
  loadProgress,
  recordChallenge,
  saveProgress,
} from '../systems/ProgressManager.js'
import { showChallenge } from '../ui/ChallengePanel.js'
import { createHUD, showResult } from '../ui/HUD.js'
import { createTouchControls } from '../ui/TouchControls.js'

const labelStyle = { fontFamily: 'monospace', fontSize: '14px', color: '#fff' }

export class PlatformScene extends Phaser.Scene {
  constructor() {
    super('PlatformScene')
  }

  create({ levelId } = {}) {
    this.progress = loadProgress()
    const index = LEVELS.findIndex((level) => level.id === levelId)
    if (!isLevelUnlocked(this.progress, index)) {
      this.phase = 'leaving'
      this.scene.start('WorldMapScene')
      return
    }
    this.level = LEVELS[index]
    this.battle = new BattleManager(this.progress, this.level)
    this.phase = 'running'
    this.exitBlocked = false
    this.physics.world.resume()
    this.physics.world.setBounds(0, 0, this.level.length, 700)
    this.cameras.main.setBounds(0, 0, this.level.length, 540).setBackgroundColor(this.level.sky)
    this.drawBackground()
    this.createSurfaces()
    this.createPlayer()
    this.createCoinsAndBlocks()
    this.createMonsters()
    this.createCheckpoint()
    this.createExit()
    this.hud = createHUD(this)
    this.touch = createTouchControls(this)
    this.keys = this.input.keyboard.addKeys('A,D,LEFT,RIGHT,SPACE,UP,E')
  }

  drawBackground() {
    const g = this.add.graphics().setDepth(-10)
    g.fillStyle(this.level.accent, 0.28)
    for (let x = 0; x < this.level.length; x += 260) {
      g.fillCircle(x + 75, 110 + (x % 3) * 28, 45)
      g.fillCircle(x + 130, 130 + (x % 2) * 26, 32)
    }
    const colors = [0x527a69, 0x466a62, 0x365c5c]
    for (let x = 0, i = 0; x < this.level.length; x += 210, i++) {
      g.fillStyle(colors[i % 3], 0.58)
      g.fillTriangle(x, 455, x + 100, 250 + (i % 3) * 38, x + 200, 455)
    }
  }

  createSurfaces() {
    this.platforms = this.physics.add.staticGroup()
    const surface = (left, y, width, height, color) => {
      const center = left + width / 2
      const tile = this.add.rectangle(center, y, width, height, color).setStrokeStyle(2, 0x334536)
      this.platforms.add(tile)
      this.add.rectangle(center, y - height / 2 + 3, width - 4, 5, 0xc1df72)
      return tile
    }
    for (const [left, width] of groundSegments(this.level)) {
      surface(left, GROUND_Y + 36, width, 72, this.level.ground)
    }
    for (const [left, y, width] of this.level.platforms) {
      const ledge = surface(left, y, width, LEDGE_HEIGHT, this.level.accent)
      // One-way ledges let players jump up through them or run underneath.
      Object.assign(ledge.body.checkCollision, { down: false, left: false, right: false })
    }
  }

  get respawnX() {
    return this.battle.checkpoint ? this.level.checkpoint : this.level.spawn
  }

  createPlayer() {
    this.player = this.add.container(this.respawnX, 420)
    this.player.add([
      this.add.rectangle(0, 0, 26, 34, 0xffd166).setStrokeStyle(3, 0x483a34),
      this.add.rectangle(4, -6, 13, 7, 0x66c5d0).setStrokeStyle(1, 0x243747),
      this.add.rectangle(-3, 9, 17, 5, 0x5b4baf),
    ])
    this.physics.add.existing(this.player)
    this.player.body.setSize(22, 31).setOffset(-11, -16).setMaxVelocity(260, 900).setDragX(1250)
    this.physics.add.collider(this.player, this.platforms)
    this.cameras.main
      .startFollow(this.player, true, 0.12, 0.08, -120, 70)
      .setDeadzone(180, 120)
      .setRoundPixels(true)
  }

  collectCoin() {
    this.progress.coins++
    saveProgress(this.progress)
    this.hud.refresh()
  }

  createCoinsAndBlocks() {
    const coins = this.physics.add.staticGroup()
    for (const [x, y, count] of this.level.coinRows) {
      for (let i = 0; i < count; i++) {
        coins.add(this.add.circle(x + i * 30, y, 9, 0xffdc62).setStrokeStyle(2, 0x9b672e))
      }
    }
    this.physics.add.overlap(this.player, coins, (_player, coin) => {
      if (!coin.active || this.phase !== 'running') return
      coin.destroy()
      this.collectCoin()
    })

    const blocks = this.physics.add.staticGroup()
    for (const [x, y] of this.level.blocks) {
      blocks.add(this.add.rectangle(x, y, 38, 38, 0xefad43).setStrokeStyle(3, 0x70452c))
      this.add.text(x, y, '?', { ...labelStyle, fontSize: '22px' }).setOrigin(0.5)
    }
    this.physics.add.collider(this.player, blocks, (_player, block) => {
      if (this.phase !== 'running' || block.getData('used')) return
      block.setData('used', true).setFillStyle(0x8f7854)
      this.tweens.add({ targets: block, y: block.y - 8, duration: 70, yoyo: true })
      const id = this.level.id + ':bonus'
      if (this.progress.completedChallenges.includes(id)) {
        this.collectCoin()
      } else {
        this.ask(id, () => {
          recordChallenge(this.progress, id)
          this.collectCoin()
          this.hud.toast('Bonus solved! +1 coin')
        })
      }
    })
  }

  // A jump over a marker still counts as crossing it.
  crossing(x, width) {
    const zone = this.add.zone(x, GROUND_Y / 2, width, GROUND_Y)
    this.physics.add.existing(zone, true)
    return zone
  }

  createMonsters() {
    this.level.enemyXs.forEach((x, index) => {
      if (this.battle.defeated.has(index)) return
      const enemy = this.add
        .rectangle(x, 432, 30, 30, index % 2 ? 0x8e5fb7 : 0xd75a55)
        .setStrokeStyle(3, 0x512d38)
      const trigger = this.crossing(x, 30)
      this.physics.add.overlap(this.player, trigger, () => {
        if (this.phase !== 'running') return
        this.ask(
          `${this.level.id}:monster:${index}`,
          () => {
            this.battle.defeat(index)
            trigger.body.enable = false
            this.tweens.add({
              targets: enemy,
              alpha: 0,
              scaleY: 0.2,
              duration: 160,
              onComplete: () => enemy.destroy(),
            })
            this.hud.refresh()
          },
          true,
        )
      })
    })
  }

  createCheckpoint() {
    const x = this.level.checkpoint
    const active = 0x72d68b
    const flag = this.add
      .rectangle(x, 399, 12, 96, this.battle.checkpoint ? active : 0xf3de82)
      .setStrokeStyle(2, 0x765e38)
    this.add.text(x, 356, '⚑', { ...labelStyle, fontSize: '24px', color: '#233746' }).setOrigin(0.5)
    this.checkpoint = this.crossing(x, 16)
    this.physics.add.overlap(this.player, this.checkpoint, () => {
      if (this.phase !== 'running' || this.battle.checkpoint) return
      this.battle.activateCheckpoint()
      flag.setFillStyle(active)
      this.hud.refresh()
      this.hud.toast('Checkpoint reached!')
    })
  }

  createExit() {
    const x = this.level.length - 180
    this.add.rectangle(x, 400, 54, 96, 0x267653).setStrokeStyle(3, 0x194735)
    this.add.text(x, 371, 'EXIT', labelStyle).setOrigin(0.5)
    this.exit = this.crossing(x, 54)
    this.physics.add.overlap(this.player, this.exit, () => this.tryExit())
  }

  tryExit() {
    if (this.phase !== 'running') return
    if (!this.battle.allDefeated) {
      if (!this.exitBlocked) this.hud.toast('Defeat the remaining monsters first.')
      this.exitBlocked = true
      return
    }
    this.ask(this.level.id + ':final', () => {
      if (!this.battle.complete()) return
      this.hud.refresh()
      const next = LEVELS[LEVELS.indexOf(this.level) + 1]
      this.result(
        this.level.name + ' MASTERED!',
        next ? next.name + ' is now open.' : 'All three worlds mastered!',
        'RETURN TO WORLD MAP',
        () => this.scene.start('WorldMapScene'),
      )
    })
  }

  ask(id, onWin, monster = false) {
    this.phase = 'question'
    this.touch.reset()
    this.physics.world.pause()
    const keyboard = this.input.keyboard
    keyboard.resetKeys()
    keyboard.enabled = false
    showChallenge(this, id, {
      getLives: monster ? () => this.battle.lives : undefined,
      onWin: () => {
        keyboard.enabled = true
        this.phase = 'running'
        this.physics.world.resume()
        onWin()
      },
      onWrong: () => {
        if (!monster) return false
        const gameOver = this.battle.loseLife()
        this.hud.refresh()
        if (gameOver) {
          keyboard.enabled = true
          this.result('GAME OVER', 'All lives lost. Try the level again.', 'RESTART LEVEL', () =>
            this.scene.restart({ levelId: this.level.id }),
          )
        }
        return gameOver
      },
    })
  }

  result(heading, message, action, callback) {
    this.phase = 'result'
    this.physics.world.pause()
    showResult(this, heading, message, action, callback)
  }

  update() {
    if (this.phase !== 'running') return
    const body = this.player.body
    const left = this.keys.LEFT.isDown || this.keys.A.isDown || this.touch.down('left')
    const right = this.keys.RIGHT.isDown || this.keys.D.isDown || this.touch.down('right')
    body.setAccelerationX((Number(right) - Number(left)) * 1500)
    const pressed = Phaser.Input.Keyboard.JustDown
    const jump = this.touch.consumeJump() || pressed(this.keys.SPACE) || pressed(this.keys.UP)
    if (jump && body.blocked.down) body.setVelocityY(-510)
    if (this.player.y > 610) {
      body.reset(this.respawnX, 420)
      this.hud.toast(this.battle.checkpoint ? 'Back at the checkpoint.' : 'Back at the start.')
    }
    if (Math.abs(this.player.x - this.exit.x) > 90) this.exitBlocked = false
    else if (pressed(this.keys.E)) this.tryExit()
  }
}
