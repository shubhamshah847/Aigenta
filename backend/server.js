import 'dotenv/config'
import express from 'express'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { connectedToDb } from './src/db/db.js'
connectedToDb()

import cookieParser from 'cookie-parser'
import cors from 'cors'
import router from './src/routes/auth.routes.js'
import { agentController } from './src/controller/agent.controller.js'
import authMiddleware from './src/middleware/auth.middleware.js'
import { userRegister } from './src/controller/auth.controller.js'
import upload from './src/utils/multer.js'
import { getPdfFiles, queryUser, uploadPdf } from './src/controller/rag.controller.js'
import conversationRouter from './src/routes/conversation.routes.js'

import deepGramToken from './src/controller/speech.controller.js'
import { PDFParse } from 'pdf-parse'
import { describeImage, greeting, uploadp } from './test.js'

const port = Number(process.env.PORT || 9000)
const app = express()
const currentDirectory = path.dirname(fileURLToPath(import.meta.url))

const allowedOrigins = (process.env.FRONTEND_URL || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)

app.use(express.json())
app.use(cookieParser())
app.use(cors({
    origin(origin, callback) {
        if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
            return callback(null, true)
        }
        return callback(new Error('Origin not allowed by CORS'))
    },
    credentials: true
}))
app.use('/public', express.static(path.join(currentDirectory, 'public')))

app.use('/auth', router)

app.post('/agent', authMiddleware, agentController)
app.post('/upload-pdf', upload.single('pdf'), authMiddleware, uploadPdf)
app.post('/user-query', authMiddleware, queryUser)
app.get('/pdfs', authMiddleware, getPdfFiles)
app.use('/conversations', conversationRouter)
// deepGramToken route
app.get('/deepgram/token', authMiddleware, deepGramToken)
app.get('/greet', greeting)
app.post('/upload', upload.single('pdf'), uploadp)
app.listen(port, () => {
    console.log(`server is running at ${port}`)
})