import Phaser from 'phaser'
import { LEVELS } from '../data/levels.js'
import {
  isLevelMastered,
  isLevelUnlocked,
  loadProgress,
  recordChallenge,
  saveProgress,
} from '../systems/ProgressManager.js'
import { showChallenge } from '../ui/ChallengePanel.js'
import { createQuestLog, showSaveWarning } from '../ui/HUD.js'
import { drawMap, makeMapHero } from '../ui/MapArt.js'

const NODES = [
  {
    id: 'camp',
    x: 130,
    y: 300,
    label: 'Starting Camp',
    desc: 'Start your adventure at Bytewood Village.',
  },
  {
    id: 'village',
    x: 390,
    y: 220,
    label: 'Bytewood Village',
    desc: 'Learn how Python prints text and numbers.',
  },
  {
    id: 'cave',
    x: 490,
    y: 350,
    label: 'Mosslight Cache',
    desc: 'Solve a bonus puzzle to collect the Hidden Byte.',
  },
  {
    id: 'peaks',
    x: 380,
    y: 120,
    label: 'Python Peaks',
    desc: 'Follow a loop through the mountains.',
  },
  { id: 'docks', x: 805, y: 300, label: 'Data Docks', desc: 'Read the weather data from an API.' },
]

// The hero follows the same road segments that appear on the map.
const [camp, village, cave, peaks, docks] = NODES
const eastFork = { x: 500, y: 255 }
const hub = { x: 595, y: 250 }
const ROADS = [
  [camp, { x: 230, y: 300 }, { x: 300, y: 250 }, village, eastFork, hub, { x: 690, y: 300 }, docks],
  [village, { x: 390, y: 170 }, peaks, { x: 470, y: 72 }, hub],
  [eastFork, cave, hub],
]

const neighbors = new Map(ROADS.flat().map((point) => [point, []]))
for (const road of ROADS) {
  for (let i = 1; i < road.length; i++) {
    neighbors.get(road[i - 1]).push(road[i])
    neighbors.get(road[i]).push(road[i - 1])
  }
}

function findRoute(start, end) {
  const queue = [[start]]
  const visited = new Set([start])
  while (queue.length) {
    const path = queue.shift()
    const current = path.at(-1)
    if (current === end) return path
    for (const next of neighbors.get(current)) {
      if (visited.has(next)) continue
      visited.add(next)
      queue.push([...path, next])
    }
  }
  return []
}

const font = { fontFamily: 'monospace', color: '#fff' }
const ribbon = { ...font, color: '#fff6ce', backgroundColor: '#294f3d', padding: { x: 10, y: 6 } }

export class WorldMapScene extends Phaser.Scene {
  constructor() {
    super('WorldMapScene')
  }

  create() {
    // Phaser reuses this object each time a level exits.
    this.travelling = false
    this.busy = false
    this.progress = loadProgress()
    drawMap(this, ROADS)
    this.add.text(22, 14, 'CODEQUEST  •  BYTEWOOD WORLD MAP', { ...ribbon, fontSize: '18px' })
    this.add
      .text(
        480,
        519,
        'Tap a marker or use the arrow keys to travel. Tap PLAY or press Enter to begin.',
        {
          ...ribbon,
          fontSize: '14px',
        },
      )
      .setOrigin(0.5)
    this.quest = createQuestLog(this, this.progress)
    showSaveWarning(this)

    this.nodeObjects = NODES.map((node, i) => this.createMarker(node, i))
    this.currentNode =
      this.nodeObjects.find(({ node, unlocked }) => unlocked && node.id === this.progress.mapNode)
        ?.node ?? camp
    const { hero, walk } = makeMapHero(this, this.currentNode)
    this.mapHero = hero
    this.walkTween = walk
    this.createPreview()

    const keyboard = this.input.keyboard
    if (keyboard) keyboard.enabled = true
    keyboard?.on('keydown', this.onMapKey, this)
    this.events.once('shutdown', () => keyboard?.off('keydown', this.onMapKey, this))
  }

