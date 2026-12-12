import Phaser from 'phaser'

export function createTouchControls(scene) {
  const held = new Map()
  let jump = false

  function button(x, width, label, action) {
    const pad = scene.add
      .rectangle(x, 496, width, 66, 0x182f40, 0.95)
      .setScrollFactor(0)
      .setDepth(120)
      .setStrokeStyle(2, 0x79aac2)
      .setInteractive({ useHandCursor: true })
    scene.add
      .text(x, 496, label, {
        fontFamily: 'monospace',
        fontSize: '22px',
        color: '#fff',
        fontStyle: 'bold',
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(121)
    pad.on('pointerdown', (pointer) => {
      if (action === 'jump') jump = true
      else held.set(pointer.id, action)
    })
    pad.on('pointerout', release)
  }

  function release(pointer) {
    held.delete(pointer.id)
  }

  function reset() {
    held.clear()
    jump = false
  }

  button(56, 86, '◀', 'left')
  button(158, 86, '▶', 'right')
  button(884, 126, 'JUMP', 'jump')
  scene.input.on('pointerup', release)
  scene.input.on('pointerupoutside', release)
  scene.game.events.on(Phaser.Core.Events.BLUR, reset)
  scene.events.once('shutdown', () => scene.game.events.off(Phaser.Core.Events.BLUR, reset))

  return {
    reset,
    down: (action) => [...held.values()].includes(action),
    consumeJump() {
      const pressed = jump
      jump = false
      return pressed
    },
  }
}
