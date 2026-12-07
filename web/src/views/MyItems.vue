<script setup>
import { ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import api from '../api';

const router = useRouter();
const list = ref([]);
const loading = ref(false);

const STATUS_MAP = {
  pending_extract: ['提取中', 'warning'],
  on_sale: ['在售', 'success'],
  handover_pending: ['交接锁定', 'warning'],
  handed_over: ['已交接', 'info'],
  offline: ['已下架', 'info'],
};

async function load() {
  loading.value = true;
  try {
    const data = await api.post('/items/mine', { page: 1, pageSize: 100 });
    list.value = data.list;
  } finally {
    loading.value = false;
  }
}

async function changeStatus(item, action) {
  // 统一走 POST /items/status（action: offline | republish）
  const tip = action === 'offline' ? '确定下架该物品？' : '确定重新上架？';
  await ElMessageBox.confirm(tip, '提示', { type: 'warning' });
  await api.post('/items/status', { id: item.id, action });
  ElMessage.success('操作成功');
  load();
}

onMounted(load);
</script>

<template>
  <div v-loading="loading">
    <div class="head"><h2>我的物品</h2><el-button type="primary" @click="router.push('/publish')">发布闲置</el-button></div>
    <el-empty v-if="!loading && list.length === 0" description="还没有发布过物品" />
    <el-table v-else :data="list" stripe>
      <el-table-column label="物品" min-width="220">
        <template #default="{ row }">
          <div class="cell-item" @click="router.push(`/items/${row.id}`)">
            <el-image v-if="row.images && row.images.length" :src="row.images[0]" fit="cover" class="thumb" />
            <div v-else class="thumb thumb-empty">无图</div>
            <div>
              <div class="t">{{ row.title }}</div>
              <div class="s">{{ row.summary || row.description.slice(0, 30) }}</div>
            </div>
          </div>
        </template>
      </el-table-column>
      <el-table-column label="AI 标签" min-width="200">
        <template #default="{ row }">
          <div class="tags">
            <el-tag v-if="row.category" size="small" effect="plain">{{ row.category }}</el-tag>
            <el-tag v-if="row.conditionLevel" size="small" type="success" effect="plain">{{ row.conditionLevel }}</el-tag>
            <el-tag v-if="row.tagStatus === 'pending_manual'" size="small" type="danger" effect="plain">待人工补充</el-tag>
          </div>
        </template>
      </el-table-column>
      <el-table-column label="状态" width="110">
        <template #default="{ row }">
          <el-tag :type="(STATUS_MAP[row.status] || ['未知', 'info'])[1]">{{ (STATUS_MAP[row.status] || [row.status])[0] }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="170">
        <template #default="{ row }">
          <el-button v-if="row.status === 'on_sale' || row.status === 'pending_extract'" size="small" @click="changeStatus(row, 'offline')">下架</el-button>
          <el-button v-if="row.status === 'offline'" size="small" type="success" @click="changeStatus(row, 'republish')">重新上架</el-button>
          <el-button size="small" link @click="router.push(`/items/${row.id}`)">详情</el-button>
        </template>
      </el-table-column>
    </el-table>
  </div>
</template>

<style scoped>
.head { display: flex; justify-content: space-between; align-items: center; }
.cell-item { display: flex; gap: 10px; align-items: center; cursor: pointer; }
.thumb { width: 52px; height: 52px; border-radius: 6px; flex-shrink: 0; }
.thumb-empty { display: flex; align-items: center; justify-content: center; background: #f0f2f5; }
.t { font-weight: 600; }
.s { font-size: 12px; color: #999; }
.tags { display: flex; gap: 4px; flex-wrap: wrap; }
</style>
