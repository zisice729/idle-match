<template>
  <el-container style="min-height: 100vh">
    <el-aside width="200px" style="background: #001529">
      <div style="color: #fff; padding: 20px 16px; font-weight: 700; font-size: 16px">
        idle-match 管理端
      </div>
      <el-menu :default-active="$route.path" router background-color="#001529"
        text-color="#ffffffa6" active-text-color="#fff" style="border-right: none">
        <el-menu-item index="/dashboard"><el-icon><DataAnalysis /></el-icon>仪表盘</el-menu-item>
        <el-menu-item index="/pending-tags"><el-icon><Collection /></el-icon>待补标签</el-menu-item>
        <el-menu-item index="/tags"><el-icon><PriceTag /></el-icon>标签词典</el-menu-item>
        <el-menu-item index="/match-logs"><el-icon><Document /></el-icon>匹配日志</el-menu-item>
        <el-menu-item index="/llm-logs"><el-icon><Cpu /></el-icon>LLM 调用</el-menu-item>
        <el-menu-item index="/users"><el-icon><User /></el-icon>用户管理</el-menu-item>
      </el-menu>
    </el-aside>
    <el-container>
      <el-header style="background:#fff; display:flex; align-items:center; justify-content:flex-end; gap:12px; border-bottom:1px solid #eee">
        <span style="color:#666">{{ adminName }}</span>
        <el-button link type="danger" @click="logout">退出</el-button>
      </el-header>
      <el-main><router-view /></el-main>
    </el-container>
  </el-container>
</template>

<script setup>
import { DataAnalysis, Collection, PriceTag, Document, Cpu, User } from '@element-plus/icons-vue';
import { useRouter } from 'vue-router';

const router = useRouter();
const adminName = localStorage.getItem('admin_name') || 'admin';

function logout() {
  localStorage.removeItem('admin_token');
  localStorage.removeItem('admin_name');
  router.push('/login');
}
</script>
