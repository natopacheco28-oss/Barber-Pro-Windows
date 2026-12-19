import { it, expect } from 'vitest'
import { defaultUser, defaultPassword, defaultMasterKey } from '../src/main/secrets'

it('reconstruye los secretos iniciales', () => {
  console.log('usuario:', JSON.stringify(defaultUser()))
  console.log('password:', JSON.stringify(defaultPassword()))
  console.log('master:', JSON.stringify(defaultMasterKey()))
  expect(defaultUser().length).toBeGreaterThan(0)
  expect(defaultPassword().length).toBeGreaterThan(0)
  expect(defaultMasterKey().length).toBeGreaterThan(0)
})