import { createApp } from 'vue';
import { createRouter, createWebHistory } from 'vue-router';
import ElementPlus from 'element-plus';
import 'element-plus/dist/index.css';
import zhCn from 'element-plus/es/locale/lang/zh-cn';
import App from './App.vue';

import Login from './views/Login.vue';
import Layout from './views/Layout.vue';
import Dashboard from './views/Dashboard.vue';
import Tags from './views/Tags.vue';
import PendingTags from './views/PendingTags.vue';
import MatchLogs from './views/MatchLogs.vue';
import LowQuality from './views/LowQuality.vue';
import LlmLogs from './views/LlmLogs.vue';
import Users from './views/Users.vue';

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/login', component: Login },
    {
      path: '/',
      component: Layout,
      redirect: '/dashboard',
      children: [
        { path: 'dashboard', component: Dashboard },
        { path: 'tags', component: Tags },
        { path: 'pending-tags', component: PendingTags },
        { path: 'match-logs', component: MatchLogs },
        { path: 'low-quality', component: LowQuality },
        { path: 'llm-logs', component: LlmLogs },
        { path: 'users', component: Users },
      ],
    },
  ],
});

// 简易守卫：无 token 跳登录
router.beforeEach((to) => {
  if (to.path !== '/login' && !localStorage.getItem('admin_token')) {
    return '/login';
  }
});

const app = createApp(App);
app.use(router);
app.use(ElementPlus, { locale: zhCn });
app.mount('#app');
