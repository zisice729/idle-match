<script setup>
import { ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import api from '../api';

const router = useRouter();
const CATEGORIES = ['教材', '电子产品', '生活用品', '服饰', '运动用品', '美妆', '其他'];
const items = ref([]);
const loading = ref(false);
const category = ref('');

async function load() {
  loading.value = true;
  try {
    const data = await api.post('/items/list', { page: 1, pageSize: 48, category: category.value || undefined });
    items.value = data.list;
  } finally {
    loading.value = false;
  }
}

function cover(item) {
  return item.images && item.images.length ? item.images[0] : '';
}

onMounted(load);
</script>

<template>
  <div>
    <div class="page-head">
      <h2>闲置市场</h2>
      <p class="sub">浏览全校同学发布的在售闲置 · 点击物品查看详情 · 找不到想要的就去「我的需求」发布需求让 AI 帮你匹配</p>
    </div>
    <div class="filter-bar">
      <el-radio-group v-model="category" @change="load">
        <el-radio-button value="">全部</el-radio-button>
        <el-radio-button v-for="c in CATEGORIES" :key="c" :value="c">{{ c }}</el-radio-button>
      </el-radio-group>
    </div>

    <div v-loading="loading">
      <el-empty v-if="!loading && items.length === 0" description="暂无在售闲置，去发布第一件吧" />
      <el-row :gutter="16">
        <el-col v-for="it in items" :key="it.id" :xs="12" :sm="8" :md="6">
          <el-card class="item-card" shadow="hover" @click="router.push(`/items/${it.id}`)">
            <el-image v-if="cover(it)" :src="cover(it)" fit="cover" class="cover" />
            <div v-else class="cover cover-empty">无图片</div>
            <div class="t">{{ it.title }}</div>
            <div class="tags">
              <el-tag size="small" type="primary" effect="plain">{{ it.category }}</el-tag>
              <el-tag v-if="it.conditionLevel" size="small" type="success" effect="plain">{{ it.conditionLevel }}</el-tag>
            </div>
            <div class="s">{{ it.summary || it.description.slice(0, 40) }}</div>
            <div class="owner">卖家：{{ it.owner?.nickname || '同学' }}</div>
          </el-card>
        </el-col>
      </el-row>
    </div>
  </div>
</template>

<style scoped>
.page-head { margin-bottom: 16px; }
.page-head h2 { margin: 0 0 6px; }
.sub { margin: 0; font-size: 13px; color: #909399; }
.filter-bar { margin-bottom: 16px; }
.item-card { cursor: pointer; margin-bottom: 16px; }
.item-card :deep(.el-card__body) { padding: 12px; }
.cover { width: 100%; height: 140px; border-radius: 6px; display: block; }
.cover-empty { display: flex; align-items: center; justify-content: center; font-size: 42px; background: #f0f2f5; color: #b0b6bf; }
.t { font-weight: 600; margin: 8px 0 4px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tags { display: flex; gap: 6px; margin-bottom: 6px; }
.s { font-size: 12px; color: #888; height: 34px; line-height: 17px; overflow: hidden; }
.owner { font-size: 12px; color: #aaa; margin-top: 4px; }
</style>
