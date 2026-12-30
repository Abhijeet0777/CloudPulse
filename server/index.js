import mongoose from 'mongoose'
import { app, User } from './app.js'

await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/cloudpulse')
await User.init()
const port = Number(process.env.PORT || 4173)
app.listen(port,process.env.HOST || '127.0.0.1',()=>console.log('CloudPulse on port',port))
