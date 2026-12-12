function drawPath(graphics, [start, ...points]) {
  graphics.beginPath().moveTo(start.x, start.y)
  for (const point of points) graphics.lineTo(point.x, point.y)
  graphics.strokePath()
}

function drawVillage(scene) {
  const trees = [
    [65, 86],
    [110, 62],
    [140, 100],
    [245, 73],
    [280, 115],
    [280, 158],
    [80, 205],
    [110, 235],
    [820, 225],
    [865, 245],
    [900, 215],
    [370, 420],
    [330, 450],
    [750, 442],
    [790, 410],
  ]
  trees.forEach(([x, y], i) => {
    scene.add
      .container(x, y, [
        scene.add.rectangle(0, 12, 8, 18, 0x815a38),
        scene.add.circle(0, -2, 17, 0x287a45),
        scene.add.circle(-10, -7, 11, 0x3f9b50),
        scene.add.circle(10, -8, 12, 0x55ad51),
      ])
      .setScale(i % 4 === 0 ? 1.2 : 1)
  })

  const houses = [
    [340, 165, 0xc76751, 'CAMP'],
    [448, 136, 0xd4a947, 'INN'],
    [495, 193, 0x648b57, 'SHOP'],
  ]
  for (const [x, y, roof, label] of houses) {
    scene.add.container(x, y, [
      scene.add.rectangle(0, 7, 48, 34, 0xe8d39a).setStrokeStyle(2, 0x6c5134),
      scene.add.triangle(0, -19, 0, 24, 30, 0, 60, 24, roof).setStrokeStyle(2, 0x614632),
      scene.add.rectangle(0, 15, 10, 18, 0x76513b),
      scene.add.rectangle(-14, 9, 8, 10, 0x8cc9da).setStrokeStyle(1, 0x76513b),
      scene.add.rectangle(14, 9, 8, 10, 0x8cc9da).setStrokeStyle(1, 0x76513b),
      scene.add
        .text(0, 34, label, { fontFamily: 'monospace', fontSize: '11px', color: '#294833' })
        .setOrigin(0.5),
    ])
  }
}

export function drawMap(scene, roads) {
  scene.cameras.main.setBackgroundColor('#9bdcf0')
  const terrain = scene.add.graphics()
  terrain.fillGradientStyle(0x9bdcf0, 0x9bdcf0, 0xc6eb9a, 0xc6eb9a, 1)
  terrain.fillRect(0, 0, 960, 540)
  terrain.fillStyle(0x87c96d)
  terrain.fillEllipse(165, 120, 350, 180)
  terrain.fillEllipse(745, 110, 360, 190)
  terrain.fillEllipse(500, 438, 580, 200)
  terrain.fillStyle(0x62ad5c)
  terrain.fillEllipse(160, 150, 250, 115)
  terrain.fillEllipse(760, 150, 270, 120)
  terrain.fillEllipse(490, 430, 430, 130)

  const river = [
    { x: 860, y: 0 },
    { x: 800, y: 100 },
    { x: 735, y: 180 },
    { x: 650, y: 245 },
    { x: 620, y: 340 },
    { x: 540, y: 420 },
    { x: 455, y: 540 },
  ]
  drawPath(terrain.lineStyle(44, 0x4ab8d1), river)
  drawPath(terrain.lineStyle(6, 0x9be6e9, 0.9), river)
  terrain.fillStyle(0x526b79)
  terrain.fillTriangle(650, 184, 720, 30, 790, 184)
  terrain.fillTriangle(722, 192, 810, 10, 896, 192)
  terrain.fillStyle(0xe6f3e7)
  terrain.fillTriangle(692, 92, 720, 30, 748, 92)
  terrain.fillTriangle(780, 72, 810, 10, 842, 78)
  drawVillage(scene)

  const paths = scene.add.graphics()
  for (const road of roads) drawPath(paths.lineStyle(23, 0x9b7449), road)
  for (const road of roads) drawPath(paths.lineStyle(3, 0xd6bc7c), road)
  const bridge = scene.add.container(641, 274).setAngle(28)
  bridge.add(scene.add.rectangle(0, 0, 60, 28, 0xb99b6a).setStrokeStyle(3, 0x6c533d))
  for (let x = -20; x <= 20; x += 10) bridge.add(scene.add.rectangle(x, 0, 2, 24, 0x806044))

  const labels = [
    ['START CAMP', 130, 335],
    ['BYTEWOOD', 390, 259],
    ['MOSS CAVE', 490, 386],
    ['PEAK TRAIL', 462, 44],
    ['RIVER BRIDGE', 665, 220],
    ['FINAL GATE', 805, 335],
  ]
  for (const [label, x, y] of labels) {
    scene.add
      .text(x, y, label, {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: '#294833',
        stroke: '#e8f2c9',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
  }
}

export function makeMapHero(scene, { x, y }) {
  const legs = scene.add.container(0, 8, [
    scene.add.rectangle(-3, 0, 5, 8, 0x344c7d),
    scene.add.rectangle(5, 0, 5, 8, 0x344c7d),
  ])
  const hero = scene.add
    .container(x, y, [
      scene.add.ellipse(0, 15, 25, 8, 0x243c37, 0.35),
      scene.add.rectangle(-3, 0, 9, 17, 0x7355bd).setStrokeStyle(1, 0x342750),
      scene.add.rectangle(2, -2, 13, 17, 0xffcf63).setStrokeStyle(2, 0x49382a),
      scene.add.rectangle(3, -14, 14, 11, 0xf0bd91).setStrokeStyle(2, 0x49382a),
      scene.add.rectangle(7, -15, 8, 4, 0x5cc6d2),
      legs,
    ])
    .setDepth(10)
  const walk = scene.tweens.add({
    targets: legs,
    angle: { from: -20, to: 20 },
    duration: 130,
    yoyo: true,
    repeat: -1,
    paused: true,
  })
  return { hero, walk }
}