  createMarker(node, index) {
    const levelIndex = LEVELS.findIndex((level) => level.id === node.id)
    const unlocked = levelIndex < 0 || isLevelUnlocked(this.progress, levelIndex)
    const done = node === cave ? this.progress.hiddenByte : isLevelMastered(this.progress, node.id)
    const color = done ? 0x338850 : unlocked ? 0x216fa4 : 0x58616a
    const marker = this.add.circle(node.x, node.y, 18, color).setStrokeStyle(4, 0xfff0ad)
    const caption = this.add
      .text(node.x, node.y, done ? '✓' : String(index), {
        ...font,
        fontSize: '17px',
        fontStyle: 'bold',
      })
      .setOrigin(0.5)
    if (unlocked) {
      marker
        .setInteractive({
          hitArea: new Phaser.Geom.Circle(18, 18, 32),
          hitAreaCallback: Phaser.Geom.Circle.Contains,
          useHandCursor: true,
        })
        .on('pointerdown', () => this.travelTo(node))
    }
    return { node, marker, caption, unlocked }
  }

  createPreview() {
    this.previewName = this.add.text(-268, -34, '', {
      ...font,
      color: '#fff4c0',
      fontSize: '19px',
      fontStyle: 'bold',
    })
    this.previewDesc = this.add.text(-268, -6, '', {
      ...font,
      fontSize: '16px',
      wordWrap: { width: 390 },
    })
    this.previewButton = this.add
      .text(200, 0, 'PLAY', {
        ...font,
        fontStyle: 'bold',
        fontSize: '20px',
        backgroundColor: '#36794c',
        padding: { x: 32, y: 14 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
    this.previewButton.on('pointerdown', () => this.play())
    this.preview = this.add
      .container(480, 450, [
        this.add.rectangle(0, 0, 580, 96, 0x1d3442, 0.98).setStrokeStyle(3, 0xffe08a),
        this.previewName,
        this.previewDesc,
        this.previewButton,
      ])
      .setVisible(false)
  }

  showPreview() {
    const node = this.currentNode
    this.previewName.setText(node.label)
    this.previewDesc.setText(
      node === cave && this.progress.hiddenByte
        ? 'Hidden Byte collected! You can replay the puzzle.'
        : node.desc,
    )
    this.previewButton.setVisible(node !== camp)
    this.preview.setVisible(true)
  }

  onMapKey(event) {
    if (event.repeat || this.busy || this.travelling) return
    if (event.key === 'Enter') {
      if (this.preview.visible) this.play()
      else this.showPreview()
      return
    }

    const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key]
    if (!step) return
    const stops = this.nodeObjects.filter((entry) => entry.unlocked)
    const index = stops.findIndex((entry) => entry.node === this.currentNode)
    this.travelTo(stops[Phaser.Math.Wrap(index + step, 0, stops.length)].node)
  }

  travelTo(node) {
    if (this.busy || this.travelling) return
    if (!this.nodeObjects.some((entry) => entry.unlocked && entry.node === node)) return
    if (this.currentNode === node) {
      this.showPreview()
      return
    }

    const route = findRoute(this.currentNode, node)
    if (!route.length) return
    this.travelling = true
    this.preview.setVisible(false)
    this.walkTween.resume()
    const tweens = route.slice(1).map(({ x, y }, i) => ({
      x,
      y,
      duration: Math.max(220, Math.hypot(x - route[i].x, y - route[i].y) * 3.2),
      ease: 'Linear',
    }))
    this.tweens.chain({
      targets: this.mapHero,
      tweens,
      onComplete: () => {
        this.walkTween.pause()
        this.travelling = false
        this.currentNode = node
        this.progress.mapNode = node.id
        saveProgress(this.progress)
        showSaveWarning(this)
        this.showPreview()
      },
    })
  }

  play() {
    if (this.busy || this.travelling || !this.preview.visible || this.currentNode === camp) return
    this.busy = true
    if (this.currentNode === cave) {
      this.openCache()
    } else {
      this.scene.start('PlatformScene', { levelId: this.currentNode.id })
    }
  }

  openCache() {
    const keyboard = this.input.keyboard
    if (keyboard) keyboard.enabled = false
    showChallenge(this, 'cave', {
      onWrong: () => false,
      onWin: () => {
        this.progress.hiddenByte = true
        recordChallenge(this.progress, 'cave')
        saveProgress(this.progress)
        showSaveWarning(this)
        this.quest.refresh()
        const entry = this.nodeObjects.find((entry) => entry.node === cave)
        entry.marker.setFillStyle(0x338850)
        entry.caption.setText('✓')
        this.showPreview()
        if (keyboard) keyboard.enabled = true
        this.busy = false
      },
    })
  }
}
