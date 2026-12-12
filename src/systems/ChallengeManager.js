import { QUESTIONS } from '../data/questions.js'

export class ChallengeManager {
  constructor(id, random = Math.random) {
    this.question = QUESTIONS[id]
    this.selected = []
    const { lines, answer, wrong } = this.question
    this.choices = lines ? [...lines] : [answer, ...Object.keys(wrong)]

    for (let i = this.choices.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      ;[this.choices[i], this.choices[j]] = [this.choices[j], this.choices[i]]
    }
    // An ordering puzzle must never start in the solved order.
    if (lines && this.inOrder(this.choices)) this.choices.push(this.choices.shift())
  }

  inOrder(lines) {
    return this.question.lines.every((line, i) => line === lines[i])
  }

  choose(index) {
    const choice = this.choices[index]
    if (!choice || this.selected.includes(choice)) return {}

    const { answer, wrong, lines, hint } = this.question
    if (!lines) return choice === answer ? { solved: true } : { feedback: wrong[choice] }

    this.selected.push(choice)
    if (this.selected.length < lines.length) return {}
    if (this.inOrder(this.selected)) return { solved: true }

    this.selected = []
    return { feedback: hint }
  }

  undo() {
    this.selected.pop()
  }
}
