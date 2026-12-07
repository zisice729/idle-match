<script setup>
import { useRoute, useRouter } from 'vue-router';
import { computed } from 'vue';
const route = useRoute();
const router = useRouter();

const isPublic = computed(() => route.meta.public);
const inHandover = computed(() => route.path.startsWith('/handover'));

// 右侧导航配置（分组）
const navGroups = [
  { label: '市场', items: [{ path: '/', label: '闲置市场', exact: true }] },
  {
    label: '交易',
    items: [
      { path: '/publish', label: '发布闲置' },
      { path: '/my-items', label: '我的物品' },
    ],
  },
  { label: '匹配', items: [{ path: '/demands', label: '我的需求' }] },
  {
    label: '交接',
    items: [{ path: '/handover/in', label: '交接中心', match: '/handover' }],
  },
];

// 交接横向子导航
const handoverTabs = [
  { path: '/handover/in', label: '收到的请求' },
  { path: '/handover/out', label: '我发起的' },
  { path: '/handover/records', label: '交接记录' },
];

function isActive(item) {
  if (item.exact) return route.path === item.path;
  if (item.match) return route.path.startsWith(item.match);
  return route.path === item.path;
}

function logout() {
  localStorage.removeItem('web_token');
  router.push('/login');
}
</script>

<template>
  <!-- 登录/注册独立页 -->
  <router-view v-if="isPublic" />

  <div v-else class="layout">
    <!-- 左侧竖向导航栏 -->
    <aside class="sidebar">
      <div class="brand" @click="router.push('/')">拾光集市</div>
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
            <span v-if="item.label === '交接中心'" class="nav-arrow">›</span>
          </div>
        </div>
      </nav>
      <div class="sidebar-footer">
        <el-button link type="danger" class="logout" @click="logout">退出登录</el-button>
      </div>
    </aside>

    <!-- 主内容区（右） -->
    <div class="content">
      <!-- 交接区横向子导航 -->
      <div v-if="inHandover" class="subnav">
        <div
          v-for="t in handoverTabs"
          :key="t.path"
          class="subnav-item"
          :class="{ active: route.path === t.path }"
          @click="router.push(t.path)"
        >
          {{ t.label }}
        </div>
      </div>
      <router-view class="page" />
    </div>
  </div>
</template>

<style>
* { box-sizing: border-box; }
body { margin: 0; background: #f5f6f8; color: #303133; font-family: 'PingFang SC', 'Microsoft YaHei', sans-serif; }

.layout { display: flex; min-height: 100vh; max-width: 1200px; margin: 0 auto; }
.content { flex: 1; min-width: 0; padding: 20px 24px; }

/* 交接横向子导航 */
.subnav {
  display: flex; gap: 4px; background: #fff; border-radius: 8px;
  padding: 6px; margin-bottom: 16px; border: 1px solid #ebeef5;
}
.subnav-item {
  padding: 8px 20px; border-radius: 6px; cursor: pointer; font-size: 14px;
  color: #606266; transition: all 0.2s;
}
.subnav-item:hover { background: #f0f2f5; }
.subnav-item.active { background: #409eff; color: #fff; font-weight: 600; }

/* 右侧竖向导航 */
.sidebar {
  width: 210px; flex-shrink: 0; background: #fff; border-right: 1px solid #ebeef5;
  padding: 20px 14px; display: flex; flex-direction: column; position: sticky; top: 0;
  height: 100vh;
}
.brand {
  font-size: 19px; font-weight: 700; color: #409eff; cursor: pointer;
  padding: 4px 10px 18px; letter-spacing: 1px;
}
.nav { flex: 1; }
.nav-group { margin-bottom: 18px; }
.nav-label { font-size: 12px; color: #a8abb2; padding: 0 10px 6px; }
.nav-item {
  padding: 10px 14px; border-radius: 8px; cursor: pointer; font-size: 14px;
  color: #303133; margin-bottom: 2px; transition: all 0.2s;
  display: flex; justify-content: space-between; align-items: center;
}
.nav-item:hover { background: #f0f2f5; }
.nav-item.active { background: #ecf5ff; color: #409eff; font-weight: 600; }
.nav-arrow { color: #c0c4cc; font-size: 16px; }

.sidebar-footer { padding: 10px; border-top: 1px solid #f0f2f5; }
.logout { width: 100%; }

.page { animation: fadein 0.18s ease; }
@keyframes fadein { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
</style>
