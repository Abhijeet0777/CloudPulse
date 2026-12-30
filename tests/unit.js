import test from 'node:test'
import assert from 'node:assert/strict'
import {change, emptyBoard, sample} from '../domain.js'
import {credentials, hash, verify} from '../server/auth.js'

const resource = {name:'API',region:'ap-south-1',provider:'AWS',status:'Running'}
const initial = change(emptyBoard(),'POST','/resources',resource)
const id = initial.resources[0].id
const path = '/resources/'+id
const report = {resourceId:id,title:'Timeout',severity:'High'}
const active = change(initial,'POST','/incidents',report)
const incident = '/incidents/'+active.incidents[0].id

test('editing keeps the id and leaves the original snapshot unchanged',()=>{
  const next=change(initial,'PUT',path,{...resource,status:'Stopped'})
  assert.equal(next.resources[0].id,id)
  assert.equal(next.resources[0].status,'Stopped')
  assert.equal(initial.resources[0].status,'Running')
  assert.equal(next.revision,2)
})
test('reject invalid resources and case-insensitive duplicates',()=>{
  for(const values of [{name:' api '},{name:'  '},{name:123},{region:''},{status:'Online'},{provider:'Other'}])
    assert.throws(()=>change(initial,'POST','/resources',{...resource,...values}))
})
test('foreign ids cannot be edited or referenced',()=>{
  assert.throws(()=>change(emptyBoard(),'PUT',path,resource),{status:404})
  assert.throws(()=>change(emptyBoard(),'POST','/incidents',report),{status:400})
})
test('reject invalid severity and title',()=>{
  for(const values of [{severity:'Urgent'},{title:' '}])
    assert.throws(()=>change(initial,'POST','/incidents',{...report,...values}))
})
test('guard deletion until resolution and preserve history',()=>{
  assert.throws(()=>change(active,'DELETE',path),{status:409})
  const closed=change(active,'PATCH',incident,{resolved:true})
  assert.throws(()=>change(closed,'PATCH',incident,{resolved:true}),{status:409})
  const final=change(closed,'DELETE',path)
  assert.equal(final.resources.length,0)
  assert.equal(final.incidents[0].name,'API')
  assert.equal(final.activity.length,4)
})
test('limit activity to 100 entries',()=>{
  let board=initial
  for(let i=0;i<102;i++) board=change(board,'PUT',path,resource)
  assert.equal(board.activity.length,100)
})
test('seed uses valid data',()=>{
  const board=sample()
  assert.equal(board.resources.length,9)
  assert.equal(board.incidents.filter(i=>!i.resolved).length,2)
})
test('normalize email and reject invalid credentials',()=>{
  const password='temporary-test'
  assert.equal(credentials({email:' A@B.io ',password}).email,'a@b.io')
  assert.throws(()=>credentials({email:'invalid',password}))
  assert.throws(()=>credentials({email:'a@b.io',password:'short'}))
})
test('salted password verification',async()=>{
  const password='temporary-test'
  const stored=await hash(password)
  assert.notEqual(stored,await hash(password))
  assert.ok(await verify(password,stored))
  assert.equal(await verify('incorrect',stored),false)
})

test('every incident must be resolved before deletion, even after a rename', () => {
  const renamed = change(active, 'PUT', path, {...resource, name: 'API v2'})
  const second = change(renamed, 'POST', '/incidents', {...report, title: 'Slow responses'})
  const partial = change(second, 'PATCH', incident, {resolved: true})
  assert.throws(() => change(partial, 'DELETE', path), {status: 409})
  const closed = change(partial, 'PATCH', '/incidents/' + second.incidents[0].id, {resolved: true})
  const final = change(closed, 'DELETE', path)
  assert.deepEqual(final.incidents.map(i => i.name), ['API v2', 'API'])
  assert.equal(final.resources.length, 0)
})
