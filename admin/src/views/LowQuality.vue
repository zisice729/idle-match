<template>
  <el-card>
    <template #header>
      低质量匹配记录
      <span class="tip">用户对匹配结果点击「不相关」产生的需求-物品对，供人工复查与提示词迭代参考</span>
      <el-pagination v-model:current-page="page" :page-size="pageSize" :total="total"
        layout="total, prev, pager, next" style="float:right" @current-change="load" />
    </template>
    <el-table :data="rows" border size="small">
      <el-table-column prop="id" label="ID" width="70" />
      <el-table-column prop="demandContent" label="需求描述" min-width="260" show-overflow-tooltip />
      <el-table-column prop="itemTitle" label="被反馈物品" min-width="200" show-overflow-tooltip />
      <el-table-column label="LLM 分数" width="100">
        <template #default="{ row }">{{ row.score != null ? Number(row.score).toFixed(2) : '-' }}</template>
      </el-table-column>
      <el-table-column prop="reason" label="反馈原因" width="140" show-overflow-tooltip />
      <el-table-column label="复查状态" width="100">
        <template #default="{ row }">
          <el-tag :type="row.reviewed ? 'success' : 'warning'" size="small">
            {{ row.reviewed ? '已复查' : '待复查' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="createdAt" label="时间" width="160" />
      <el-table-column label="操作" width="110" fixed="right">
        <template #default="{ row }">
          <el-button size="small" link type="primary" @click="toggleReview(row)">
            {{ row.reviewed ? '标记待复查' : '标记已复查' }}
          </el-button>
        </template>
      </el-table-column>
    </el-table>
    <el-empty v-if="!loading && rows.length === 0" description="暂无低质量反馈" />
  </el-card>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { ElMessage } from 'element-plus';
import api from '../api';

const rows = ref([]);
const total = ref(0);
const page = ref(1);
const pageSize = 10;
const loading = ref(false);

async function load() {
  loading.value = true;
  try {
    const data = await api.post('/admin/low-quality', { page: page.value, pageSize });
    rows.value = data.list;
    total.value = data.total;
  } finally {
    loading.value = false;
  }
}

async function toggleReview(row) {
  await api.post('/admin/low-quality/review', { id: row.id, reviewed: !row.reviewed });
  ElMessage.success(row.reviewed ? '已标记为待复查' : '已标记为已复查');
  load();
}

onMounted(load);
</script>

<style scoped>
.tip { margin-left: 12px; font-size: 12px; color: #a8abb2; font-weight: 400; }
</style>
