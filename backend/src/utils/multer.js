import multer from "multer"
import path from 'node:path'
import crypto from 'crypto'
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, path.resolve('public/pdf'))
  },
  fileName: function (req, file, cb) {
    crypto.randomBytes(16, function (err, raw) {
      if (err) return cb(err)
      cb(null, file.originalname + '-' + raw.toString('hex'))
    })
  }
})

const upload = multer({ storage: storage })

export default upload;