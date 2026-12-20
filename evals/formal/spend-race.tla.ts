let balance = 1
let approved = 0
let attempts = 0
let first = 'idle'
let second = 'idle'

export function readFirst() {
  if (first === 'idle') first = balance === 1 ? 'approved' : 'refused'
}

export function readSecond() {
  if (second === 'idle') second = balance === 1 ? 'approved' : 'refused'
}

export function commitFirst() {
  if (first === 'approved' || first === 'refused') {
    if (first === 'approved') {
      balance = 0
      approved++
    }
    attempts++
    first = 'done'
  }
}

export function commitSecond() {
  if (second === 'approved' || second === 'refused') {
    if (second === 'approved') {
      balance = 0
      approved++
    }
    attempts++
    second = 'done'
  }
}

export const conserved = () => balance + approved === 1 && balance >= 0
export const spentAvailableCredit = () => attempts === 0 || approved >= 1
