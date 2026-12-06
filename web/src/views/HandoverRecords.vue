<script setup>
import { ref, onMounted } from 'vue';
import api from '../api';

const list = ref([]);
const loading = ref(false);

async function load() {
  loading.value = true;
  try {
    const data = await api.post('/handovers/records', {});
    list.value = data.list;
  } finally {
    loading.value = false;
  }
}

function fmt(ts) {
  if (!ts) return '-';
  return new Date(ts).toLocaleString('zh-CN');
}

onMounted(load);
</script>

<template>
  <div v-loading="loading">
    <h2>🤝 交接记录</h2>
    <el-empty v-if="!loading && list.length === 0" description="还没有完成过交换" />
    <el-table v-else :data="list" stripe>
      <el-table-column label="物品" prop="itemTitle" min-width="200" />
      <el-table-column label="我的角色" width="110">
        <template #default="{ row }">
          <el-tag :type="row.role === 'owner' ? 'primary' : 'success'" size="small" effect="plain">
            {{ row.role === 'owner' ? '我提供的' : '我换取的' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="交接地点" prop="location" min-width="150" />
      <el-table-column label="备注" prop="remark" min-width="140">
        <template #default="{ row }">{{ row.remark || '-' }}</template>
      </el-table-column>
      <el-table-column label="交接时间" width="170">
        <template #default="{ row }">{{ fmt(row.handedAt) }}</template>
      </el-table-column>
    </el-table>
  </div>
</template>
