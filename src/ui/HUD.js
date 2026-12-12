import { hasSaveWarning, MAX_LIVES } from '../systems/ProgressManager.js'

const base = { fontFamily: 'monospace', fontSize: '14px', color: '#fff' }

export function createQuestLog(scene, progress) {
  const log = scene.add
    .text(948, 12, '', {
      ...base,
      fontSize: '13px',
      lineSpacing: 4,
      backgroundColor: '#182f40',
      padding: { x: 12, y: 9 },
    })
    .setOrigin(1, 0)
    .setScrollFactor(0)
    .setDepth(100)
  const refresh = () =>
    log.setText([
      'QUEST LOG',
      (progress.syntaxFragment ? '[x]' : '[ ]') + ' Syntax Fragment',
      (progress.loopRune ? '[x]' : '[ ]') + ' Loop Rune',
      (progress.apiCompass ? '[x]' : '[ ]') + ' API Compass',
      (progress.hiddenByte ? '[x]' : '[ ]') + ' Hidden Byte',
      'Coins  ' + progress.coins,
    ])
  refresh()
  return { refresh }
}

export function showSaveWarning(scene) {
  const existing = scene.children.getByName('saveWarning')
  if (!hasSaveWarning()) {
    existing?.destroy()
  } else if (!existing) {
    scene.add
      .text(480, 64, 'Save unavailable. Progress lasts only in this tab.', {
        ...base,
        color: '#fff4b5',
        backgroundColor: '#673840',
        padding: { x: 10, y: 6 },
      })
      .setName('saveWarning')
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(500)
  }
}

export function createHUD(scene) {
  const { level, progress, battle } = scene
  const quest = createQuestLog(scene, progress)
  const label = (y, text, options) =>
    scene.add
      .text(14, y, text, {
        ...base,
        backgroundColor: '#182f40',
        padding: { x: 10, y: 6 },
        ...options,
      })
      .setScrollFactor(0)
      .setDepth(100)
  label(12, level.name, { fontSize: '18px', color: '#fff1b0' })
  const lives = label(48, '', { fontSize: '21px', color: '#ff7980' })
  const monsters = label(87, '')
  label(119, '← → / A D move   SPACE / ↑ jump', { fontSize: '13px' })
  const notice = scene.add
    .text(480, 176, '', {
      ...base,
      fontSize: '18px',
      color: '#fff4b5',
      backgroundColor: '#182f40',
      padding: { x: 14, y: 8 },
    })
    .setOrigin(0.5)
    .setScrollFactor(0)
    .setDepth(110)
    .setVisible(false)
  let timer
  const refresh = () => {
    quest.refresh()
    lives.setText('♥ '.repeat(battle.lives) + '♡ '.repeat(MAX_LIVES - battle.lives))
    monsters.setText(`Monsters  ${battle.defeated.size} / ${level.enemyXs.length}`)
    showSaveWarning(scene)
  }
  refresh()
  return {
    refresh,
    toast(message) {
      timer?.remove()
      notice.setText(message).setVisible(true)
      timer = scene.time.delayedCall(1800, () => notice.setVisible(false))
    },
  }
}

export function showResult(scene, heading, message, action, onContinue) {
  scene.add.rectangle(480, 270, 960, 540, 0x112338, 0.55).setScrollFactor(0).setDepth(300)
  scene.add
    .rectangle(480, 270, 600, 232, 0x182f40)
    .setStrokeStyle(3, 0xffda74)
    .setScrollFactor(0)
    .setDepth(301)
  const label = (y, text, options) =>
    scene.add
      .text(480, y, text, {
        ...base,
        align: 'center',
        fontSize: '17px',
        ...options,
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(302)
  label(206, heading, { fontSize: '24px', color: '#ffda74', fontStyle: 'bold' })
  label(260, message, { wordWrap: { width: 540 }, lineSpacing: 4 })
  const button = label(332, action + '  ↵', {
    backgroundColor: '#267653',
    padding: { x: 22, y: 14 },
  }).setInteractive({ useHandCursor: true })
  let leaving = false
  const proceed = () => {
    if (leaving) return
    leaving = true
    onContinue()
  }
  button.once('pointerdown', proceed)
  scene.input.keyboard.once('keydown-ENTER', proceed)
}
