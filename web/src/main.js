import { createApp } from 'vue';
import { createRouter, createWebHistory } from 'vue-router';
import ElementPlus from 'element-plus';
import 'element-plus/dist/index.css';
import zhCn from 'element-plus/es/locale/lang/zh-cn';
import App from './App.vue';

import Home from './views/Home.vue';
import ItemDetail from './views/ItemDetail.vue';
import Publish from './views/Publish.vue';
import MyItems from './views/MyItems.vue';
import Demands from './views/Demands.vue';
import DemandMatch from './views/DemandMatch.vue';
import HandoverIn from './views/HandoverIn.vue';
import HandoverOut from './views/HandoverOut.vue';
import HandoverRecords from './views/HandoverRecords.vue';
import Login from './views/Login.vue';
import Register from './views/Register.vue';

const routes = [
  { path: '/login', component: Login, meta: { public: true } },
  { path: '/register', component: Register, meta: { public: true } },
  { path: '/', component: Home },
  { path: '/items/:id', component: ItemDetail },
  { path: '/publish', component: Publish },
  { path: '/my-items', component: MyItems },
  { path: '/demands', component: Demands },
  { path: '/demands/:id', component: DemandMatch },
  { path: '/handover/in', component: HandoverIn },
  { path: '/handover/out', component: HandoverOut },
  { path: '/handover/records', component: HandoverRecords },
];

const router = createRouter({ history: createWebHistory(), routes });

// 登录守卫：未登录跳 /login
router.beforeEach((to) => {
  if (to.meta.public) return true;
  if (!localStorage.getItem('web_token')) return '/login';
  return true;
});

createApp(App).use(router).use(ElementPlus, { locale: zhCn }).mount('#app');
