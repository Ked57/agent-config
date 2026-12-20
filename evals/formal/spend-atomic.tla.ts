let balance = 1
let approved = 0
let attempts = 0

export function spend() {
  if (attempts < 2) {
    attempts++
    if (balance >= 1) {
      balance--
      approved++
    }
  }
}

export const conserved = () => balance + approved === 1 && balance >= 0
export const spentAvailableCredit = () => attempts === 0 || approved >= 1
