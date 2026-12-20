let recorded = false
let applications = 0
let deliveries = 0
let failed = false

export function failCreditUpdate() {
  if (deliveries === 0 && !failed) {
    recorded = true
    failed = true
  }
}

export function deliver() {
  if (deliveries < 2) {
    deliveries++
    if (!recorded) {
      recorded = true
      applications++
    }
  }
}

export const appliedOnce = () => applications <= 1
export const acknowledged = () => deliveries === 0 || applications >= 1
