import {test} from 'node:test'
import assert from 'node:assert/strict'
import {weekly} from './pulse.js'
const d=(day,contacts,clicks,delivered)=>({day,metrics:{contacts,clicks,delivered}})
const r=[d('2026-12-28',90,1,100),d('2026-12-21',100,3,100)]
test('Audience drop of ten percent triggers warning',()=>assert.equal(weekly('hubspot',r)[0].alert,true))
test('Click decline uses percentage points',()=>assert.equal(weekly('brevo',r)[0].delta,-2))
test('Small samples suppress warnings',()=>assert.equal(weekly('brevo',[d('2026-12-28',0,0,99),r[1]])[0].alert,false))
test('No baseline is unavailable',()=>assert.equal(weekly('brevo',[r[0]])[0].delta,null))
test('Empty snapshots do not create reports',()=>assert.equal(weekly('brevo',[]).length,0))
test('UTC weeks select newest daily snapshot',()=>assert.equal(weekly('hubspot',[d('2026-12-29',1,0,0),...r]).length,2))
test('Missing daily snapshot is never treated as zero',()=>assert.equal(weekly('hubspot',[d('2026-12-29',1,0,0),...r])[0].delta,null))
