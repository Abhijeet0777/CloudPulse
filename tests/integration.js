import test from 'node:test'
import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import {app, User} from '../server/app.js'

test('MongoDB account isolation, login, stale updates, incident lifecycle and logout',async t=>{
  const dbName='cloudpulse_test_'+crypto.randomUUID().replaceAll('-','')
  await mongoose.connect('mongodb://127.0.0.1:27017/'+dbName,{serverSelectionTimeoutMS:3000})
  t.after(async()=>{
    if(mongoose.connection.name===dbName) await mongoose.connection.dropDatabase()
    await mongoose.disconnect()
  })
  await User.init()
  const server=app.listen(0,'127.0.0.1')
  await new Promise((resolve,reject)=>server.once('listening',resolve).once('error',reject))
  t.after(()=>server.close())
  let cookie=''
  async function send(method,path,data,status=200){
    const response=await fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{
      method,headers:{cookie,'Content-Type':'application/json'},body:JSON.stringify(data)
    })
    const result=await response.json()
    assert.equal(response.status,status,result.error)
    const header=response.headers.get('set-cookie')
    if(header && path!=='logout') cookie=header.split(';')[0]
    return result.board
  }
  const account={email:'test@example.org',password:crypto.randomUUID()}
  await send('GET','board',undefined,401)
  await send('POST','register',account)
  await send('POST','register',account,409)
  await send('POST','login',{...account,password:crypto.randomUUID()},401)
  await send('POST','login',account)
  const item={name:'test',provider:'AWS',region:'ap-south-1',status:'Running',revision:0}
  const board=await send('POST','resources',item)
  const id=board.resources[0].id
  // Exercise isolation while the target resource still exists for its owner.
  const ownerCookie = cookie
  assert.equal((await send('POST','register',{...account,email:'second@example.org'})).activity.length,0)
  await send('DELETE','resources/'+id,{revision:0},404)
  cookie = ownerCookie
  assert.equal((await send('GET','board')).resources[0].id,id)
  await send('POST','resources',{...item,name:'stale'},409)
  await send('PUT','resources/'+id,{...item,status:'Stopped',revision:1})
  const open=await send('POST','incidents',{title:'Outage',severity:'High',resourceId:id,revision:2})
  await send('DELETE','resources/'+id,{revision:3},409)
  await send('PATCH','incidents/'+open.incidents[0].id,{revision:3,resolved:true})
  await send('DELETE','resources/'+id,{revision:4})
  assert.equal((await send('GET','board')).activity.length,5)
  await send('POST','logout',{})
  await send('GET','board',undefined,401)
})
