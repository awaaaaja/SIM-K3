import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

export function credentialValue(text, label) {
  const line = text.split(/\r?\n/).find((entry) => entry.split(':', 1)[0].trim().toLowerCase() === label.toLowerCase())
  return line?.slice(line.indexOf(':') + 1).trim().replace(/^`|`$/g, '')
}

for (const file of ['.env.local', '.env']) {
  if (existsSync(file)) process.loadEnvFile(file)
}

export const dataDir = resolve(process.env.SIM_K3_DATA || 'data')
export const fileDir = resolve(dataDir, 'files')
