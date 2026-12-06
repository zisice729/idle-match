<template>
  <div style="display:flex; align-items:center; justify-content:center; height:100vh">
    <el-card style="width: 360px">
      <h3 style="margin-top:0">idle-match 管理端登录</h3>
      <el-form @keyup.enter="doLogin">
        <el-form-item label="账号">
          <el-input v-model="identifier" placeholder="学号或邮箱" />
        </el-form-item>
        <el-form-item label="密码">
          <el-input v-model="password" type="password" show-password />
        </el-form-item>
        <el-button type="primary" style="width:100%" :loading="loading" @click="doLogin">
          登录
        </el-button>
      </el-form>
      <p style="color:#999; font-size:12px; margin-bottom:0">仅 admin 角色可登录；种子账号见 server/scripts/seed.js</p>
    </el-card>
  </div>
</template>

<script setup>
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import api from '../api';

const identifier = ref('');
const password = ref('');
const loading = ref(false);
const router = useRouter();

async function doLogin() {
  if (!identifier.value || !password.value) return;
  loading.value = true;
  try {
    const data = await api.post('/auth/login', {
      identifier: identifier.value, password: password.value,
    });
    if (data.user.role !== 'admin') {
      ElMessage.error('该账号不是管理员');
      return;
    }
    localStorage.setItem('admin_token', data.accessToken);
    localStorage.setItem('admin_name', data.user.nickname);
    router.push('/dashboard');
  } finally {
    loading.value = false;
  }
}
</script>
