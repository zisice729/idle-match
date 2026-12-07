<template>
  <div class="layout">
    <!-- 左侧竖向导航栏 -->
    <aside class="sidebar">
      <div class="brand" @click="router.push('/dashboard')">闲置匹配 · 管理端</div>
      <nav class="nav">
        <div v-for="g in navGroups" :key="g.label" class="nav-group">
          <div class="nav-label">{{ g.label }}</div>
          <div
            v-for="item in g.items"
            :key="item.path"
            class="nav-item"
            :class="{ active: isActive(item) }"
            @click="router.push(item.path)"
          >
            {{ item.label }}
          </div>
        </div>
      </nav>
      <div class="sidebar-footer">
        <div class="role-tip">仅管理员可访问</div>
      </div>
    </aside>

    <!-- 主内容区（右） -->
    <div class="content">
      <div class="topbar">
        <span class="crumb">{{ currentLabel }}</span>
        <div class="topbar-right">
          <span class="admin-name">{{ adminName }}</span>
          <el-button link type="danger" @click="logout">退出登录</el-button>
        </div>
      </div>
      <router-view class="page" />
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';

const route = useRoute();
const router = useRouter();
const adminName = localStorage.getItem('admin_name') || 'admin';

// 按题目要求组织：标签管理 / 匹配日志与低质量记录 / 用户管理
const navGroups = [
  { label: '总览', items: [{ path: '/dashboard', label: '数据看板' }] },
  {
    label: '标签管理',
    items: [
      { path: '/tags', label: '标签词典' },
      { path: '/pending-tags', label: '待人工修正' },
    ],
  },
  {
    label: '匹配与评估',
    items: [
      { path: '/match-logs', label: '匹配日志' },
      { path: '/low-quality', label: '低质量匹配' },
      { path: '/llm-logs', label: 'LLM 调用' },
    ],
  },
  { label: '用户', items: [{ path: '/users', label: '用户管理' }] },
];

const currentLabel = computed(() => {
  for (const g of navGroups) {
    const hit = g.items.find((i) => i.path === route.path);
    if (hit) return hit.label;
  }
  return '';
});

function isActive(item) {
  return route.path === item.path;
}

function logout() {
  localStorage.removeItem('admin_token');
  localStorage.removeItem('admin_name');
  router.push('/login');
}
</script>

<style>
* { box-sizing: border-box; }
body { margin: 0; background: #f5f6f8; color: #303133; font-family: 'PingFang SC', 'Microsoft YaHei', sans-serif; }

.layout { display: flex; min-height: 100vh; }
.content { flex: 1; min-width: 0; padding: 16px 20px 28px; }

.topbar {
  display: flex; justify-content: space-between; align-items: center;
  background: #fff; border: 1px solid #ebeef5; border-radius: 8px;
  padding: 10px 16px; margin-bottom: 16px;
}
.crumb { font-weight: 600; }
.topbar-right { display: flex; align-items: center; gap: 12px; }
.admin-name { font-size: 13px; color: #606266; }

/* 右侧竖向导航 */
.sidebar {
  width: 210px; flex-shrink: 0; background: #fff; border-right: 1px solid #ebeef5;
  padding: 20px 14px; display: flex; flex-direction: column; position: sticky; top: 0;
  height: 100vh;
}
.brand {
  font-size: 17px; font-weight: 700; color: #409eff; cursor: pointer;
  padding: 4px 10px 18px; letter-spacing: 1px;
}
.nav { flex: 1; }
.nav-group { margin-bottom: 18px; }
.nav-label { font-size: 12px; color: #a8abb2; padding: 0 10px 6px; }
.nav-item {
  padding: 10px 14px; border-radius: 8px; cursor: pointer; font-size: 14px;
  color: #303133; margin-bottom: 2px; transition: all 0.2s;
}
.nav-item:hover { background: #f0f2f5; }
.nav-item.active { background: #ecf5ff; color: #409eff; font-weight: 600; }

.sidebar-footer { padding: 10px; border-top: 1px solid #f0f2f5; }
.role-tip { font-size: 12px; color: #a8abb2; text-align: center; }

.page { animation: fadein 0.18s ease; }
@keyframes fadein { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
</style>
