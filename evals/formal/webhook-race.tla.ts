let recorded = false
let applications = 0
let firstChecked = false
let secondChecked = false
let firstApplied = false
let secondApplied = false

export function checkFirst() {
  if (!recorded) firstChecked = true
}

export function checkSecond() {
  if (!recorded) secondChecked = true
}

export function applyFirst() {
  if (firstChecked && !firstApplied) {
    applications++
    firstApplied = true
  }
}

export function applySecond() {
  if (secondChecked && !secondApplied) {
    applications++
    secondApplied = true
  }
}

export function record() {
  if (firstApplied || secondApplied) recorded = true
}

export const appliedOnce = () => applications <= 1
export const acknowledged = () => !recorded || applications >= 1
