/** Express 4 不自动捕获 async handler 的异常，统一包装转发给 errorHandler */
module.exports = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);
