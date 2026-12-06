import axios from 'axios';
import { ElMessage } from 'element-plus';

/** POST-only API 客户端：统一带 token，业务码非 0 报错 */
const http = axios.create({ baseURL: '/api/v1', timeout: 45000 });

function toLogin() {
  localStorage.removeItem('web_token');
  window.location.href = '/login';
}

http.interceptors.request.use((config) => {
  const token = localStorage.getItem('web_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

http.interceptors.response.use(
  (resp) => {
    const body = resp.data;
    if (body.code !== 0) {
      if (body.code === 2001 || body.code === 2002) {
        toLogin();
      }
      ElMessage.error(body.msg || `请求失败 (${body.code})`);
      return Promise.reject(body);
    }
    return body.data;
  },
  (err) => {
    const body = err.response?.data;
    if (body?.code === 2001 || body?.code === 2002) {
      toLogin();
    }
    ElMessage.error(body?.msg || '网络错误');
    return Promise.reject(body || err);
  }
);

export default { post: (url, data = {}) => http.post(url, data) };
