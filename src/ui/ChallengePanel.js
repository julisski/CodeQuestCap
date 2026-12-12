import { ChallengeManager } from '../systems/ChallengeManager.js'
import './ChallengePanel.css'

function challengeTitle(id) {
  if (id === 'cave') return 'Mosslight Cache'
  const [, kind, index] = id.split(':')
  if (kind === 'final') return 'Final challenge'
  if (kind === 'bonus') return 'Bonus block'
  return `Monster ${Number(index) + 1}`
}

export function showChallenge(scene, id, { onWin, onWrong, getLives }) {
  const challenge = new ChallengeManager(id)
  const { prompt, snippet, lines } = challenge.question
  const dialog = document.createElement('dialog')
  dialog.className = 'challenge'
  dialog.dataset.challenge = id
  dialog.setAttribute('aria-labelledby', 'challenge-prompt')
  dialog.innerHTML = `
    <div>
      <header></header>
      <h2 id="challenge-prompt"></h2>
      <pre></pre>
    </div>
    <div>
      <p></p>
      <div class="choices"></div>
    </div>
    <div role="status"></div>
  `
  function updateHeader() {
    const lives = getLives?.()
    const lifeCount = lives == null ? '' : `  ·  ${lives} ${lives === 1 ? 'life' : 'lives'} left`
    dialog.querySelector('header').textContent = challengeTitle(id) + lifeCount
  }
  updateHeader()
  dialog.querySelector('h2').textContent = prompt
  dialog.querySelector('p').textContent = lines
    ? 'Build the program by tapping lines or pressing number keys. The third pick checks your code.'
    : 'Tap an answer or press 1, 2 or 3.'
  const code = dialog.querySelector('pre')
  const feedback = dialog.querySelector('[role=status]')
  const choices = dialog.querySelector('.choices')
  const buttons = challenge.choices.map((text, index) => {
    const button = document.createElement('button')
    button.dataset.choice = index + 1
    const label = document.createElement('code')
    label.textContent = text
    button.append(label)
    button.addEventListener('click', () => choose(index))
    choices.append(button)
    return button
  })

  const undo = document.createElement('button')
  if (lines) {
    undo.textContent = 'Undo last line'
    undo.addEventListener('click', undoLine)
    code.after(undo)
    renderLines()
  } else {
    code.textContent = snippet
  }

  function renderLines() {
    const { selected } = challenge
    code.textContent = lines.map((_, index) => selected[index] ?? '⋯').join('\n')
    buttons.forEach((button, index) => {
      button.disabled = selected.includes(challenge.choices[index])
    })
    undo.disabled = selected.length === 0
  }

  function undoLine() {
    challenge.undo()
    renderLines()
  }

  function choose(index) {
    const { solved, feedback: explanation } = challenge.choose(index)
    if (solved) {
      close()
      onWin()
      return
    }
    if (explanation && onWrong?.()) {
      close()
      return
    }
    if (lines) renderLines()
    if (explanation) updateHeader()
    feedback.textContent = explanation || ''
  }

  function handleKey(event) {
    if (event.ctrlKey || event.altKey || event.metaKey) return
    // The canvas also listens for Enter and Space. Keep the modal's actions local.
    event.stopPropagation()
    const button = buttons[Number(event.key) - 1]
    if (button || (lines && event.key === 'Backspace')) {
      event.preventDefault()
      if (!event.repeat) (button ?? undo).click()
    } else if (event.repeat && event.key === 'Enter') {
      event.preventDefault()
    }
  }

  function close() {
    scene.events.off('shutdown', close)
    window.removeEventListener('keydown', handleKey, true)
    dialog.close()
    dialog.remove()
  }

  // Dismissing a required battle would leave the world paused without a way to resume.
  dialog.addEventListener('cancel', (event) => event.preventDefault())
  document.querySelector('#app').append(dialog)
  dialog.showModal()
  window.addEventListener('keydown', handleKey, true)
  scene.events.once('shutdown', close)
}
