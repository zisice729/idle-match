<script setup>
import { ref, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import api from '../api';

const route = useRoute();
const router = useRouter();
const item = ref(null);
const loading = ref(true);
const isOwner = ref(false);
const me = JSON.parse(localStorage.getItem('web_user') || '{}');

onMounted(async () => {
  try {
    item.value = await api.post('/items/detail', { id: route.params.id });
    isOwner.value = String(item.value.owner?.id) === String(me.id);
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <div v-loading="loading">
    <el-page-header content="物品详情" style="margin-bottom: 16px" @back="router.back()" />
    <el-card v-if="item">
      <el-row :gutter="24">
        <el-col :md="10">
          <el-carousel v-if="item.images && item.images.length" height="300px" :autoplay="false">
            <el-carousel-item v-for="img in item.images" :key="img">
              <el-image :src="img" fit="cover" style="width: 100%; height: 300px; border-radius: 8px" />
            </el-carousel-item>
          </el-carousel>
          <div v-else class="no-img">📦 暂无图片</div>
        </el-col>
        <el-col :md="14">
          <h2 style="margin-top: 0">{{ item.title }}</h2>
          <div class="tags">
            <el-tag v-if="item.category" type="primary">{{ item.category }}</el-tag>
            <el-tag v-if="item.conditionLevel" type="success">成色：{{ item.conditionLevel }}</el-tag>
            <el-tag v-for="s in item.scenarios || []" :key="s" type="warning" effect="plain">{{ s }}</el-tag>
          </div>
          <el-descriptions :column="1" border style="margin-top: 14px">
            <el-descriptions-item v-for="(v, k) in item.attributes || {}" :key="k" :label="k">{{ v }}</el-descriptions-item>
            <el-descriptions-item label="卖家">{{ item.owner?.nickname }}（{{ item.owner?.studentNo }}）</el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag v-if="item.status === 'on_sale'" type="success">在售</el-tag>
              <el-tag v-else-if="item.status === 'handover_pending'" type="warning">交接锁定中</el-tag>
              <el-tag v-else-if="item.status === 'handed_over'" type="info">已交接</el-tag>
              <el-tag v-else>{{ item.status }}</el-tag>
            </el-descriptions-item>
          </el-descriptions>
          <p class="desc">{{ item.description }}</p>
          <p v-if="item.summary" class="summary">AI 摘要：{{ item.summary }}</p>
        </el-col>
      </el-row>
    </el-card>
  </div>
</template>

<style scoped>
.tags { display: flex; gap: 8px; flex-wrap: wrap; }
.desc { color: #555; line-height: 1.8; }
.summary { color: #409eff; background: #ecf5ff; padding: 10px; border-radius: 6px; line-height: 1.7; }
.no-img { height: 300px; display: flex; align-items: center; justify-content: center; background: #f0f2f5; border-radius: 8px; color: #999; font-size: 20px; }
</style>
