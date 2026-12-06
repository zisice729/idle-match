/**
 * 图片上传：multer 磁盘存储，UUID 文件名，类型/大小白名单。
 * 生产环境由 nginx 提供 /uploads 静态服务；开发环境 express.static 直出。
 */
const path = require('path');
const fs = require('fs');
const { randomUUID } = require('crypto');
const multer = require('multer');
const config = require('../config');
const { ApiError, CODE } = require('../utils/response');

const MIME_EXT = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const uploadDir = path.resolve(__dirname, '../../', config.upload.dir);
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = MIME_EXT[file.mimetype];
    cb(null, `${Date.now()}-${randomUUID().slice(0, 8)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: config.upload.maxUploadMb * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (!MIME_EXT[file.mimetype]) {
      return cb(new ApiError(CODE.PARAM_ERROR, '仅支持 jpg/png/webp 图片'));
    }
    cb(null, true);
  },
});

function uploadSingleImage(req, res, next) {
  upload.single('file')(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      const msg = err.code === 'LIMIT_FILE_SIZE'
        ? `图片不能超过 ${config.upload.maxUploadMb}MB`
        : '图片上传失败';
      return next(new ApiError(CODE.PARAM_ERROR, msg));
    }
    next(err);
  });
}

module.exports = { uploadSingleImage, uploadDir };
