import test from 'node:test'
import assert from 'node:assert/strict'
import { IncomingMessage, ServerResponse } from 'node:http'
import { Duplex } from 'node:stream'
import { once } from 'node:events'
import { app, User } from '../server/app.js'

// Send real HTTP objects through Express without opening a network port.
async function call(path, method, body, cookie='') {
  const socket = new Duplex({read(){},write(chunk, encoding, done){done()}})
  const req = new IncomingMessage(socket)
  const payload = JSON.stringify(body) || ''
  req.url = '/api/'+path
  req.method = method
  req.headers = {'content-type':'application/json','content-length':String(Buffer.byteLength(payload)),cookie}
  req.push(payload)
  req.push(null)
  req.complete = true
  const res = new ServerResponse(req)
  res.assignSocket(socket)
  const finished = once(res,'finish')
  const send = app.response.json.bind(res)
  res.json = value => { res.result = value; return send(value) }
  app(req,res)
  await finished
  socket.destroy()
  return {status:res.statusCode, data:res.result, cookie:res.getHeader('set-cookie')?.split(';')[0]}
}

test('Express rejects unauthenticated access and invalid registrations',async()=>{
  assert.equal((await call('board','GET')).status,401)
  assert.equal((await call('register','POST',{email:'invalid'})).status,400)
})

test('Express authenticates, updates a board and rejects stale writes with a stub store',async t=>{
  let user
  t.mock.method(User,'create',async data=>user=data)
  t.mock.method(User,'findOne',filter=>({select:()=>({lean:async()=>filter.session===user.session?user:null})}))
  t.mock.method(User,'updateOne',async(filter,update)=>{
    assert.equal(filter.session,user.session)
    assert.equal(filter['board.revision'],user.board.revision)
    user.board=update.$set.board
    return {modifiedCount:1}
  })
  const result=await call('register','POST',{email:'test@example.org',password:crypto.randomUUID()})
  assert.equal(result.status,200)
  assert.equal(result.data.password,undefined)
  const {cookie}=result
  assert.equal((await call('board','GET',undefined,cookie)).status,200)
  const data={revision:0,name:'api',provider:'AWS',region:'ap-south-1',status:'Running'}
  const created=await call('resources','POST',data,cookie)
  assert.equal(created.status,200)
  assert.equal(created.data.board.resources[0].name,'api')
  assert.equal((await call('resources','POST',data,cookie)).status,409)
})

test('reject a write that loses the race after reading the current revision', async t => {
  const original = {resources: [], incidents: [], activity: [], revision: 4}
  const user = {email: 'test@example.org', board: original}
  t.mock.method(User, 'findOne', () => ({
    select: () => ({lean: async () => user})
  }))
  const write = t.mock.method(User, 'updateOne', async (filter, update) => {
    assert.equal(filter['board.revision'], 4)
    assert.equal(update.$set.board.revision, 5)
    // Another request committed between findOne and updateOne.
    return {modifiedCount: 0}
  })
  const item = {revision: 4, name: 'db', provider: 'AWS', region: 'ap-south-1', status: 'Running'}
  const response = await call('resources', 'POST', item, 'sid=' + 'a'.repeat(64))
  assert.equal(write.mock.callCount(), 1)
  assert.equal(response.status, 409)
  assert.match(response.data.error, /Refresh/)
  assert.equal(original.resources.length, 0)
})

test('another session cannot delete an existing resource owned by the first account', async t => {
  const accounts = new Map()
  t.mock.method(User, 'create', async data => {
    accounts.set(data.session, data)
    return data
  })
  t.mock.method(User, 'findOne', filter => ({
    select: () => ({ lean: async () => accounts.get(filter.session) })
  }))
  const writes = t.mock.method(User, 'updateOne', async (filter, update) => {
    accounts.get(filter.session).board = update.$set.board
    return {modifiedCount: 1}
  })
  const register = email => call('register', 'POST', {email, password: crypto.randomUUID()})
  const owner = await register('one@example.org')
  const other = await register('two@example.org')
  const item = {revision: 0, name: 'db', provider: 'AWS', region: 'ap-south-1', status: 'Running'}
  const created = await call('resources', 'POST', item, owner.cookie)
  const id = created.data.board.resources[0].id
  const result = await call('resources/' + id, 'DELETE', {revision: 0}, other.cookie)
  assert.equal(result.status, 404)
  assert.equal(writes.mock.callCount(), 1)
  const retained = await call('board', 'GET', undefined, owner.cookie)
  assert.equal(retained.data.board.resources[0].id, id)
})
