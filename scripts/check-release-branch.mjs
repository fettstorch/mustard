import { execFileSync } from 'node:child_process'

const branch = execFileSync('git', ['branch', '--show-current'], { encoding: 'utf8' }).trim()
if (branch !== 'main') {
  console.error(
    `Refusing to build release ZIPs from ${branch || 'a detached HEAD'}. Switch to main first.`,
  )
  process.exitCode = 1
}
