import express from 'express'
import { config } from 'dotenv'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
config()

import connectToDb from './src/config/db.js'
connectToDb()

import cookieParser from 'cookie-parser'
import router from './src/routes/auth.routes.js'
import { agent, approvalCommmand } from './src/utils/agentGraph.js'
import authMiddleware from './src/middleware/auth.middleware.js'
import { authGoogle, authGoogleCallback } from '../backend/src/controller/calendar.controller.js'
import { userRegister } from './src/controller/auth.controller.js'
import upload from './src/utils/multer.js'
import { getPdfFiles, queryUser, uploadPdf } from './src/controller/rag.controller.js'
import conversationRouter from './src/routes/conversation.routes.js'

const port = process.env.PORT
const app = express()
const currentDirectory = path.dirname(fileURLToPath(import.meta.url))

app.use(express.json())
app.use(cookieParser())
app.use('/public', express.static(path.join(currentDirectory, 'public')))
app.use(express.static(path.join(currentDirectory, 'ui')))

app.use('/auth', router)
app.post('/agent', authMiddleware, agent)
app.get('/auth/google', authMiddleware, authGoogle)
app.get('/auth/google/callback', authMiddleware, authGoogleCallback)
app.post('/command/approve', authMiddleware, approvalCommmand)
app.post('/upload-pdf', upload.single('pdf'), authMiddleware, uploadPdf)
app.post('/user-query', authMiddleware, queryUser)
app.get('/pdfs', authMiddleware, getPdfFiles)
app.use('/conversations', conversationRouter)



app.listen(port, () => {
    console.log(`server is running at ${port}`)
})