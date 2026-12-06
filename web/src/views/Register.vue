<script setup>
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import api from '../api';

const router = useRouter();
const form = ref({ studentNo: '', email: '', code: '', password: '', nickname: '' });
const sending = ref(false);
const countdown = ref(0);
let timer = null;

async function sendCode() {
  const { email } = form.value;
  if (!email) return ElMessage.warning('请先填写校园邮箱');
  sending.value = true;
  try {
    const data = await api.post('/auth/send-code', { email });
    ElMessage.success('验证码已发送（开发模式回显：' + (data.echoed || '见邮箱') + '）');
    countdown.value = 60;
    timer = setInterval(() => {
      countdown.value -= 1;
      if (countdown.value <= 0) clearInterval(timer);
    }, 1000);
  } catch (e) {
    // 拦截器已提示
  } finally {
    sending.value = false;
  }
}

async function submit() {
  const f = form.value;
  if (!f.studentNo || !f.email || !f.code || !f.password || !f.nickname) {
    return ElMessage.warning('请填写完整信息');
  }
  if (f.password.length < 8) return ElMessage.warning('密码至少 8 位');
  const data = await api.post('/auth/register', f);
  localStorage.setItem('web_token', data.accessToken);
  localStorage.setItem('web_user', JSON.stringify(data.user));
  ElMessage.success('注册成功，欢迎加入拾光集市！');
  router.push('/');
}
</script>

<template>
  <div class="auth-wrap">
    <el-card class="auth-card">
      <h2 class="title">注册账号</h2>
      <p class="sub">仅支持校园邮箱（.edu.cn 后缀）</p>
      <el-form label-width="80px" @submit.prevent>
        <el-form-item label="学号"><el-input v-model="form.studentNo" placeholder="如 21230505" /></el-form-item>
        <el-form-item label="昵称"><el-input v-model="form.nickname" placeholder="展示给你的名字" /></el-form-item>
        <el-form-item label="校园邮箱">
          <div class="code-row">
            <el-input v-model="form.email" placeholder="xxx@stu.edu.cn" />
            <el-button :loading="sending" :disabled="countdown > 0" @click="sendCode">
              {{ countdown > 0 ? countdown + 's' : '发送验证码' }}
            </el-button>
          </div>
        </el-form-item>
        <el-form-item label="验证码"><el-input v-model="form.code" placeholder="10 分钟内有效" /></el-form-item>
        <el-form-item label="密码"><el-input v-model="form.password" type="password" show-password placeholder="至少 8 位" /></el-form-item>
        <el-button type="primary" size="large" style="width: 100%" @click="submit">注 册</el-button>
        <div class="links"><router-link to="/login">已有账号？去登录</router-link></div>
      </el-form>
    </el-card>
  </div>
</template>

<style scoped>
.auth-wrap { min-height: 100vh; display: flex; align-items: center; justify-content: center; background: linear-gradient(135deg, #e8f1ff, #f6f7f9); }
.auth-card { width: 460px; padding: 8px 12px; }
.title { text-align: center; margin: 8px 0 4px; }
.sub { text-align: center; color: #999; margin: 0 0 20px; font-size: 13px; }
.code-row { display: flex; gap: 8px; width: 100%; }
.links { text-align: center; margin-top: 12px; font-size: 13px; }
</style>
