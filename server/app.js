import express from 'express'
import mongoose from 'mongoose'
import { credentials, digest, hash, token, verify } from './auth.js'
import { change, check, emptyBoard } from '../domain.js'

export const User = mongoose.model('User', new mongoose.Schema({
  email: { type: String, unique: true, required: true }, password: String,
  session: String, expires: Date, board: mongoose.Schema.Types.Mixed
}))

export const app = express()
const api = express.Router()
app.disable('x-powered-by')
app.use('/api', api)
api.use((req,res,next) => {
  res.set('Cache-Control','no-store')
  if (req.method !== 'GET') check(req.is('application/json'), 'JSON required.', 415)
  next()
}, express.json({limit:'8kb'}))

const cookie = { httpOnly:true, sameSite:'strict', secure:process.env.NODE_ENV === 'production', path:'/' }
const lifetime = 8*3600000
const view = user => ({ email:user.email, board:user.board })

api.post(['/register','/login'], async (req,res) => {
  const { email,password } = credentials(req.body)
  const secret = token()
  const session = {session:digest(secret), expires:new Date(Date.now()+lifetime)}
  let user
  if (req.path === '/register') {
    user = await User.create({email,password:await hash(password), board:emptyBoard(), ...session})
  } else {
    const found = await User.findOne({email}).select('password')
    check(found && await verify(password,found.password),'Invalid email or password.',401)
    user = await User.findByIdAndUpdate(found._id,session,{new:true})
  }
  res.cookie('sid',secret,{...cookie,maxAge:lifetime}).json(view(user))
})

api.use(async (req,res,next) => {
  const secret = req.headers.cookie?.match(/(?:^|;\s*)sid=([a-f0-9]{64})(?:;|$)/)?.[1]
  check(secret, 'Sign in to continue.',401)
  req.owner = {session:digest(secret),expires:{$gt:new Date()}}
  req.user = await User.findOne(req.owner).select('email board').lean()
  check(req.user,'Session expired. Sign in again.',401)
  next()
})
api.get('/board',(req,res) => res.json(view(req.user)))
api.post('/logout',async (req,res) => {
  await User.updateOne(req.owner,{$unset:{session:1,expires:1}})
  res.clearCookie('sid',cookie).json({})
})
api.use(async (req,res) => {
  const current = req.user.board
  check(req.body?.revision === current.revision,'Board changed. Refresh and retry.',409)
  const board = change(current,req.method,req.path,req.body)
  const result = await User.updateOne({...req.owner,'board.revision':current.revision},{$set:{board}})
  check(result.modifiedCount,'Board changed. Refresh and retry.',409)
  res.json({board})
})
app.use(express.static('dist'))
app.use((err,req,res,next) => {
  if (err.code === 11000) return res.status(409).json({error:'Email already registered.'})
  if (err.type === 'entity.parse.failed') return res.status(400).json({error:'Invalid JSON.'})
  if (err.status >= 400 && err.status < 500) return res.status(err.status).json({error:err.message})
  console.error(err.name)
  res.status(500).json({error:'Could not complete the request. Try again.'})
})
