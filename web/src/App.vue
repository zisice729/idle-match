<script setup>
import { useRoute, useRouter } from 'vue-router';
import { computed } from 'vue';
const route = useRoute();
const router = useRouter();
const isPublic = computed(() => route.meta.public);
function logout() {
  localStorage.removeItem('web_token');
  router.push('/login');
}
</script>

<template>
  <!-- 登录/注册独立页 -->
  <router-view v-if="isPublic" />

  <el-container v-else class="layout">
    <el-header class="header">
      <div class="brand" @click="router.push('/')">🎁 拾光集市</div>
      <el-menu mode="horizontal" router :default-active="$route.path" class="menu" :ellipsis="false">
        <el-menu-item index="/">广场</el-menu-item>
        <el-menu-item index="/publish">发布闲置</el-menu-item>
        <el-menu-item index="/demands">我的需求</el-menu-item>
        <el-sub-menu index="handover">
          <template #title>交接</template>
          <el-menu-item index="/handover/in">收到的请求</el-menu-item>
          <el-menu-item index="/handover/out">我确认的</el-menu-item>
          <el-menu-item index="/handover/records">交接记录</el-menu-item>
        </el-sub-menu>
        <el-menu-item index="/my-items">我的物品</el-menu-item>
      </el-menu>
      <el-button link type="danger" @click="logout">退出</el-button>
    </el-header>
    <el-main class="main">
      <router-view />
    </el-main>
  </el-container>
</template>

<style>
body { margin: 0; background: #f6f7f9; }
.layout { min-height: 100vh; }
.header { display: flex; align-items: center; gap: 16px; background: #fff; border-bottom: 1px solid #eee; }
.brand { font-size: 20px; font-weight: 700; color: #409eff; cursor: pointer; white-space: nowrap; }
.menu { flex: 1; border-bottom: none !important; }
.main { max-width: 1080px; margin: 0 auto; width: 100%; box-sizing: border-box; }
</style>
