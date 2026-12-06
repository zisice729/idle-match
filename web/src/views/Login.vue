<script setup>
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import api from '../api';

const router = useRouter();
const form = ref({ identifier: '', password: '' });
const loading = ref(false);

async function submit() {
  if (!form.value.identifier || !form.value.password) return ElMessage.warning('请填写完整');
  loading.value = true;
  try {
    const data = await api.post('/auth/login', form.value);
    localStorage.setItem('web_token', data.accessToken);
    localStorage.setItem('web_user', JSON.stringify(data.user));
    ElMessage.success('登录成功');
    router.push('/');
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <div class="auth-wrap">
    <el-card class="auth-card">
      <h2 class="title">🎁 拾光集市</h2>
      <p class="sub">校园闲置物品语义匹配平台</p>
      <el-form @submit.prevent>
        <el-form-item>
          <el-input v-model="form.identifier" placeholder="学号或校园邮箱" size="large" @keyup.enter="submit" />
        </el-form-item>
        <el-form-item>
          <el-input v-model="form.password" type="password" show-password placeholder="密码" size="large" @keyup.enter="submit" />
        </el-form-item>
        <el-button type="primary" size="large" style="width: 100%" :loading="loading" @click="submit">登 录</el-button>
        <div class="links">
          <router-link to="/register">没有账号？校园邮箱注册</router-link>
        </div>
      </el-form>
    </el-card>
  </div>
</template>

<style scoped>
.auth-wrap { min-height: 100vh; display: flex; align-items: center; justify-content: center; background: linear-gradient(135deg, #e8f1ff, #f6f7f9); }
.auth-card { width: 380px; padding: 8px 12px; }
.title { text-align: center; margin: 8px 0 4px; }
.sub { text-align: center; color: #999; margin: 0 0 20px; font-size: 13px; }
.links { text-align: center; margin-top: 12px; font-size: 13px; }
</style>
